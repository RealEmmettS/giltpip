#!/usr/bin/env python3
"""nb.py - make and edit images with Nano Banana (Gemini native image generation).

Standard library only. Talks to the Gemini Interactions API over REST.

    python nb.py check
    python nb.py generate "a paper-cut fox, flat colours" --out fox.png --mime png
    python nb.py edit "make the jacket red, change nothing else" -i photo.jpg --out red.png
    python nb.py edit "replace the mug with a terracotta one" -i base.png --mask mask.png
    python nb.py upscale -i small.png --size 4K --out big.png
    python nb.py upscale -i small.png --size 8K --out huge.jpg
    python nb.py svg "minimal poster, title 'PARIS JAZZ 2026'" --aspect 3:4 --out poster
    python nb.py perceive depth -i room.png --out room-depth.png
    python nb.py raw --body-file request.json --out result.png

Add --dry-run to any command to print the request without sending it. A dry
run needs no key and costs nothing.

The API key is read from the environment (see find_key.py). It is sent only as
the x-goog-api-key header. There is deliberately no --api-key flag: a key on a
command line lands in shell history and process lists.

Prints one JSON object describing what was saved.

Exit codes: 0 image(s) saved; 1 API or network error; 2 bad arguments;
3 the call succeeded but returned no image; 4 no API key found.

API facts come from https://aistudio.google.com/docs/image-generation.md
(read 2026-12-08). If a call fails in a way this script does not explain, read
that page again: the API changes.
"""
from __future__ import annotations

import argparse
import base64
import copy
import json
import socket
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import find_key  # noqa: E402

ENDPOINT = find_key.API_ROOT + "/interactions"
API_REVISION = "2026-05-20"
NB3 = "gemini-nano-banana-3"
DEFAULT_MODEL = NB3
MAX_REQUEST_BYTES = 20 * 1024 * 1024  # inline data limit for the whole request
MAX_IMAGES = 14
KNOWN_SIZES = ("512", "1K", "2K", "4K", "8K")
EXT_FOR_MIME = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/svg+xml": ".svg",
}
MIME_ALIASES = {"png": "image/png", "jpeg": "image/jpeg", "jpg": "image/jpeg"}

# --- Perception "RGB contracts" -------------------------------------------
# These strings define how the model must encode depth and surface normals in
# colour. They are quoted from Google's documentation because the decoders in
# Google's Cookbook expect exactly this encoding. Change the wording and the
# decoded numbers stop meaning anything.
# Source: https://aistudio.google.com/docs/image-generation#promptable-dense-visual-perception
DEPTH_CONTRACT = (
    "Produce a metric depth map of this image using a continuous rainbow "
    "gradient: black at 0m, dark red at 0.38m, red at 0.80m, orange at 1.28m, "
    "yellow at 1.83m, yellow-green at 2.47m, green at 3.23m, aquamarine at "
    "4.14m, cyan at 5.28m, sky blue at 6.73m, blue at 8.71m, violet at 11.6m, "
    "magenta at 16.5m, pink at 27.4m, pale pink at 50m, and white at infinity. "
    "Blend depth smoothly without original colors, textures, or shadows."
)
DEPTH_THROUGH_GLASS = (
    " For transparent surfaces like glass, ignore them and predict the depth "
    "of the scene behind them."
)
DEPTH_FIRST_SURFACE = (
    " For transparent surfaces like glass, treat the glass as opaque and "
    "predict the depth of the glass surface itself, ignoring what is behind it."
)
NORMALS_CONTRACT = (
    "Generate a camera-space 3D surface normal map aligned 1:1 with every "
    "pixel of this image (+x right, +y up, +z toward viewer; "
    "R = (1 - nx)/2 * 255, G = (1 + ny)/2 * 255, B = (1 + nz)/2 * 255): "
    "camera-facing (+Z) is light blue (128, 128, 255), left-facing (-X) is "
    "pinkish red (255, 128, 128), right-facing (+X) is teal (0, 128, 128), "
    "upward-facing (+Y) is light green (128, 255, 128), downward-facing (-Y) "
    "is purple (128, 0, 128), tilted up+camera is pale cyan (128, 218, 218), "
    "tilted left+camera is orchid pink (218, 128, 218), and tilted "
    "right+camera is medium blue (37, 128, 218), blending smoothly across "
    "curves while stripping away all lighting, shadows, and textures."
)
INSTANCES_TEMPLATE = (
    "Segment each {target} in a distinct solid color, the other pixels will "
    "be solid black. No gradients, no borders, just solid colors."
)


class UsageError(Exception):
    """The request would be rejected, or the arguments do not make sense."""


class ApiError(Exception):
    def __init__(self, http_status, label, message, hint):
        super().__init__(message)
        self.http_status = http_status
        self.label = label
        self.message = message
        self.hint = hint
        # A rejected key, as opposed to a rejected request. Worth trying another key.
        self.key_problem = http_status in (401, 403) or "api key" in message.lower()


def warn(text):
    print(f"note: {text}", file=sys.stderr)


# --- Inputs ---------------------------------------------------------------

def sniff_mime(data, path):
    """Identify an image by its first bytes. File extensions lie."""
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data[4:8] == b"ftyp":
        brand = data[8:12]
        if brand in (b"heic", b"heix", b"hevc", b"hevx"):
            return "image/heic"
        if brand in (b"mif1", b"msf1", b"heif"):
            return "image/heif"
    raise UsageError(
        f"{path}: not a PNG, JPEG, WEBP, HEIC or HEIF image. "
        "Convert it first (imgtools.py prep)."
    )


def image_block(path, reference_type=None):
    file = Path(path)
    if not file.is_file():
        raise UsageError(f"{path}: file not found")
    data = file.read_bytes()
    block = {
        "type": "image",
        "mime_type": sniff_mime(data, path),
        "data": base64.b64encode(data).decode("ascii"),
    }
    if reference_type:
        block["annotations"] = [
            {"type": "image_metadata", "reference_type": reference_type}
        ]
    return block


def uri_block(spec):
    """--file-uri files/abc123=image/png  ->  an image block that points at an upload."""
    uri, sep, mime = spec.rpartition("=")
    if not sep or not uri or "/" not in mime:
        raise UsageError("--file-uri takes URI=MIME, for example files/abc123=image/png")
    kind = "video" if mime.startswith("video/") else "image"
    return {"type": kind, "uri": uri, "mime_type": mime}


def check_mask(base_path, mask_path):
    """Catch the mask mistakes the API rejects, before paying for a round trip."""
    mask_bytes = Path(mask_path).read_bytes()
    if sniff_mime(mask_bytes, mask_path) != "image/png":
        raise UsageError(f"{mask_path}: the mask must be a PNG (JPEG masks are rejected)")
    try:
        from PIL import Image, ImageOps
    except ImportError:
        warn("Pillow is not installed, so the mask size was not checked against the base image")
        return
    with Image.open(base_path) as base, Image.open(mask_path) as mask:
        base_size = ImageOps.exif_transpose(base).size
        if mask.size != base_size:
            raise UsageError(
                f"mask is {mask.size[0]}x{mask.size[1]} but the base image is "
                f"{base_size[0]}x{base_size[1]} after applying its EXIF rotation. "
                "They must match exactly (imgtools.py mask-box --like BASE)."
            )
        if mask.convert("L").getextrema()[1] <= 127:
            raise UsageError("the mask has no white pixels, so nothing would be editable")


# --- Building the request -------------------------------------------------

def normalise_size(size):
    if size is None:
        return None
    if size[-1:] == "k" and size[:-1].isdigit():
        warn(f"image size '{size}' rewritten as '{size.upper()}': the API rejects a lowercase k")
        size = size.upper()
    if size not in KNOWN_SIZES:
        warn(f"image size '{size}' is not one this script knows ({', '.join(KNOWN_SIZES)}); sending it anyway")
    return size


def normalise_mime(mime):
    if mime is None:
        return None
    return MIME_ALIASES.get(mime.lower(), mime)


def response_format(args, default_mime=None):
    fmt = {"type": "image"}
    mime = normalise_mime(getattr(args, "mime", None)) or default_mime
    background = getattr(args, "background", None)
    if background == "transparent" and mime == "image/jpeg":
        raise UsageError("a transparent background needs PNG: drop --mime jpeg")
    if mime:
        fmt["mime_type"] = mime
    if getattr(args, "aspect", None):
        fmt["aspect_ratio"] = args.aspect
    size = normalise_size(getattr(args, "size", None))
    if size:
        fmt["image_size"] = size
    if background:
        fmt["background"] = background
    return fmt


def search_tool(mode):
    if mode == "web":
        return [{"type": "google_search"}]
    types = ["image_search"] if mode == "image" else ["web_search", "image_search"]
    return [{"type": "google_search", "search_types": types}]


def nb3_only(args, feature):
    if args.model != NB3:
        warn(f"{feature} is documented for {NB3} only; {args.model} may reject it")


def gather_images(args, minimum=0):
    blocks = [image_block(p) for p in (getattr(args, "image", None) or [])]
    blocks += [uri_block(s) for s in (getattr(args, "file_uri", None) or [])]
    if len(blocks) > MAX_IMAGES:
        raise UsageError(f"{len(blocks)} images given; the limit is {MAX_IMAGES} per request")
    if len(blocks) < minimum:
        raise UsageError(f"this command needs at least {minimum} image(s): add -i PATH")
    return blocks


def build_generate(args):
    if args.mask:
        if len(args.image or []) != 1 or args.file_uri:
            raise UsageError("--mask needs exactly one -i image (the base) and no --file-uri")
        nb3_only(args, "hard mask editing")
        check_mask(args.image[0], args.mask)
        blocks = [
            image_block(args.image[0], "base_image"),
            image_block(args.mask, "mask"),
        ]
    else:
        blocks = gather_images(args)
    if args.video:
        blocks.append({"type": "video", "uri": args.video, "mime_type": "video/mp4"})
    if args.command == "edit" and not blocks and not args.previous:
        raise UsageError("edit needs an image (-i PATH) or an earlier turn (--previous ID)")

    body = {"model": args.model}
    if blocks:
        body["input"] = blocks + [{"type": "text", "text": args.prompt}]
    else:
        body["input"] = args.prompt

    fmt = response_format(args)
    if args.background:
        nb3_only(args, "the background setting")
    if fmt.get("image_size") == "8K":
        nb3_only(args, "8K output")
    body["response_format"] = fmt
    if args.also_text:
        # A request, not a guarantee. Live results for "write a two-line poem and
        # draw it": gemini-nano-banana-3 returned text in 1 of 8 calls,
        # gemini-3-pro-image in 3 of 4. Both fields are sent because the one
        # Nano Banana 3 success had both.
        body["response_format"] = [{"type": "text"}, fmt]
        body["response_modalities"] = ["text", "image"]
    if args.mask:
        body["response_modalities"] = ["text", "image"]
    if args.thinking:
        body["generation_config"] = {"thinking_level": args.thinking}
    if args.search:
        if "lite" in args.model:
            warn("Google Search grounding is not supported on the Lite image model")
        body["tools"] = search_tool(args.search)
    if args.previous:
        body["previous_interaction_id"] = args.previous
    return body


def build_upscale(args):
    nb3_only(args, "direct upscaling")
    blocks = gather_images(args)
    if not blocks and not args.previous:
        raise UsageError("upscale needs 1 to 14 images (-i PATH) or --previous ID")
    if blocks and args.previous:
        raise UsageError("give images or --previous, not both")
    fmt = {"type": "image", "image_size": normalise_size(args.size)}
    mime = normalise_mime(args.mime)
    if mime:
        fmt["mime_type"] = mime
    body = {
        "model": args.model,
        "generation_config": {"image_config": {"task": "upscale"}},
        "response_format": fmt,
    }
    # No text and no aspect ratio: the API rejects both for this task.
    if blocks:
        body["input"] = blocks
    else:
        body["previous_interaction_id"] = args.previous
    return body


def build_svg(args):
    nb3_only(args, "layered SVG generation")
    blocks = gather_images(args)
    if blocks:
        warn("the docs show layered SVG from text only; an input image is not documented and may be rejected")
    fmt = {"type": "image"}
    if args.aspect:
        fmt["aspect_ratio"] = args.aspect
    size = normalise_size(args.size)
    if size:
        fmt["image_size"] = size
    return {
        "model": args.model,
        "input": blocks + [{"type": "text", "text": args.prompt}] if blocks else args.prompt,
        "response_modalities": ["text", "image"],
        "generation_config": {
            "image_config": {"task": "svg_layering"},
            "thinking_level": args.thinking or "medium",
        },
        "response_format": fmt,
    }


def build_perceive(args):
    nb3_only(args, "dense visual perception")
    blocks = gather_images(args, minimum=1)
    if args.kind == "depth":
        prompt = DEPTH_CONTRACT + DEPTH_THROUGH_GLASS
    elif args.kind == "depth-surface":
        prompt = DEPTH_CONTRACT + DEPTH_FIRST_SURFACE
    elif args.kind == "normals":
        prompt = NORMALS_CONTRACT
    else:
        if not args.target:
            raise UsageError('perceive instances needs --target, for example --target "corn kernel"')
        prompt = INSTANCES_TEMPLATE.format(target=args.target)
    if args.clause:
        prompt += " " + args.clause.strip()
    fmt = {"type": "image", "mime_type": "image/png"}  # lossless, or the map cannot be decoded
    size = normalise_size(args.size)
    if size:
        fmt["image_size"] = size
    return {
        "model": args.model,
        "input": blocks + [{"type": "text", "text": prompt}],
        "generation_config": {"thinking_level": args.thinking or "high"},
        "response_format": fmt,
    }


def build_raw(args):
    try:
        body = json.loads(Path(args.body_file).read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise UsageError(f"{args.body_file}: {exc}") from exc
    if not isinstance(body, dict) or "model" not in body:
        raise UsageError("the body file must be a JSON object with a model field")
    return body


# --- Sending --------------------------------------------------------------

HINTS = {
    401: "The key is missing, invalid or expired. Run find_key.py; if it finds nothing usable, ask the user for a key.",
    402: "Prepaid credit is used up. Do not retry: the user must add credit.",
    403: "The key lacks permission, or the project needs billing or verification. Nano Banana 3 is paid tier only.",
    404: "Model or resource not found. Check --model against the live model list.",
    429: "Rate limit or daily quota reached. Wait, then retry; a quota error will not clear until it resets.",
    500: "Server error. Retry once; if it repeats, lower --size or --thinking.",
    503: "Service overloaded. Wait and retry.",
    504: "The server ran out of time. Retry with a smaller --size or lower --thinking.",
}
HINT_400 = (
    "The request was rejected. Common causes: lowercase k in the size; JPEG with a "
    "transparent background; text or an aspect ratio sent with upscale; a mask that "
    "is not PNG or not the base image's size; 8K upscale from an input below 2K; "
    "billing not enabled (failed_precondition). Read the message, then the live docs."
)


def scrub(value):
    """Copy of a request or response with bulky encoded payloads replaced by their length.

    Covers image `data` and the `signature` on thought steps, which was over a
    megabyte in a real response. Ordinary text is left alone.
    """
    value = copy.deepcopy(value)

    def bulky(text):
        return len(text) > 200 and not any(ch.isspace() for ch in text[:200])

    def walk(node):
        if isinstance(node, dict):
            for name, child in node.items():
                if isinstance(child, str) and bulky(child):
                    label = "base64" if name == "data" else name
                    node[name] = f"<{label}, {len(child)} chars>"
                else:
                    walk(child)
        elif isinstance(node, list):
            for child in node:
                walk(child)

    walk(value)
    return value


def post(body, key, timeout, retries):
    payload = json.dumps(body).encode("utf-8")
    if len(payload) > MAX_REQUEST_BYTES:
        raise UsageError(
            f"request is {len(payload) / 1e6:.1f} MB; inline data is limited to 20 MB per request. "
            "Shrink the images (imgtools.py prep --max-side) or upload them with the Files API "
            "and pass --file-uri."
        )
    request = urllib.request.Request(
        ENDPOINT,
        data=payload,
        method="POST",
        headers={
            "x-goog-api-key": key,
            "Content-Type": "application/json",
            "Api-Revision": API_REVISION,
        },
    )
    attempt = 0
    while True:
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            raw = exc.read().decode("utf-8", "replace")
            error = find_key._parse_error(raw)
            label = str(error.get("status") or error.get("code") or exc.code)
            message = str(error.get("message") or raw[:500]).replace(key, "<key>")
            transient = exc.code in (429, 503) and "quota" not in label.lower()
            if transient and attempt < retries:
                delay = 2 * 4 ** attempt
                warn(f"HTTP {exc.code} ({label}); retrying in {delay}s")
                time.sleep(delay)
                attempt += 1
                continue
            if "api key" in message.lower():
                # Seen live: a bad key comes back as HTTP 400 INVALID_ARGUMENT, not 401.
                hint = HINTS[401]
            elif exc.code == 400:
                hint = HINT_400
            else:
                hint = HINTS.get(exc.code, "See https://aistudio.google.com/docs/api-errors.md")
            raise ApiError(exc.code, label, message, hint) from exc
        except (TimeoutError, socket.timeout) as exc:
            raise ApiError(
                None, "timeout", f"no reply within {timeout}s",
                "Large sizes, high thinking and layer splits can take minutes. Raise --timeout "
                "or lower --size / --thinking. The request may still have been billed.",
            ) from exc
        except urllib.error.URLError as exc:
            if isinstance(exc.reason, (TimeoutError, socket.timeout)):
                raise ApiError(
                    None, "timeout", f"no reply within {timeout}s",
                    "Raise --timeout or lower --size / --thinking.",
                ) from exc
            raise ApiError(None, "network", str(exc.reason), "Check the network connection.") from exc


# --- Saving ---------------------------------------------------------------

def collect(response):
    """Images and text from the final answer only.

    Thought steps can hold interim "thought images"; they are drafts and are
    skipped on purpose. A response can have several model_output steps (seen
    live: one for the text, a later one for the image), so all are read.
    """
    images, texts = [], []
    for step in response.get("steps") or []:
        if not isinstance(step, dict) or step.get("type") != "model_output":
            continue
        for block in step.get("content") or []:
            if not isinstance(block, dict):
                continue
            if block.get("type") == "image" and block.get("data"):
                images.append(block)
            elif block.get("type") == "text" and block.get("text"):
                texts.append(block["text"])
    return images, texts


def free_path(path, overwrite):
    if overwrite or not path.exists():
        return path
    counter = 1
    while True:
        candidate = path.with_name(f"{path.stem}-{counter}{path.suffix}")
        if not candidate.exists():
            return candidate
        counter += 1


def save_images(images, out, overwrite):
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    stem = out.with_suffix("") if out.suffix.lower() in EXT_FOR_MIME.values() or out.suffix.lower() == ".jpeg" else out
    wanted = out.suffix.lower()
    svg_count = sum(1 for b in images if "svg" in str(b.get("mime_type", "")))
    saved, notes = [], []
    for index, block in enumerate(images):
        data = base64.b64decode(block["data"])
        mime = str(block.get("mime_type") or "")
        ext = EXT_FOR_MIME.get(mime)
        if ext is None:
            try:
                ext = EXT_FOR_MIME[sniff_mime(data, "returned image")]
            except UsageError:
                ext = ".bin"
        if len(images) == 1:
            name = f"{stem.name}{ext}"
        elif svg_count == 1 and len(images) == 2:
            name = f"{stem.name}{ext}" if ext == ".svg" else f"{stem.name}-preview{ext}"
        else:
            name = f"{stem.name}-{index}{ext}"
        known = set(EXT_FOR_MIME.values()) | {".jpeg"}
        same = wanted == ext or (wanted == ".jpeg" and ext == ".jpg")
        if len(images) == 1 and wanted in known and not same:
            notes.append(
                f"asked for a {wanted} file but the API returned {mime or 'unknown type'}; "
                f"saved with {ext} so the extension matches the bytes"
            )
        path = free_path(stem.with_name(name), overwrite)
        path.write_bytes(data)
        saved.append({"path": str(path), "mime_type": mime, "bytes": len(data)})
    return saved, notes


def call_api(args, body):
    """Send one request, trying each key found. Returns (response, None) or (None, (exit_code, report)).

    Keys are tried in the order find_key.py lists them, so a stale
    GEMINI_API_KEY does not block a working GOOGLE_API_KEY.
    """
    candidates, _notes = find_key.gather(args.dotenv or ())
    if not candidates:
        return None, (4, {
            "ok": False,
            "error": "no_api_key",
            "next_step": (
                "No GEMINI_API_KEY or GOOGLE_API_KEY in this environment. Ask the user for a key "
                f"(create one at {find_key.KEYS_PAGE}; Nano Banana 3 needs the paid tier)."
            ),
        })
    for position, candidate in enumerate(candidates):
        source = candidate["sources"][0]
        try:
            return post(body, candidate["key"], args.timeout, args.retries), None
        except ApiError as exc:
            if exc.key_problem and position + 1 < len(candidates):
                warn(f"the key from {source} was rejected; trying the next key found")
                continue
            return None, (1, {
                "ok": False,
                "http_status": exc.http_status,
                "error": exc.label,
                "message": exc.message,
                "hint": exc.hint,
                "key_source": source,
                "key_problem": exc.key_problem,
            })
    raise AssertionError("unreachable: the loop returns on its last candidate")


def big_enough_for_8k(width, height):
    """The documented floor for an 8K upscale: a 2K-tier input.

    More than 2,048 patches of 32x32 pixels, or a long side of at least 4,096.
    """
    return width * height > 2048 * 32 * 32 or max(width, height) >= 4096


def upscale_plan(args, body):
    """How to reach the requested size. None unless this is an 8K upscale.

    "direct":     the inputs are large enough; one call.
    "two_step":   the inputs are too small; upscale to 2K, then that to 8K.
    "try_direct": sizes are unknown here (previous turn, uploaded file, or no
                  Pillow); try one call and fall back to two steps if refused.
    """
    if args.command != "upscale" or body.get("response_format", {}).get("image_size") != "8K":
        return None
    paths = getattr(args, "image", None) or []
    if getattr(args, "previous", None) or getattr(args, "file_uri", None) or not paths:
        return "try_direct"
    try:
        from PIL import Image, ImageOps
    except ImportError:
        return "try_direct"
    enough = []
    for path in paths:
        with Image.open(path) as image:
            enough.append(big_enough_for_8k(*ImageOps.exif_transpose(image).size))
    if all(enough):
        return "direct"
    if not any(enough):
        return "two_step"
    raise UsageError(
        "some of these images are large enough for a direct 8K upscale and some are not. "
        "Run the small ones and the large ones as separate commands."
    )


def two_step_8k(args, body):
    """Upscale to 2K, then upscale that result to 8K. Seen live: 1344x756 -> 2688x1512 -> 10752x6048.

    Nothing here is hidden from the caller: the returned record names the 2K
    pass, its interaction id and its usage, and with --keep-2k its files. The
    same two steps can be run by hand (see --one-call).

    Returns (response, failure, record_of_the_2K_pass).
    """
    first_body = dict(body)
    first_body["response_format"] = {"type": "image", "image_size": "2K", "mime_type": "image/png"}
    first, failure = call_api(args, first_body)
    if failure:
        failure[1]["failed_step"] = "upscale to 2K"
        return None, failure, None
    images, _texts = collect(first)
    if not images:
        return None, (3, {
            "ok": False,
            "error": "no_image",
            "failed_step": "upscale to 2K",
            "message": f"the 2K pass returned no image (status: {first.get('status')})",
        }), None
    record = {
        "step": "upscale to 2K",
        "interaction_id": first.get("id"),
        "usage": first.get("usage"),
    }

    def keep_2k():
        out = Path(args.out)
        saved, _notes = save_images(images, out.with_name(out.stem + "-2k.png"), args.overwrite)
        record["files"] = saved

    if getattr(args, "keep_2k", False):
        keep_2k()
    second = {
        "model": body["model"],
        "generation_config": body["generation_config"],
        "response_format": body["response_format"],
    }
    if "store" in body:
        second["store"] = body["store"]
    if first.get("id"):
        second["previous_interaction_id"] = first["id"]  # no re-upload
    else:
        # --no-store returns no id, so hand the 2K images back inline.
        second["input"] = [
            {"type": "image", "mime_type": block.get("mime_type") or "image/png", "data": block["data"]}
            for block in images
        ]
    response, failure = call_api(args, second)
    if failure:
        # The 2K pass was paid for. Do not throw it away because the 8K pass failed.
        if "files" not in record:
            keep_2k()
        failure[1]["failed_step"] = "upscale 2K result to 8K"
        failure[1]["completed_steps"] = [record]
    return response, failure, record


def run(args, body):
    if getattr(args, "no_store", False):
        body["store"] = False
    plan = None if getattr(args, "one_call", False) else upscale_plan(args, body)
    if args.dry_run:
        preview = {
            "dry_run": True,
            "endpoint": ENDPOINT,
            "headers": {
                "x-goog-api-key": "<from environment>",
                "Content-Type": "application/json",
                "Api-Revision": API_REVISION,
            },
            "body": scrub(body),
        }
        if plan == "two_step":
            preview["plan"] = [
                "these inputs are below the 2K tier, so this body is sent first with image_size 2K and PNG output",
                "then the 2K result is upscaled to 8K by its interaction id (two billed calls)",
                "add --one-call to send only the body shown, or --keep-2k to save the 2K image as well",
            ]
        elif plan == "try_direct":
            preview["plan"] = [
                "this body is sent as shown",
                "if the API refuses it because the input is below the 2K tier, a 2K pass runs first, then 8K",
                "add --one-call to send only the body shown and report a refusal instead",
            ]
        print(json.dumps(preview, indent=2))
        return 0

    first_pass, extra_notes = None, []
    if plan == "two_step":
        response, failure, first_pass = two_step_8k(args, body)
    else:
        response, failure = call_api(args, body)
        refused = failure and failure[1].get("http_status") == 400 and not failure[1].get("key_problem")
        if plan == "try_direct" and refused:
            warn("the direct 8K upscale was refused; upscaling to 2K first, then to 8K")
            response, failure, first_pass = two_step_8k(args, body)
    if failure:
        code, report = failure
        report.pop("key_problem", None)
        print(json.dumps(report, indent=2))
        return code
    if first_pass is not None:
        extra_notes.append(
            "8K needs an input of at least 2K, so this ran as two billed calls: "
            "an upscale to 2K, then an upscale of that result to 8K. Details are in "
            "earlier_calls. Use --keep-2k to save the 2K image, or --one-call to run each step yourself."
        )

    if args.save_response:
        Path(args.save_response).write_text(json.dumps(scrub(response), indent=2), encoding="utf-8")

    images, texts = collect(response)
    summary = {
        "ok": bool(images),
        "model": body.get("model"),
        "interaction_id": response.get("id"),
        "status": response.get("status"),
        "files": [],
        "text": texts,
        "usage": response.get("usage"),
        "notes": [],
    }
    if not images:
        dump = free_path(Path(args.out).with_name(Path(args.out).stem + "-response.json"), False)
        dump.parent.mkdir(parents=True, exist_ok=True)
        dump.write_text(json.dumps(scrub(response), indent=2), encoding="utf-8")
        note = (
            f"The call succeeded but returned no image (status: {response.get('status')}). "
            f"Full response saved to {dump}. "
        )
        if response.get("status") == "incomplete":
            note += (
                "An 'incomplete' status with no content was seen live when "
                "generation_config.max_output_tokens was set: remove that field. "
            )
        note += (
            "Otherwise look for a blocked-content code (image_safety, "
            "image_prohibited_content, image_recitation, no_image), then rephrase and retry."
        )
        summary["notes"].append(note)
        print(json.dumps(summary, indent=2))
        return 3

    summary["files"], summary["notes"] = save_images(images, args.out, args.overwrite)
    summary["notes"] = extra_notes + summary["notes"]
    if first_pass is not None:
        summary["earlier_calls"] = [first_pass]
    print(json.dumps(summary, indent=2))
    return 0


# --- Command line ---------------------------------------------------------

def add_common(parser, default_out):
    parser.add_argument("--model", default=DEFAULT_MODEL, help=f"model id (default {DEFAULT_MODEL})")
    parser.add_argument("--out", default=default_out, help="output path; the extension is corrected to match what comes back")
    parser.add_argument("--overwrite", action="store_true", help="replace an existing file instead of picking a new name")
    parser.add_argument("--timeout", type=int, default=300, help="seconds to wait for a reply (default 300)")
    parser.add_argument("--retries", type=int, default=2, help="retries on rate limit or overload (default 2)")
    parser.add_argument("--dry-run", action="store_true", help="print the request and stop; no key needed, nothing billed")
    parser.add_argument("--save-response", metavar="PATH", help="write the response JSON here, image data removed")
    parser.add_argument("--no-store", action="store_true", help="ask the API not to keep this request (also disables --previous follow-ups)")
    parser.add_argument("--dotenv", action="append", metavar="PATH", help="also look for the key in this file (opt-in)")


def add_images(parser):
    parser.add_argument("-i", "--image", action="append", metavar="PATH", help="input image; repeat for several (max 14)")
    parser.add_argument("--file-uri", action="append", metavar="URI=MIME", help="an already-uploaded file, e.g. files/abc=image/png")


def build_parser():
    parser = argparse.ArgumentParser(
        prog="nb.py",
        description="Generate and edit images with Nano Banana.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__.split("Prints one JSON object")[0].split("\n\n", 2)[2],
    )
    sub = parser.add_subparsers(dest="command", required=True)

    check = sub.add_parser("check", help="find the API key and confirm it (free)")
    check.add_argument("--no-validate", action="store_true")
    check.add_argument("--model", default=DEFAULT_MODEL)
    check.add_argument("--dotenv", action="append", default=[], metavar="PATH")

    for name, helptext in (
        ("generate", "text to image, with optional reference images"),
        ("edit", "change one or more existing images"),
    ):
        cmd = sub.add_parser(name, help=helptext)
        cmd.add_argument("prompt", help="what to make, or what to change")
        add_images(cmd)
        cmd.add_argument("--mask", metavar="PATH", help="binary PNG mask: white is editable, black is kept (needs exactly one -i)")
        cmd.add_argument("--video", metavar="URI", help="a public YouTube URL or uploaded video to use as context")
        cmd.add_argument("--previous", metavar="ID", help="interaction id of the turn to continue")
        cmd.add_argument("--aspect", help="aspect ratio, e.g. 16:9 (omit when editing to keep the input's shape)")
        cmd.add_argument("--size", help="1K, 2K, 4K or 8K (capital K)")
        cmd.add_argument("--background", choices=("auto", "transparent", "opaque"))
        cmd.add_argument("--mime", help="png or jpeg; png is lossless and needed for transparency")
        cmd.add_argument("--thinking", choices=("minimal", "medium", "high"))
        cmd.add_argument("--search", choices=("web", "image", "web+image"), help="ground the image in Google Search results")
        cmd.add_argument("--also-text", action="store_true", help="ask for text as well as the image; unreliable on Nano Banana 3, better on gemini-3-pro-image")
        add_common(cmd, "nb-output.png")

    up = sub.add_parser("upscale", help="enlarge images without changing their composition")
    add_images(up)
    up.add_argument("--previous", metavar="ID", help="upscale the images made in this earlier turn")
    up.add_argument("--size", default="2K", help="2K, 4K or 8K. For 8K from a small image a 2K pass runs first, automatically")
    up.add_argument("--mime", help="png or jpeg")
    up.add_argument("--keep-2k", action="store_true", help="when an 8K upscale runs a 2K pass first, save that 2K image too")
    up.add_argument("--one-call", action="store_true", help="send exactly one request; no automatic 2K pass before 8K")
    add_common(up, "nb-upscaled.png")

    svg = sub.add_parser("svg", help="layered, editable SVG plus a PNG preview")
    svg.add_argument("prompt")
    add_images(svg)
    svg.add_argument("--aspect")
    svg.add_argument("--size")
    svg.add_argument("--thinking", choices=("minimal", "medium", "high"))
    add_common(svg, "nb-layered")

    per = sub.add_parser("perceive", help="depth map, surface normals or instance masks from one image")
    per.add_argument("kind", choices=("depth", "depth-surface", "normals", "instances"))
    per.add_argument("clause", nargs="?", help="extra sentence to steer the prediction")
    add_images(per)
    per.add_argument("--target", help='what to segment, singular: --target "corn kernel"')
    per.add_argument("--size", default="2K")
    per.add_argument("--thinking", choices=("minimal", "medium", "high"))
    add_common(per, "nb-map.png")

    raw = sub.add_parser("raw", help="send a request body you wrote yourself")
    raw.add_argument("--body-file", required=True, metavar="PATH")
    add_common(raw, "nb-output.png")

    return parser


BUILDERS = {
    "generate": build_generate,
    "edit": build_generate,
    "upscale": build_upscale,
    "svg": build_svg,
    "perceive": build_perceive,
    "raw": build_raw,
}


def main(argv=None):
    args = build_parser().parse_args(argv)
    if args.command == "check":
        forwarded = ["--model", args.model]
        if args.no_validate:
            forwarded.append("--no-validate")
        for path in args.dotenv:
            forwarded += ["--dotenv", path]
        return find_key.main(forwarded)
    try:
        body = BUILDERS[args.command](args)
        return run(args, body)
    except UsageError as exc:
        print(json.dumps({"ok": False, "error": "usage", "message": str(exc)}, indent=2))
        return 2


if __name__ == "__main__":
    sys.exit(main())
