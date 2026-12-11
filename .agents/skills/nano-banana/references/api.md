# API reference

Condensed from Google's live docs, read 2026-12-08. Each section names its source page. When this file and the live page disagree, the live page wins.

Lines marked **Observed** come from real calls made on 2026-12-08, usually one of each. They show what happened that day, not a guarantee.

## Contents

1. [Endpoint and headers](#endpoint-and-headers)
2. [Request fields](#request-fields)
3. [Input blocks](#input-blocks)
4. [response_format](#response_format)
5. [generation_config](#generation_config)
6. [Tools: Google Search grounding](#tools-google-search-grounding)
7. [Video as input](#video-as-input)
8. [Response shape](#response-shape)
9. [Multi-turn and storage](#multi-turn-and-storage)
10. [Model capabilities](#model-capabilities)
11. [Aspect ratios and pixel sizes](#aspect-ratios-and-pixel-sizes)
12. [Prices](#prices)
13. [Limits](#limits)
14. [Errors](#errors)
15. [Calling without nb.py: CLI, Python, JavaScript, curl](#calling-without-nbpy)
16. [The older generateContent API](#the-older-generatecontent-api)
17. [Batch](#batch)

## Endpoint and headers

```
POST https://generativelanguage.googleapis.com/v1beta/interactions
x-goog-api-key: <key>
Content-Type: application/json
Api-Revision: 2026-05-20
```

This is the Interactions API. Nano Banana 3's new features (transparency, layers, cutouts, perception maps, upscaling, SVG, hard masks, 8K) are documented as `v1beta` only. The REST URL above is already `v1beta`; in the SDKs you must ask for it (see below).

Source: `image-generation.md`, every REST example.

## Request fields

| Field | Type | Notes |
|---|---|---|
| `model` | string | Required. See [Model capabilities](#model-capabilities). |
| `input` | string or array | Required, except when upscaling a previous turn. A bare string is a text prompt. An array holds [input blocks](#input-blocks). |
| `response_format` | object or array | What to return. See [response_format](#response_format). |
| `generation_config` | object | `thinking_level` and `image_config.task`. |
| `tools` | array | Only `google_search` is useful for images. |
| `previous_interaction_id` | string | Continue an earlier turn. |
| `response_modalities` | array | `["text", "image"]`. Google's examples send it for SVG and hard-mask requests. |
| `store` | boolean | `false` stops the request being kept. **Observed:** `"store": false` is accepted, and the response then carries no `id`, so the turn cannot be continued. |

Do not send `generation_config.max_output_tokens`, `temperature` or `top_p`. The docs say `max_output_tokens` does not cap image output and can cause incomplete or failed requests, and that `temperature` and `top_p` are deprecated here and never affected image sampling.

## Input blocks

```json
{"type": "text", "text": "..."}

{"type": "image", "mime_type": "image/png", "data": "<base64>"}

{"type": "image", "mime_type": "image/png", "uri": "<Files API uri>"}

{"type": "image", "mime_type": "image/png", "data": "<base64>",
 "annotations": [{"type": "image_metadata", "reference_type": "base_image"}]}

{"type": "video", "mime_type": "video/mp4", "uri": "https://www.youtube.com/watch?v=..."}
```

- Accepted image types: PNG, JPEG, WEBP, HEIC, HEIF. (`image-understanding.md`)
- `reference_type` is `"base_image"` or `"mask"`, used only for hard-mask editing.
- Order matters when your prompt says "Image 1" and "Image 2": blocks are numbered in the order sent. `nb.py` sends images in `-i` order, then the text.
- Audio input is not supported for image generation.

## response_format

Pass one object for image-only output, or an array such as `[{"type": "text"}, {"type": "image", ...}]` to ask for the model's text as well. The docs say that with no `response_format` the model returns both text and image.

**Observed, and different from the docs:** `gemini-nano-banana-3` returned only the image in almost every case. Asked for "a two-line poem, and draw it", it returned text in 1 of 8 calls, across four request shapes (no `response_format`; the array alone; `response_modalities` alone; the array with `response_modalities`, which is what `--also-text` sends). `gemini-3-pro-image` returned the text in 3 of 4 calls. So treat text as a bonus on Nano Banana 3, and use Pro or a separate text request when the words matter. When text does come, it arrives in its own `model_output` step, before the step that holds the image.

| Field | Values | Notes |
|---|---|---|
| `type` | `"image"` | |
| `mime_type` | `"image/png"`, `"image/jpeg"` | Unset means JPEG for opaque results on Nano Banana 3, PNG for transparent ones. |
| `aspect_ratio` | see [table](#aspect-ratios-and-pixel-sizes) | Unset means match the input image, or 1:1 when there is none. |
| `image_size` | `"1K"`, `"2K"`, `"4K"`, `"8K"` | Capital K. Default 1K. 8K is Nano Banana 3 only. 3.1 Flash Image also has a 512px size. |
| `background` | `"auto"`, `"transparent"`, `"opaque"` | Nano Banana 3 only. |

How `background` and `mime_type` interact:

| `background` | What happens | Default type | Allowed `mime_type` |
|---|---|---|---|
| `auto` (default) | The model picks transparent or opaque from the prompt and the input's alpha channel | PNG if transparent, JPEG if opaque | PNG, JPEG, or unset |
| `transparent` | Forces a transparent RGBA PNG | PNG | PNG or unset. JPEG returns `400 INVALID_ARGUMENT` |
| `opaque` | Forces an opaque result, even from an RGBA input | JPEG | PNG, JPEG, or unset |

## generation_config

| Field | Values | Notes |
|---|---|---|
| `thinking_level` | `minimal`, `medium`, `high` | Nano Banana 3 and 2.1: all three, default `medium`. 3.1 Flash and Flash Lite: `minimal` or `high`, default `minimal`. Thinking cannot be switched off and is billed. No effect on upscaling. |
| `image_config.task` | `"upscale"`, `"svg_layering"` | Nano Banana 3 only. See [svg-and-upscale.md](svg-and-upscale.md). |

When to raise thinking: dense layouts, many objects, layer splits, perception maps, tight spatial registration. When to lower it: drafts and simple subjects, to cut latency.

## Tools: Google Search grounding

Lets the model look things up before it draws: weather, scores, recent events, a specific species or building.

```json
"tools": [{"type": "google_search"}]
"tools": [{"type": "google_search", "search_types": ["web_search", "image_search"]}]
```

- `nb.py`: `--search web`, `--search image`, `--search web+image`.
- Image Search (web images as visual context) works on Nano Banana 3, 2.1 and 3.1 Flash Image.
- Not supported at all on `gemini-3.1-flash-lite-image`.
- The response gains `google_search_call` and `google_search_result` steps, and `url_citation` annotations on text blocks.
- **Observed:** a weather-card request ran two searches. The `google_search_call` step listed the queries, the `google_search_result` step held the `search_suggestions` HTML, and `usage.grounding_tool_count` reported `[{"type": "google_search", "count": 2}]`. Searches are billed per search, so one image can use more than one.
- **Display rule:** when you use Image Search in something users see, Google's terms require you to show the `search_suggestions` HTML from the `google_search_result` step. Read https://aistudio.google.com/docs/terms.md before shipping that.
- Grounding cannot use web images of real people.
- Not available during upscaling or SVG generation.

## Video as input

Nano Banana 3, 2.1, 3.1 Flash and 3.1 Flash Lite can read a video and draw from it: thumbnails, posters, summary infographics.

```
nb.py generate "A poster that captures the key themes of this video" \
  --video "https://www.youtube.com/watch?v=..." --aspect 16:9
```

Public YouTube URLs go straight in. Local videos must be uploaded with the Files API first (https://aistudio.google.com/docs/files.md), then passed with `--file-uri <uri>=video/mp4`.

## Response shape

**Observed** shape of a real response (values shortened):

```json
{
  "id": "v1_...",
  "object": "interaction",
  "model": "gemini-nano-banana-3",
  "status": "completed",
  "created": "2026-12-08T19:01:59Z",
  "updated": "2026-12-08T19:01:59Z",
  "service_tier": "standard",
  "usage": {
    "total_tokens": 2291,
    "total_input_tokens": 48,
    "input_tokens_by_modality": [{"modality": "text", "tokens": 48}],
    "total_output_tokens": 1120,
    "output_tokens_by_modality": [{"modality": "image", "tokens": 1120}],
    "total_thought_tokens": 1123,
    "total_cached_tokens": 0,
    "total_tool_use_tokens": 0
  },
  "steps": [
    {"type": "thought", "signature": "<over a megabyte of encoded data>"},
    {"type": "model_output", "content": [
      {"type": "image", "mime_type": "image/jpeg", "data": "<base64>"}
    ]}
  ]
}
```

With search grounding, `google_search_call` and `google_search_result` steps come first. When text is returned it has its own `model_output` step: `{"type": "model_output", "content": [{"type": "text", "text": "..."}]}`.

Rules for reading it:

- Take images only from `model_output` steps. The docs say `thought` steps can hold up to two draft images in a `summary` list. In the live responses the thought step held only a `signature`, which was over a megabyte: do not print or log a raw response. `nb.py --save-response` strips it.
- There can be more than one `model_output` step. Read them all.
- `status` is `"completed"` on success. **Observed:** `"incomplete"` with no `steps` at all when `max_output_tokens` was sent.
- One response can hold several images (layers, cutouts, upscaled batches, SVG plus preview). Keep them in the order returned: for layer splits that order is the stacking order, bottom first.
- An SVG arrives as an image block whose `mime_type` contains `svg`.
- The SDK shortcut `interaction.output_image` returns only the last image. Loop over `steps` whenever more than one image is possible.

## Multi-turn and storage

- Every response has an `id`. Send it back as `previous_interaction_id` to continue. The server keeps the conversation, so you do not re-upload images.
- Settings such as `response_format`, `generation_config` and `tools` apply to one request only. Repeat them on each turn.
- By default requests are stored: 55 days on the paid tier. `store: false` opts out, and then `previous_interaction_id` cannot be used for that turn. (`interactions-overview.md`) **Observed:** a `store: false` response has no `id` at all.
- **Observed:** a follow-up edit and an upscale both worked from a `previous_interaction_id` without re-sending the image.
- Not supported with `previous_interaction_id`: layered SVG generation.

## Model capabilities

| | NB 3 | NB 2.1 | 3.1 Flash Image (NB 2) | 3.1 Flash Lite Image (NB 2 Lite) | 3 Pro Image (NB Pro) | 2.5 Flash Image |
|---|---|---|---|---|---|---|
| Model id | `gemini-nano-banana-3` | `gemini-nano-banana-2.1` | `gemini-3.1-flash-image` | `gemini-3.1-flash-lite-image` | `gemini-3-pro-image` | `gemini-2.5-flash-image` |
| Sizes | 1K 2K 4K 8K | 1K 2K 4K | 512px 1K 2K 4K | see live docs | 1K 2K 4K | 1K only |
| Extreme ratios (1:4, 4:1, 1:8, 8:1) | yes | yes | yes | see live docs | no | no |
| Transparency, cutouts, layers, perception, upscale, SVG, hard mask | **yes** | no | no | no | no | no |
| Thinking levels | minimal, medium, high | minimal, medium, high | minimal, high | minimal, high | not listed | not listed |
| Google Search grounding | web + image | web + image | web + image | **none** | web | see live docs |
| Video input | yes | yes | yes | yes | no | no |
| Reference images | 14 total: 10 objects, 4 people | same | same | not optimised | 14 total: 6 objects, 5 people, 3 style | works best with 3 |
| Interleaved text and pictures | not listed | not listed | not listed | not listed | yes | not listed |
| Free tier | **no** | see pricing page | see pricing page | see pricing page | see pricing page | see pricing page |

"See live docs" and "not listed" mean the pages read for this skill did not state it. Do not guess: check https://aistudio.google.com/docs/models.md.

Nano Banana 3 does not support function calling, structured outputs, code execution, context caching, URL context or the Live API. It does support the Batch API. Token limits: 131,072 in, 65,536 out.

## Aspect ratios and pixel sizes

Nano Banana 3. Token counts per output image: 1K 1,120; 2K 1,680; 4K 3,780; 8K 11,340.

| Ratio | 1K | 2K | 4K | 8K |
|---|---|---|---|---|
| 1:1 | 1024x1024 | 2048x2048 | 4096x4096 | 8192x8192 |
| 16:9 | 1344x756 | 2720x1530 | 5440x3060 | 10880x6120 |
| 9:16 | 756x1344 | 1530x2720 | 3060x5440 | 6120x10880 |
| 21:9 | 1493x640 | 3061x1312 | 6122x2624 | 12244x5248 |
| 3:2 | 1248x832 | 2496x1664 | 4992x3328 | 9984x6656 |
| 2:3 | 832x1248 | 1664x2496 | 3328x4992 | 6656x9984 |
| 4:3 | 1152x864 | 2336x1752 | 4672x3504 | 9344x7008 |
| 3:4 | 864x1152 | 1752x2336 | 3504x4672 | 7008x9344 |
| 5:4 | 1120x895 | 2272x1817 | 4544x3634 | 9088x7268 |
| 4:5 | 895x1120 | 1817x2272 | 3634x4544 | 7268x9088 |
| 4:1 | 2048x512 | 4096x1024 | 8192x2048 | 16384x4096 |
| 1:4 | 512x2048 | 1024x4096 | 2048x8192 | 4096x16384 |
| 8:1 | 2816x352 | 5632x704 | 11264x1408 | 22528x2816 |
| 1:8 | 352x2816 | 704x5632 | 1408x11264 | 2816x22528 |

Two things that surprise people:

- **The tiers are set by pixel area, not by TV standards.** "4K" at 16:9 is 5440x3060, larger than a 3840x2160 display. "2K" at 16:9 is 2720x1530, which does not cover 3840x2160. Pick the tier by the pixels you need, then crop with `imgtools.py fit`.
- **There is no 16:10, 32:9 or 9:19.5.** Generate the nearest ratio that fully covers the target and crop. See [design-playbook.md](design-playbook.md).

Other models use slightly different pixel sizes for the same ratio (for example 16:9 at 2K is 2752x1536 on Nano Banana 2.1). Their tables are in the live page under "Aspect ratios and image size".

## Prices

Nano Banana 3, US dollars (`models/gemini-nano-banana-3.md`). No free tier.

| | Standard | Batch |
|---|---|---|
| Input (text, image, video) per 1M tokens | $1.50 | $0.75 |
| Output text and thinking per 1M tokens | $7.50 | $3.75 |
| Output images per 1M tokens | $30.00 | $15.00 |
| One 1K image | $0.0336 | $0.0168 |
| One 2K image | $0.0504 | $0.0252 |
| One 4K image | $0.113 | $0.0567 |
| One 8K image | $0.3402 | $0.1701 |

- Upscaling: each input image counts as 1,120 input tokens; output is billed at the tier actually produced, capped at the tier requested.
- Layered SVG uses the normal text and image output rates.
- Google Search grounding: 5,000 free search requests a month shared across Gemini 3 and newer models, then $14 per 1,000. One request can trigger several searches.
- Thinking is always on and always billed, whether or not you read the thoughts.

`gemini-3-pro-image` costs about four times as much: $0.134 per 1K or 2K image and $0.24 per 4K image, with text and thinking at $12 per million tokens (`models/gemini-3-pro-image.md`).

**Observed** cost and time of whole calls on Nano Banana 3, worked out from the `usage` block of each response:

| Call | Image tokens | Thinking tokens | Cost | Time |
|---|---|---|---|---|
| Generate, 1K | 1,120 | 700 to 1,300 | $0.039 to $0.043 | 9 to 16 s |
| Edit one image, 1K | 1,120 | 600 to 1,400 | $0.040 to $0.046 | 11 to 26 s |
| Edit with two input images | 1,120 | 1,634 | $0.049 | 19 s |
| Upscale to 2K | 1,680 | 0 | $0.050 | 6 to 14 s |
| Upscale to 4K | 3,780 | 0 | $0.113 | 17 s |
| Upscale a 2K image to 8K | 11,340 | 0 | $0.340 | 42 s |
| Upscale a 1K image to 8K (2K pass, then 8K) | 1,680 + 11,340 | 0 | $0.39 | 55 s |
| Three layers at 1K, high thinking | 3 x 1,120 | 6,872 | $0.164 | 56 s |
| Layered SVG at 1K | not split out | 4,500 to 4,800 | $0.093 to $0.117 | 46 to 69 s |
| Instance map at 1K, high thinking | 1,120 | 5,334 | $0.075 | 32 s |
| Depth map at 2K, high thinking | 1,680 | 5,976 | $0.097 | 43 s |
| Normal map at 1K, high thinking | 1,120 | 12,612 | $0.135 | 66 s |

Each input image counted as roughly 1,100 input tokens. The upscale responses reported 1 input token and no thinking tokens, although the docs say each upscaled image is billed as 1,120 input tokens: the bill, not the `usage` block, is the authority.

Prices change. Confirm at https://aistudio.google.com/docs/pricing.md before quoting a figure the user will rely on.

## Limits

- Up to 14 reference images per request.
- 20 MB for the whole request when images are sent inline. Base64 encoding adds a third, so that is about 14 MB of image files in total. Larger: upload with the Files API.
- Hard-mask base image: between 512x512 and the 2K budget, aspect ratio at most 8:1.
- Upscale input: each side 16 to 16,384 px, at most 8192x8192 total, aspect ratio between 1:8 and 8:1.
- Languages that work best: English, Arabic (Egypt), German, Spanish (Mexico), French, Hindi, Indonesian, Italian, Japanese, Korean, Portuguese (Brazil), Russian, Ukrainian, Vietnamese, Chinese (Simplified).
- The model does not always return the exact number of images requested.
- Every output carries a SynthID watermark.
- Rate limits depend on the project's tier: https://aistudio.google.com/docs/rate-limits.md

## Errors

HTTP errors arrive as `{"error": {"code": ..., "message": ...}}`. Two shapes were seen on 2026-12-08: the Interactions style with a text `code` such as `invalid_request`, and the Google RPC style with a numeric `code` plus `"status": "PERMISSION_DENIED"`, sometimes wrapped in a one-item list. `nb.py` handles both.

| HTTP | Code | Meaning | Do |
|---|---|---|---|
| 400 | `INVALID_ARGUMENT`, message "API key not valid" | **Bad key** (observed live) | Run `find_key.py`; ask the user for a working key |
| 400 | `invalid_request` / `INVALID_ARGUMENT` | A field is wrong | See the list below |
| 400 | `failed_precondition` | Billing is off or a prerequisite is missing | The user must enable billing |
| 400 | `parameter_unknown` | Unknown field | Remove it; check the live docs |
| 401 | `authentication` | Key missing, invalid or expired | New key |
| 402 | `payment_required` | Prepaid credit used up | Do not retry; the user adds credit |
| 403 | `permission_denied` | No key sent (observed live), or the key lacks access, or the project needs verification or billing | Check the key and the project |
| 404 | `model_not_found` | Wrong model id | Fix `--model` |
| 429 | `rate_limit_exceeded`, `too_many_requests` | Too fast | Wait, retry with backoff |
| 429 | `quota_exceeded` | Daily quota used | Wait for reset or raise the quota |
| 500 | `api_error` | Server fault | Retry once |
| 503 | `service_unavailable` | Overloaded | Wait, retry |
| 504 | `deadline_exceeded` | Ran out of time | Smaller size or lower thinking |

Usual causes of a 400 on an image request. The first four were sent on purpose and **observed**; the message Google returned is quoted:

- `image_size` with a lowercase `k`: "The value '1k' is not supported for 'response_format.image_size'. Supported values: '512', '1K', '2K', '4K', '8K'."
- `background: transparent` with `mime_type: image/jpeg`: "Transparent image generation requires output MIME type 'image/png'."
- Text sent with `task: upscale`: "Request contains an invalid argument." The message does not say which argument, so check this list.
- 8K upscale from a 1K input: the same unhelpful "Request contains an invalid argument."
- An `aspect_ratio` sent with `task: upscale`.
- A hard mask that is JPEG, or not the same pixel size as the base image after its EXIF rotation, or all black.
- `previous_interaction_id` or tools with `task: svg_layering`.

**Observed:** sending `generation_config.max_output_tokens` did not return an error. It returned HTTP 200 with `"status": "incomplete"`, no steps and no image, and the thinking tokens were still billed. `nb.py` reports this as exit code 3.

When the call succeeds with status `completed` but no image comes back, generation was probably blocked. Codes to look for in the response: `image_safety`, `image_prohibited_content`, `image_recitation` (too close to copyrighted material), `image_other`, `no_image`, `safety`, `prohibited_content`. `nb.py` exits with code 3 and saves the response beside your output file. Rephrase and try again; do not try to get around a safety block.

Full list: https://aistudio.google.com/docs/api-errors.md

## Calling without nb.py

### Google's CLI (`gemini-api`)

Install and docs: https://aistudio.google.com/docs/cli.md. It reads `GEMINI_API_KEY` (not `GOOGLE_API_KEY`), or a key saved in the OS keychain with `gemini-api configure`.

```bash
# Generate. The CLI's default image model is gemini-nano-banana-2.1, so name the model.
gemini-api image "Friendly robot mascot in a sunlit workshop, space on the left for a headline" \
  -m gemini-nano-banana-3 --aspect-ratio 16:9 --image-size 2K --out hero.png

# Edit: -i adds an input image; repeat it for several
gemini-api image "Add a winter scarf and soft snowfall outside the window" \
  -m gemini-nano-banana-3 -i hero.png --out hero-winter.png

# Continue a turn
gemini-api image "Now make it dusk" --previous-interaction-id "$ID" --out hero-dusk.png

# Anything without its own flag goes in --body, which is merged with the flags
gemini-api image "A brass compass game icon" -m gemini-nano-banana-3 \
  --body '{"response_format":{"type":"image","background":"transparent"}}' --out compass.png
```

Two traps: setting the same key in a flag and in `--body` fails with exit code 2; and unknown **nested** keys in `--body` are dropped silently, so preview with `--dry-run -o json` and confirm every field survived. Flags shown here are the ones in Google's examples; run `gemini-api image --help` for the rest.

### Python (`google-genai`)

```python
import base64
from google import genai

# v1beta is required for Nano Banana 3 features. Timeout is in milliseconds.
client = genai.Client(http_options={"api_version": "v1beta", "timeout": 300_000})

with open("photo.png", "rb") as f:
    image_b64 = base64.b64encode(f.read()).decode("utf-8")

interaction = client.interactions.create(
    model="gemini-nano-banana-3",
    input=[
        {"type": "image", "mime_type": "image/png", "data": image_b64},
        {"type": "text", "text": "Turn the brass into weathered copper. Keep the silhouette."},
    ],
    response_format={"type": "image", "background": "transparent", "image_size": "2K"},
    generation_config={"thinking_level": "medium"},
)

index = 0
for step in interaction.steps:
    if step.type != "model_output":
        continue
    for block in step.content:
        if block.type == "image":
            with open(f"out_{index}.png", "wb") as f:
                f.write(base64.b64decode(block.data))
            index += 1

print(interaction.id)  # pass as previous_interaction_id to continue
```

The client reads `GEMINI_API_KEY` or `GOOGLE_API_KEY`; if both are set, `GOOGLE_API_KEY` wins.

### JavaScript (`@google/genai`)

```javascript
import { GoogleGenAI } from "@google/genai";
import * as fs from "node:fs";

const ai = new GoogleGenAI({ httpOptions: { apiVersion: "v1beta" } });

const interaction = await ai.interactions.create({
  model: "gemini-nano-banana-3",
  input: "A brass steampunk compass game icon with crisp silhouette edges",
  response_format: { type: "image", background: "transparent", aspect_ratio: "1:1", image_size: "2K" },
});

if (interaction.output_image?.data) {
  fs.writeFileSync("compass.png", Buffer.from(interaction.output_image.data, "base64"));
}
```

### curl

```bash
curl -sS --max-time 300 -X POST \
  "https://generativelanguage.googleapis.com/v1beta/interactions" \
  -H "x-goog-api-key: $GEMINI_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Api-Revision: 2026-05-20" \
  -d '{"model":"gemini-nano-banana-3","input":"A red paper boat on calm water","response_format":{"type":"image","image_size":"1K"}}' \
  -o resp.json

jq -r '[.steps[] | select(.type=="model_output") | .content[] | select(.type=="image")][0].data' resp.json \
  | base64 -d > boat.jpg
```

For image inputs, build the body with `jq -n --rawfile img file.b64 '{...}'` so the base64 never passes through shell quoting.

## The older generateContent API

Nano Banana 3 is also reachable through `generateContent`. The same features have different names there (`models/gemini-nano-banana-3.md`):

| Interactions API | generateContent |
|---|---|
| `response_format.background` | `imageConfig.background` |
| `generation_config.image_config.task: "upscale"` | `imageConfig.task: "UPSCALE"` |
| `generation_config.image_config.task: "svg_layering"` | `imageConfig.task: "SVG_LAYERING"` |
| `reference_type: "base_image"` / `"mask"` | `Part.image_metadata.reference_type: "BASE_IMAGE"` / `"MASK"` |

Use the Interactions API for new work. If you are editing code that already uses `generateContent`, keep it and use these names.

## Batch

Every capability here can run as a batch job at half price, in exchange for waiting. Use it for large sets where nobody is watching each image. Docs: https://aistudio.google.com/docs/batch-api.md
