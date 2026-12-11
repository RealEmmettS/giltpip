#!/usr/bin/env python3
"""imgtools.py - local checks and finishing steps for Nano Banana images.

Nothing here calls the API or costs money. Needs Pillow (pip install pillow);
`normals` and `masks` also need numpy.

    python imgtools.py info icon.png              # size, alpha range, real bounds
    python imgtools.py preview icon.png look.png  # put a cutout on a checkerboard to inspect edges
    python imgtools.py trim icon.png tight.png --square --margin 8
    python imgtools.py outline sticker.png cut.png --width 14
    python imgtools.py fit art.png wall.png --size 3840x2160
    python imgtools.py composite out.png layer_0.png layer_1.png layer_2.png
    python imgtools.py prep photo.jpg photo.png --max-side 2048
    python imgtools.py mask-box mask.png --like photo.png --box 120,80,640,520
    python imgtools.py mask-from-alpha cutout.png mask.png --dilate 6
    python imgtools.py restore photo.png edited.png mask.png final.png
    python imgtools.py mark photo.png marked.png --box 120,80,640,520
    python imgtools.py tile texture.png tiled.png
    python imgtools.py svg-info poster.svg
    python imgtools.py normals normals.png normals.npy
    python imgtools.py masks instances.png masks_dir

Every command prints one JSON object.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
from pathlib import Path

try:
    from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps
except ImportError:  # pragma: no cover
    print(json.dumps({"ok": False, "error": "Pillow is required: pip install pillow"}))
    sys.exit(2)

# Pixels this faint are treated as empty. Google's guidance: transparent areas
# can hold stray alpha values of 1 to 5, so measure bounds with alpha < 16 as empty.
ALPHA_EMPTY = 16

SUPPORTED_RATIOS = (
    "1:1", "1:4", "1:8", "2:3", "3:2", "3:4", "4:1", "4:3",
    "4:5", "5:4", "8:1", "9:16", "16:9", "21:9",
)


class ToolError(Exception):
    pass


def emit(**fields):
    print(json.dumps({"ok": True, **fields}, indent=2))
    return 0


def open_rgba(path):
    try:
        image = Image.open(path)
    except (OSError, ValueError) as exc:
        raise ToolError(f"{path}: cannot open ({exc})") from exc
    return ImageOps.exif_transpose(image).convert("RGBA")


def parse_size(text):
    match = re.fullmatch(r"(\d+)[xX](\d+)", text)
    if not match:
        raise ToolError(f"size must look like 3840x2160, got '{text}'")
    return int(match.group(1)), int(match.group(2))


def parse_box(text):
    parts = text.split(",")
    if len(parts) != 4:
        raise ToolError(f"a box is x0,y0,x1,y1 in pixels, got '{text}'")
    x0, y0, x1, y1 = (int(float(p)) for p in parts)
    if x1 <= x0 or y1 <= y0:
        raise ToolError(f"box '{text}' has no area: x1 must exceed x0 and y1 must exceed y0")
    return x0, y0, x1, y1


def parse_colour(text):
    text = text.strip().lstrip("#")
    if len(text) == 3:
        text = "".join(ch * 2 for ch in text)
    if not re.fullmatch(r"[0-9a-fA-F]{6}", text):
        raise ToolError(f"colour must be hex like #1A2B3C, got '{text}'")
    return tuple(int(text[i:i + 2], 16) for i in (0, 2, 4))


def solid_mask(alpha, threshold=ALPHA_EMPTY):
    """255 where the pixel counts as present, 0 where it is empty."""
    return alpha.point(lambda a: 255 if a >= threshold else 0)


def nearest_ratio(width, height):
    actual = width / height
    best = min(
        SUPPORTED_RATIOS,
        key=lambda r: abs(actual - int(r.split(":")[0]) / int(r.split(":")[1])),
    )
    w, h = (int(n) for n in best.split(":"))
    return best, round(abs(actual - w / h) / (w / h) * 100, 2)


def save(image, path):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.suffix.lower() in (".jpg", ".jpeg"):
        image.convert("RGB").save(path, quality=95)
    else:
        image.save(path)
    return str(path)


# --- info -----------------------------------------------------------------

def describe(path):
    with Image.open(path) as raw:
        fmt, mode = raw.format, raw.mode
        image = ImageOps.exif_transpose(raw)
        width, height = image.size
        ratio, off_by = nearest_ratio(width, height)
        result = {
            "path": str(path),
            "format": fmt,
            "mode": mode,
            "width": width,
            "height": height,
            "megapixels": round(width * height / 1e6, 2),
            "nearest_supported_ratio": ratio,
            "ratio_off_by_percent": off_by,
        }
        has_alpha = mode in ("RGBA", "LA", "PA") or "transparency" in raw.info
        result["has_alpha_channel"] = has_alpha
        if has_alpha:
            alpha = image.convert("RGBA").getchannel("A")
            low, high = alpha.getextrema()
            histogram = alpha.histogram()
            present = sum(histogram[ALPHA_EMPTY:])
            partial = sum(histogram[ALPHA_EMPTY:255])
            result.update({
                "alpha_min": low,
                "alpha_max": high,
                # An RGBA file whose alpha is 255 everywhere is not transparent at all.
                "really_transparent": low < ALPHA_EMPTY,
                "coverage_percent": round(present / (width * height) * 100, 2),
                "soft_edge_percent": round(partial / (width * height) * 100, 2),
                "content_box": solid_mask(alpha).getbbox(),
            })
        return result


def cmd_info(args):
    return emit(images=[describe(p) for p in args.files])


# --- preview --------------------------------------------------------------

def checkerboard(size, square=24):
    width, height = size
    board = Image.new("RGB", size, (255, 255, 255))
    draw = ImageDraw.Draw(board)
    for y in range(0, height, square):
        for x in range(0, width, square):
            if (x // square + y // square) % 2:
                draw.rectangle([x, y, x + square - 1, y + square - 1], fill=(204, 204, 204))
    return board


def cmd_preview(args):
    image = open_rgba(args.input)
    if args.bg == "checker":
        backdrop = checkerboard(image.size, max(8, min(image.size) // 32))
    else:
        backdrop = Image.new("RGB", image.size, parse_colour(args.bg))
    backdrop = backdrop.convert("RGBA")
    backdrop.alpha_composite(image)
    return emit(path=save(backdrop.convert("RGB"), args.output), background=args.bg)


# --- trim -----------------------------------------------------------------

def cmd_trim(args):
    image = open_rgba(args.input)
    box = solid_mask(image.getchannel("A"), args.threshold).getbbox()
    if box is None:
        raise ToolError("the image is fully transparent; nothing to trim to")
    image = image.crop(box)
    if args.square:
        side = max(image.size)
        margin = round(side * args.margin / 100)
        canvas = Image.new("RGBA", (side + 2 * margin, side + 2 * margin), (0, 0, 0, 0))
        canvas.alpha_composite(
            image,
            ((canvas.width - image.width) // 2, (canvas.height - image.height) // 2),
        )
        image = canvas
    elif args.margin:
        margin = round(max(image.size) * args.margin / 100)
        canvas = Image.new(
            "RGBA", (image.width + 2 * margin, image.height + 2 * margin), (0, 0, 0, 0)
        )
        canvas.alpha_composite(image, (margin, margin))
        image = canvas
    if args.resize:
        # Fit inside the target and pad, so a non-matching shape is never stretched.
        target = parse_size(args.resize)
        inner = ImageOps.contain(image, target, Image.Resampling.LANCZOS)
        image = Image.new("RGBA", target, (0, 0, 0, 0))
        image.alpha_composite(
            inner, ((target[0] - inner.width) // 2, (target[1] - inner.height) // 2)
        )
    return emit(path=save(image, args.output), content_box=box, size=image.size)


# --- outline (die-cut sticker border) -------------------------------------

def cmd_outline(args):
    image = open_rgba(args.input)
    width = args.width
    pad = width + 4
    canvas = Image.new("RGBA", (image.width + 2 * pad, image.height + 2 * pad), (0, 0, 0, 0))
    canvas.alpha_composite(image, (pad, pad))
    shape = solid_mask(canvas.getchannel("A"))
    # Blur then threshold grows the shape evenly in every direction, which keeps
    # corners round. A square max filter would give boxy corners.
    grown = shape.filter(ImageFilter.GaussianBlur(width / 2)).point(
        lambda v: 255 if v > 8 else 0
    )
    grown = grown.filter(ImageFilter.GaussianBlur(1.2))  # soften the stair-steps
    border = Image.new("RGBA", canvas.size, parse_colour(args.color) + (255,))
    border.putalpha(grown)
    border.alpha_composite(canvas)
    return emit(path=save(border, args.output), size=border.size, border_px=width)


# --- fit (exact pixel size, e.g. a wallpaper) ------------------------------

def cmd_fit(args):
    image = open_rgba(args.input)
    target = parse_size(args.size)
    upscaled = target[0] > image.width or target[1] > image.height
    if args.mode == "cover":
        anchors = {
            "center": (0.5, 0.5), "top": (0.5, 0.0), "bottom": (0.5, 1.0),
            "left": (0.0, 0.5), "right": (1.0, 0.5),
        }
        result = ImageOps.fit(image, target, Image.Resampling.LANCZOS, centering=anchors[args.anchor])
    else:
        inner = ImageOps.contain(image, target, Image.Resampling.LANCZOS)
        fill = (0, 0, 0, 0) if args.bg == "transparent" else parse_colour(args.bg) + (255,)
        result = Image.new("RGBA", target, fill)
        result.alpha_composite(inner, ((target[0] - inner.width) // 2, (target[1] - inner.height) // 2))
    note = (
        "the source is smaller than the target, so this enlarged it and it will look soft; "
        "generate or upscale to a larger size first" if upscaled else None
    )
    return emit(path=save(result, args.output), size=target, source_size=image.size, warning=note)


# --- composite ------------------------------------------------------------

def cmd_composite(args):
    canvas = open_rgba(args.layers[0])
    resized = []
    for layer_path in args.layers[1:]:
        layer = open_rgba(layer_path)
        if layer.size != canvas.size:
            layer = layer.resize(canvas.size, Image.Resampling.LANCZOS)
            resized.append(str(layer_path))
        canvas = Image.alpha_composite(canvas, layer)
    return emit(
        path=save(canvas, args.output),
        size=canvas.size,
        layers=len(args.layers),
        resized_to_fit=resized,
    )


# --- prep -----------------------------------------------------------------

def cmd_prep(args):
    """Apply the camera's rotation, optionally shrink, and save a clean file.

    Masks must match the image as displayed, not as stored, so do this before
    drawing a mask on a phone or camera photo.
    """
    image = open_rgba(args.input)
    original = image.size
    if args.max_side and max(image.size) > args.max_side:
        image.thumbnail((args.max_side, args.max_side), Image.Resampling.LANCZOS)
    if image.getchannel("A").getextrema()[0] == 255:
        image = image.convert("RGB")
    return emit(path=save(image, args.output), size=image.size, original_size=original)


# --- masks ----------------------------------------------------------------

def like_size(args):
    if args.like:
        with Image.open(args.like) as base:
            return ImageOps.exif_transpose(base).size
    if args.size:
        return parse_size(args.size)
    raise ToolError("give --like IMAGE (preferred) or --size WxH")


def cmd_mask_box(args):
    size = like_size(args)
    mask = Image.new("RGB", size, (0, 0, 0))
    draw = ImageDraw.Draw(mask)
    for text in args.box or []:
        draw.rectangle(parse_box(text), fill=(255, 255, 255))
    for text in args.ellipse or []:
        draw.ellipse(parse_box(text), fill=(255, 255, 255))
    if not (args.box or args.ellipse):
        raise ToolError("give at least one --box or --ellipse")
    white = sum(mask.convert("L").histogram()[128:])
    return emit(
        path=save(mask, args.output),
        size=size,
        editable_percent=round(white / (size[0] * size[1]) * 100, 2),
    )


def cmd_mask_from_alpha(args):
    image = open_rgba(args.input)
    mask = solid_mask(image.getchannel("A"), args.threshold)
    if args.dilate:
        mask = mask.filter(ImageFilter.MaxFilter(2 * args.dilate + 1))
    if args.invert:
        mask = ImageChops.invert(mask)
    white = mask.histogram()[255]
    return emit(
        path=save(mask.convert("RGB"), args.output),
        size=image.size,
        editable_percent=round(white / (image.width * image.height) * 100, 2),
    )


def cmd_restore(args):
    """Keep an edit only inside its mask; take every other pixel from the original.

    A hard-mask edit confines the change but does not return identical bytes
    outside the mask: in a live test the picture was blended within about 20
    pixels of the mask edge. This puts the original back, exactly.
    """
    original = open_rgba(args.original)
    edited = open_rgba(args.edited)
    with Image.open(args.mask) as raw_mask:
        mask = ImageOps.exif_transpose(raw_mask).convert("L")
    if mask.size != original.size:
        raise ToolError(
            f"mask is {mask.size[0]}x{mask.size[1]} but the original is "
            f"{original.size[0]}x{original.size[1]}; they must match"
        )
    resized = edited.size != original.size
    if resized:
        edited = edited.resize(original.size, Image.Resampling.LANCZOS)
    keep = mask.point(lambda v: 255 if v > 127 else 0)
    if args.grow:
        keep = keep.filter(ImageFilter.MaxFilter(2 * args.grow + 1))
    if args.feather:
        keep = keep.filter(ImageFilter.GaussianBlur(args.feather))
    result = Image.composite(edited, original, keep)
    if original.getchannel("A").getextrema()[0] == 255:
        result = result.convert("RGB")
    untouched = keep.histogram()[0]
    return emit(
        path=save(result, args.output),
        size=result.size,
        edited_image_was_resized=resized,
        pixels_identical_to_original_percent=round(untouched / (mask.width * mask.height) * 100, 2),
    )


def cmd_mark(args):
    """Draw a bold red box or ring on a copy, to point the model at one object."""
    image = open_rgba(args.input).convert("RGB")
    draw = ImageDraw.Draw(image)
    stroke = args.stroke or max(4, round(min(image.size) * 0.008))
    for text in args.box or []:
        draw.rectangle(parse_box(text), outline=(255, 0, 0), width=stroke)
    for text in args.ellipse or []:
        draw.ellipse(parse_box(text), outline=(255, 0, 0), width=stroke)
    if not (args.box or args.ellipse):
        raise ToolError("give at least one --box or --ellipse")
    return emit(path=save(image, args.output), size=image.size, stroke_px=stroke)


# --- tile -----------------------------------------------------------------

def cmd_tile(args):
    image = open_rgba(args.input)
    sheet = Image.new("RGBA", (image.width * 2, image.height * 2))
    for x in (0, image.width):
        for y in (0, image.height):
            sheet.paste(image, (x, y))
    return emit(
        path=save(sheet, args.output),
        size=sheet.size,
        check="look at the centre cross: visible seams mean the texture does not tile",
    )


# --- svg-info -------------------------------------------------------------

def cmd_svg_info(args):
    path = Path(args.input)
    text = path.read_text(encoding="utf-8", errors="replace")
    if "<svg" not in text[:2000].lower():
        raise ToolError(f"{path}: does not look like an SVG file")

    def count(tag):
        return len(re.findall(rf"<{tag}[\s>/]", text))

    # Font stacks, in the order written: the first name the viewer has installed wins.
    # Seen live in two spellings: a CSS rule  font-family: 'Jost', 'Futura', sans-serif;
    # and an attribute  font-family="&apos;Futura&apos;, &apos;Jost&apos;, sans-serif"
    fonts = []
    lean = re.sub(r"base64,[A-Za-z0-9+/=\s]{200,}", "base64,", text)
    stacks = re.findall(r'font-family\s*=\s*"([^"]*)"', lean)
    stacks += re.findall(r"font-family\s*=\s*'([^']*)'", lean)
    stacks += re.findall(r"font-family\s*:\s*([^;}<\"]+)", html.unescape(lean))
    for stack in stacks:
        for name in html.unescape(stack).split(","):
            name = name.strip().strip("\"'").strip()
            if name and name not in fonts:
                fonts.append(name)
    embedded = re.findall(r"data:image/([a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)", text)
    live_text = [
        re.sub(r"<[^>]+>", "", block).strip()
        for block in re.findall(r"<text[\s>].*?</text>", text, flags=re.S)
    ]
    view_box = re.search(r"viewBox\s*=\s*[\"']([^\"']+)", text)
    vector_shapes = sum(
        count(tag) for tag in ("path", "rect", "circle", "ellipse", "polygon", "polyline", "line")
    )
    return emit(
        path=str(path),
        bytes=path.stat().st_size,
        view_box=view_box.group(1) if view_box else None,
        groups=count("g"),
        text_elements=count("text"),
        live_text=[t for t in live_text if t][:40],
        fonts=fonts,
        vector_shapes=vector_shapes,
        image_elements=count("image"),
        embedded_bitmaps=[{"type": kind, "base64_chars": len(data)} for kind, data in embedded],
        # A logo must scale without blur. Layers stored as bitmaps will not.
        scales_cleanly=not embedded and count("image") == 0,
    )


# --- normals --------------------------------------------------------------

def need_numpy():
    try:
        import numpy
    except ImportError as exc:
        raise ToolError("this command needs numpy: pip install numpy") from exc
    return numpy


def cmd_normals(args):
    """Decode a surface-normal map into unit vectors (x right, y up, z to the viewer).

    Matches the encoding in nb.py's NORMALS_CONTRACT: R=(1-nx)/2, G=(1+ny)/2, B=(1+nz)/2.
    """
    np = need_numpy()
    rgb = np.asarray(open_rgba(args.input).convert("RGB"), dtype=np.float32)
    v = rgb / 255.0 * 2.0 - 1.0
    v /= np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6)
    normals = np.stack([-v[..., 0], v[..., 1], v[..., 2]], axis=-1)
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    np.save(out, normals)
    mean = normals.reshape(-1, 3).mean(axis=0)
    return emit(
        path=str(out),
        shape=list(normals.shape),
        mean_normal=[round(float(c), 4) for c in mean],
        facing_viewer_percent=round(float((normals[..., 2] > 0.5).mean() * 100), 2),
    )


# --- masks (split an instance map) ----------------------------------------

def cmd_masks(args):
    """Split a flat-colour instance map into one black-and-white mask per colour."""
    np = need_numpy()
    rgb = np.asarray(open_rgba(args.input).convert("RGB"))
    height, width, _ = rgb.shape
    # Snap to a coarse grid so slight colour drift does not split one object in two.
    step = args.tolerance
    snapped = (rgb.astype(np.int32) + step // 2) // step * step
    snapped = np.clip(snapped, 0, 255)
    codes = snapped[..., 0] * 65536 + snapped[..., 1] * 256 + snapped[..., 2]
    values, counts = np.unique(codes, return_counts=True)
    background = parse_colour(args.bg)
    floor = max(1, round(width * height * args.min_area / 100))
    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    found, skipped_small = [], 0
    for code, area in sorted(zip(values.tolist(), counts.tolist()), key=lambda p: -p[1]):
        colour = (code // 65536, code // 256 % 256, code % 256)
        if max(abs(c - b) for c, b in zip(colour, background)) <= step:
            continue
        if area < floor:
            skipped_small += 1  # mostly blended pixels along edges
            continue
        selected = codes == code
        ys, xs = np.nonzero(selected)
        name = f"mask_{len(found):03d}.png"
        Image.fromarray((selected * 255).astype("uint8")).save(out_dir / name)
        found.append({
            "file": name,
            "colour": "#%02X%02X%02X" % colour,
            "area_px": int(area),
            "box": [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1],
        })
    index = out_dir / "index.json"
    index.write_text(json.dumps(found, indent=2), encoding="utf-8")
    return emit(
        directory=str(out_dir),
        index=str(index),
        instances=len(found),
        ignored_small_regions=skipped_small,
        note="similar colours are merged; if two objects share a mask, lower --tolerance or re-run the model",
    )


# --- command line ---------------------------------------------------------

def build_parser():
    parser = argparse.ArgumentParser(
        prog="imgtools.py",
        description="Local checks and finishing steps for generated images.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__.split("\n\n", 2)[2],
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("info", help="size, alpha range and true bounds of each image")
    p.add_argument("files", nargs="+")
    p.set_defaults(func=cmd_info)

    p = sub.add_parser("preview", help="flatten a transparent image onto a backdrop so edges can be inspected")
    p.add_argument("input")
    p.add_argument("output")
    p.add_argument("--bg", default="checker", help="'checker' or a hex colour; try a dark and a light one")
    p.set_defaults(func=cmd_preview)

    p = sub.add_parser("trim", help="crop to the visible content")
    p.add_argument("input")
    p.add_argument("output")
    p.add_argument("--threshold", type=int, default=ALPHA_EMPTY)
    p.add_argument("--margin", type=float, default=0, help="transparent margin, percent of the longer side")
    p.add_argument("--square", action="store_true", help="centre on a square canvas")
    p.add_argument("--resize", metavar="WxH", help="final canvas size; the content is fitted inside, never stretched")
    p.set_defaults(func=cmd_trim)

    p = sub.add_parser("outline", help="add a die-cut border around a transparent sticker")
    p.add_argument("input")
    p.add_argument("output")
    p.add_argument("--width", type=int, default=12, help="border width in pixels (approximate)")
    p.add_argument("--color", default="#FFFFFF")
    p.set_defaults(func=cmd_outline)

    p = sub.add_parser("fit", help="resize and crop to an exact pixel size")
    p.add_argument("input")
    p.add_argument("output")
    p.add_argument("--size", required=True, metavar="WxH")
    p.add_argument("--mode", choices=("cover", "contain"), default="cover")
    p.add_argument("--anchor", choices=("center", "top", "bottom", "left", "right"), default="center")
    p.add_argument("--bg", default="transparent", help="fill for --mode contain: 'transparent' or a hex colour")
    p.set_defaults(func=cmd_fit)

    p = sub.add_parser("composite", help="stack layers, first is the bottom")
    p.add_argument("output")
    p.add_argument("layers", nargs="+")
    p.set_defaults(func=cmd_composite)

    p = sub.add_parser("prep", help="apply camera rotation, optionally shrink, save clean")
    p.add_argument("input")
    p.add_argument("output")
    p.add_argument("--max-side", type=int)
    p.set_defaults(func=cmd_prep)

    p = sub.add_parser("mask-box", help="binary mask from boxes or ellipses; white is editable")
    p.add_argument("output")
    p.add_argument("--like", metavar="IMAGE", help="take the size from this image")
    p.add_argument("--size", metavar="WxH")
    p.add_argument("--box", action="append", metavar="x0,y0,x1,y1")
    p.add_argument("--ellipse", action="append", metavar="x0,y0,x1,y1")
    p.set_defaults(func=cmd_mask_box)

    p = sub.add_parser("mask-from-alpha", help="binary mask from a cutout's shape")
    p.add_argument("input")
    p.add_argument("output")
    p.add_argument("--threshold", type=int, default=ALPHA_EMPTY)
    p.add_argument("--dilate", type=int, default=0, help="grow the white area by this many pixels")
    p.add_argument("--invert", action="store_true", help="make the background editable instead")
    p.set_defaults(func=cmd_mask_from_alpha)

    p = sub.add_parser("restore", help="after a masked edit, put the original's exact pixels back outside the mask")
    p.add_argument("original")
    p.add_argument("edited")
    p.add_argument("mask")
    p.add_argument("output")
    p.add_argument("--grow", type=int, default=0, help="widen the kept edit by this many pixels, to keep its soft edge or shadow")
    p.add_argument("--feather", type=float, default=0, help="soften the seam by this many pixels (pixels in the seam are then blended, not identical)")
    p.set_defaults(func=cmd_restore)

    p = sub.add_parser("mark", help="draw a red box or ring on a copy to point at one object")
    p.add_argument("input")
    p.add_argument("output")
    p.add_argument("--box", action="append", metavar="x0,y0,x1,y1")
    p.add_argument("--ellipse", action="append", metavar="x0,y0,x1,y1")
    p.add_argument("--stroke", type=int)
    p.set_defaults(func=cmd_mark)

    p = sub.add_parser("tile", help="2x2 repeat to check a texture for seams")
    p.add_argument("input")
    p.add_argument("output")
    p.set_defaults(func=cmd_tile)

    p = sub.add_parser("svg-info", help="what is inside an SVG: live text, fonts, vectors, bitmaps")
    p.add_argument("input")
    p.set_defaults(func=cmd_svg_info)

    p = sub.add_parser("normals", help="decode a surface-normal map to a .npy array of unit vectors")
    p.add_argument("input")
    p.add_argument("output")
    p.set_defaults(func=cmd_normals)

    p = sub.add_parser("masks", help="split a flat-colour instance map into one mask per object")
    p.add_argument("input")
    p.add_argument("output_dir")
    p.add_argument("--bg", default="#000000", help="background colour of the map")
    p.add_argument("--tolerance", type=int, default=16, help="colour grid size; lower separates similar colours")
    p.add_argument("--min-area", type=float, default=0.02, help="ignore regions smaller than this percent of the image")
    p.set_defaults(func=cmd_masks)

    return parser


def main(argv=None):
    args = build_parser().parse_args(argv)
    try:
        return args.func(args)
    except ToolError as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, indent=2))
        return 2


if __name__ == "__main__":
    sys.exit(main())
