---
name: nano-banana
description: Make, edit and finish images with Nano Banana, Google's Gemini native image models (gemini-nano-banana-3 and family), through the Gemini API. Use this skill whenever the user wants an image created or changed - text-to-image, detailed edits to one or several photos they supply, logos, icons, stickers, computer or phone wallpapers, backgrounds, product shots, posters, infographics, transparent PNGs, background removal and object cutouts, layered or editable SVG, upscaling to 4K or 8K, text and named fonts in images, exact hex colours, splitting an image into layers, mask-limited edits, depth maps, 3D surface normals and dense segmentation. Trigger on "Nano Banana", "Gemini image", "generate an image", "edit this picture", "remove the background", "make it transparent", "upscale this", or whenever image files arrive with a request to change them, even if no model is named. Covers finding or safely requesting an API key, exact request shapes, tested helper scripts and design guidance.
---

# Nano Banana

Nano Banana is Google's name for the Gemini models that make and edit images natively. You send text, images or video; you get images back. The current model, **Nano Banana 3** (`gemini-nano-banana-3`), also does true transparent backgrounds, object cutouts, layer splitting, layered SVG, upscaling to 8K, mask-limited edits, and depth, surface-normal and segmentation maps.

Everything here was read from Google's live documentation on 2026-12-08, the day Nano Banana 3 became generally available, and the main features were then run against the real API that same day. Where a statement comes from a live test rather than the docs, it says so. This API changes often. **When a call fails in a way this skill does not explain, or the user asks for something not covered here, read the live page before guessing:**

`https://aistudio.google.com/docs/image-generation.md` (plain markdown; fetch it with any HTTP tool)

More links: [references/live-docs.md](references/live-docs.md).

## How to work

1. **Get a key** (next section). Without one, nothing else works.
2. **Look at what the user gave you.** If they supplied images, open and view them before you write a prompt. You cannot describe an edit to a picture you have not seen.
3. **Pick the task** in the table below. For anything beyond a plain generate or a simple edit, read the reference file the table names.
4. **Run it** with `scripts/nb.py`. Add `--dry-run` first when the request is unusual: it prints the request, needs no key and costs nothing.
5. **Look at the result yourself.** Open the file, and run `scripts/imgtools.py info` on it. Fix and re-run before you show the user.
6. **Report** what you made, where it is saved, and roughly what it cost.

Every call is billed to the user. Make the images the user asked for; do not generate speculatively.

## Step 1: the API key

Look in your own environment first:

```
python <skill-dir>/scripts/find_key.py
```

It checks `GEMINI_API_KEY` and `GOOGLE_API_KEY` (and, on Windows, variables saved after your shell started), confirms the key with a free metadata call, and prints JSON. **It never prints the key**, only where it came from and a short fingerprint.

| Exit code | Meaning | What to do |
|---|---|---|
| 0 | A usable key exists | Carry on. `nb.py` finds the same keys by itself, and moves to the next one if the first is rejected. |
| 1 | No key found | Ask the user (below). If the JSON says the `gemini-api` CLI holds a credential, use that CLI instead of `nb.py`. |
| 2 | A key exists but Google rejected it | Tell the user which source was rejected, and ask for a working key. |

Do not go looking through `.env` files, password stores or other projects on your own initiative. If the user or the project says the key lives in a particular file, pass it explicitly: `--dotenv path/to/file`.

### Asking the user for a key

Ask once, plainly, and give them the safer option first. Something like:

> I need a Gemini API key to make images and did not find one in this environment. You can create one at https://aistudio.google.com/api-keys. Nano Banana 3 needs a project on the paid tier.
>
> The safest way is to set it yourself so it never appears in our chat: set the environment variable `GEMINI_API_KEY` and tell me when it is done. If you would rather paste a key here, use a temporary one and delete it when we finish, because anything pasted into a chat is kept in the transcript.

Then follow these rules. Each one exists because a leaked key lets someone else spend the user's money.

- **Use a pasted key through the environment only.** Set `GEMINI_API_KEY` for the command you are running. Never write it to a file, a script, a commit, a memory note or a log.
- **Never put the key in a URL or a command-line flag.** `?key=...` ends up in server and proxy logs; a flag ends up in shell history and process lists. The scripts send it only as the `x-goog-api-key` header and have no `--api-key` flag on purpose.
- **Never echo it back**, not even partly. Refer to it by source ("the key you pasted").
- **When a pasted key is no longer needed, say so:** remind the user to delete or rotate it at https://aistudio.google.com/api-keys.
- Run `find_key.py` again after the user sets a key, so you know it works before you spend time on prompts.

Why a key can fail even when it looks fine: Google now rejects unrestricted standard keys, blocks dormant ones, and offers Nano Banana 3 on the paid tier only. A bad key comes back as HTTP 400 "API key not valid", not 401.

Do not judge a key by its shape. Formats differ between key types, and a working key may look nothing like the ones you have seen before. Let `find_key.py` confirm it.

## Step 2: choose the model

| Model id | Use it for | Limits to know |
|---|---|---|
| `gemini-nano-banana-3` | **Default.** The only model with transparency, cutouts, layers, SVG, upscaling, hard masks, perception maps and 8K. | Paid tier only. New features need API version `v1beta`. |
| `gemini-3-pro-image` (Nano Banana Pro) | Dense text layouts, a written reply alongside the picture, heavy reasoning, up to 3 style reference images. | About four times the price per image ($0.134 against $0.034 at 1K). No 1:4, 4:1, 1:8, 8:1 ratios. Max 4K. |
| `gemini-3.1-flash-lite-image` (Nano Banana 2 Lite) | Cheapest, fastest bulk drafts. | No Google Search grounding. Weak at multi-image and multi-turn edits. |
| `gemini-nano-banana-2.1` | Previous workhorse, still available. Default of Google's own CLI. | 1K to 4K. None of the Nano Banana 3 features. |
| `gemini-3.1-flash-image`, `gemini-2.5-flash-image` | Older models. Avoid for new work. | 3.1 Flash adds a 512px size. |

Start with Nano Banana 3. Try Pro when a text-heavy layout keeps coming out wrong.

## Step 3: pick the task

`nb.py` lives in `scripts/`. Paths below are shortened.

| The user wants | Command | Read first |
|---|---|---|
| A new image from a description | `nb.py generate "..." --aspect 16:9 --size 2K --mime png` | [prompting.md](references/prompting.md) |
| A change to an image they supplied | `nb.py edit "..." -i photo.jpg --mime png` | [editing.md](references/editing.md) |
| Several images combined | `nb.py edit "Image 1 is ... Image 2 is ..." -i a.png -i b.png` | [editing.md](references/editing.md) |
| One region changed, every other pixel kept | `imgtools.py mask-box`, then `nb.py edit "..." -i base.png --mask mask.png`, then `imgtools.py restore` | [editing.md](references/editing.md) |
| A transparent PNG (icon, sticker, logo) | `nb.py generate "..." --background transparent` | [transparency-and-layers.md](references/transparency-and-layers.md) |
| Background removed, or objects cut out | `nb.py edit "Segment and extract only the ..." -i scene.jpg --background transparent` | [transparency-and-layers.md](references/transparency-and-layers.md) |
| An image split into layers | `nb.py edit "Decompose ... (1) ... (2) ..." -i poster.png --mime png --thinking high` | [transparency-and-layers.md](references/transparency-and-layers.md) |
| An editable SVG | `nb.py svg "..." --aspect 3:4 --out poster` | [svg-and-upscale.md](references/svg-and-upscale.md) |
| A bigger version of an image, up to 8K | `nb.py upscale -i small.png --size 4K` (or `2K`, `8K`) | [svg-and-upscale.md](references/svg-and-upscale.md) |
| Depth map, surface normals, dense segmentation | `nb.py perceive depth -i room.png` | [perception.md](references/perception.md) |
| Exact wording, a named font, exact colours | Quote the text, name the font, give hex codes | [text-and-fonts.md](references/text-and-fonts.md) |
| An image built on current facts | add `--search web` (or `web+image`) | [api.md](references/api.md) |
| A poster or thumbnail from a video | add `--video <YouTube URL>` | [api.md](references/api.md) |
| A wallpaper, sticker, logo, icon set, background or product shot | Design rules and sizes per asset type | [design-playbook.md](references/design-playbook.md) |
| Hundreds of images | Batch API, half price | [api.md](references/api.md) |

Run `nb.py <command> --help` for every flag.

## The request on one screen

`nb.py` builds this for you. Know the shape so you can read a dry run and write a `raw` body when a new feature appears.

```json
POST https://generativelanguage.googleapis.com/v1beta/interactions
x-goog-api-key: <key>      Api-Revision: 2026-05-20      Content-Type: application/json

{
  "model": "gemini-nano-banana-3",
  "input": [
    {"type": "image", "mime_type": "image/png", "data": "<base64>"},
    {"type": "text", "text": "what to make or change"}
  ],
  "response_format": {
    "type": "image",
    "mime_type": "image/png",
    "aspect_ratio": "16:9",
    "image_size": "2K",
    "background": "transparent"
  },
  "generation_config": {
    "thinking_level": "high",
    "image_config": {"task": "upscale"}
  },
  "tools": [{"type": "google_search"}],
  "previous_interaction_id": "<id of the turn to continue>"
}
```

Only `model` and `input` are required. Images come back base64-encoded inside `steps[]`, in steps whose `type` is `"model_output"`. Steps of type `"thought"` can hold draft images: ignore them. Full field list, sizes, prices and errors: [references/api.md](references/api.md).

## Editing images the user gives you

Be confident here. Detailed editing of supplied images is what this model is built for: it changes what you name and holds the rest of the scene, keeps people and products recognisable across turns, and accepts up to 14 images in one request. Do not fall back to telling the user how to do it in an image editor, and do not hedge about whether it is possible. Do the edit, look at it, and refine.

Work up this ladder. Start at the lowest rung that fits, and climb one rung when an edit changes things it should not have.

1. **Say it.** Name the one thing to change and what must stay: `"Change only the sofa to brown leather. Keep the room, the cushions and the lighting exactly as they are."` This handles most edits.
2. **Point at it.** When several similar objects could match, draw a red box on a copy (`imgtools.py mark`), send the clean original as Image 1 and the marked copy as Image 2, and say which is which.
3. **Mask it.** When the change must stay inside one region, build a black-and-white mask (`imgtools.py mask-box mask.png --like base.png --box x0,y0,x1,y1`) and pass `--mask mask.png`. White is editable, black is kept. The mask confines the edit but does not return identical bytes outside it: in a live test the picture was blended within about 20 pixels of the mask edge. When the rest must be exactly the original, finish with `imgtools.py restore base.png edited.png mask.png final.png`, which puts the original's pixels back.
4. **Layer it.** When the user will keep changing separate elements, split the image into layers once, edit single layers, and restack them with `imgtools.py composite`.

Habits that keep edits clean:

- **One change per turn.** Continue with `--previous <interaction_id>` (printed by every run, except with `--no-store`) instead of re-uploading the output. The model keeps the history, and you avoid re-encoding the image each time.
- **Leave `--aspect` off** when editing. The output then takes the input's shape. Setting a different ratio makes the model recompose the picture.
- **Use `--mime png`** through an edit chain. JPEG is the default and loses a little quality on every round trip.
- **Number the images and give each a job:** `"Image 1 is the room. Image 2 is the lamp to add. Image 3 shows the style to match."` Nano Banana 3 holds up to 10 objects and 4 people faithfully in one request.
- **Describe what must survive.** For faces, logos and label text, state their details and say they must remain unchanged.
- **Phone and camera photos:** run `imgtools.py prep` first if you will draw a mask. Masks must match the picture as displayed, after the camera's rotation is applied.

Two things to tell the user when they matter: the API keeps requests (including uploaded images) for 55 days on the paid tier unless you pass `--no-store`, which also turns off `--previous`; and every output carries an invisible SynthID watermark and C2PA credentials marking it as AI-made.

Recipes for every kind of edit: [references/editing.md](references/editing.md).

## Rules that prevent most failures

- **Sizes use a capital K:** `1K`, `2K`, `4K`, `8K`. A lowercase `k` is rejected.
- **The default output is JPEG** unless you ask for transparency, upscales included. Pass `--mime png` for graphics, text, flat colour, and anything you will process further. `nb.py` always saves with the extension that matches the bytes it received and tells you when that differs from what you asked for.
- **Expect a picture and no words.** Nano Banana 3 seldom returns text beside the image even when asked with `--also-text`: 1 of 8 live calls. `gemini-3-pro-image` did in 3 of 4. If the user needs a caption or copy, write it yourself.
- **Transparency needs PNG.** `background: transparent` with JPEG returns an error.
- **For a transparent result, describe only the subject.** Never write "checkerboard", "white background", "black background" or "solid background": the model may paint them in, or leave a pale or dark fringe.
- **Layer splits:** do not set `--background` (it would make the base layer transparent too); do set `--mime png`; match the input's aspect ratio; name every layer you want.
- **Upscaling takes images only.** Text or an aspect ratio makes it fail.
- **8K needs an input of at least 2K.** The API has no 1K-to-8K upscaler, so a small image goes up in two passes: to 2K, then that result to 8K. `nb.py upscale --size 8K` does both passes for you and tells you so: its output lists the 2K pass with its own interaction id and usage. `--dry-run` shows the plan first, `--keep-2k` saves the 2K image, and `--one-call` turns the automatic pass off so you can run each step yourself.
- **SVG is single-turn** and cannot use search tools.
- **Never send `max_output_tokens`, `temperature` or `top_p`.** They do not control image generation and can break the request. Use `thinking_level` and `image_size`.
- **Allow 300 seconds or more** for 4K, 8K, high thinking, layer splits and SVG. `nb.py` defaults to 300.
- **Count what came back.** The model does not always return the number of images you asked for.
- **Up to 14 input images, 20 MB per request** when sent inline. The 20 MB is the encoded request, which is about 14 MB of image files. Shrink with `imgtools.py prep big.jpg small.png --max-side 2048`.
- **Decide exact wording before you ask for text in an image**, and put it in quotes.

## Check your output

A model that makes pictures can make a wrong picture confidently. Before showing the user:

- **View it.** Read the image file. Check the thing they asked for is there and nothing else changed.
- `imgtools.py info file.png` reports the true pixel size, whether the alpha channel is really transparent (an RGBA file can be fully opaque), and the bounds of the visible content.
- `imgtools.py preview cutout.png look.png --bg "#101010"` (and again with `"#FFFFFF"`) shows edge fringes that a transparent viewer hides.
- `imgtools.py svg-info file.svg` lists the live text, fonts, and whether the layers are true vectors or embedded bitmaps.
- Read any text in the image letter by letter. Misspellings are the most common defect.

## Cost

Nano Banana 3, standard pricing, per output image: **1K $0.034, 2K $0.050, 4K $0.113, 8K $0.340**. Thinking and text output are billed on top at $7.50 per million tokens; input at $1.50 per million. Batch jobs cost half. Google Search grounding has its own per-request charge after a monthly free allowance.

Thinking is the part people forget. What whole calls cost and took in live tests on 2026-12-08:

| Call | Cost | Time |
|---|---|---|
| Generate or edit one 1K image | $0.04 to $0.05 | 9 to 26 s |
| Upscale to 2K / to 4K | $0.05 / $0.11 | 6 to 17 s |
| Upscale a 1K image to 8K (two passes) | $0.39 | about 1 min |
| Split into 3 layers at 1K, high thinking | $0.16 | about 1 min |
| Layered SVG at 1K | $0.09 to $0.12 | 45 to 70 s |
| Depth, normals or instance map, high thinking | $0.07 to $0.14 | 30 to 70 s |

At high thinking the thinking can cost more than the image: one 1K normal map used 12,600 thinking tokens, about $0.09, nearly three times the price of the image itself.

Draft at 1K. When the user approves a draft, upscale *that image* rather than regenerating at a larger size: a regeneration is a different picture. Tell the user before a run that will cost more than a few dollars.

## Other ways to call the API

`nb.py` needs only Python. If the project already uses something else, match it:

- **Google's CLI:** `gemini-api image "..." -m gemini-nano-banana-3 --aspect-ratio 16:9 --image-size 2K --out file.png`. Its default model is Nano Banana 2.1, so pass `-m`. It reads `GEMINI_API_KEY` only.
- **Python SDK:** `google-genai`, `client.interactions.create(...)`.
- **JavaScript SDK:** `@google/genai`, `ai.interactions.create({...})`.

Snippets for all three: [references/api.md](references/api.md).

## Reference files

| File | Read it when |
|---|---|
| [references/api.md](references/api.md) | You need a field name, a size or price table, an error meaning, SDK or CLI syntax, search grounding, video input or batch |
| [references/editing.md](references/editing.md) | The user supplied images to change |
| [references/transparency-and-layers.md](references/transparency-and-layers.md) | Transparent assets, background removal, cutouts, layer splitting and restacking |
| [references/svg-and-upscale.md](references/svg-and-upscale.md) | Editable SVG, or making an image larger |
| [references/perception.md](references/perception.md) | Depth, 3D surface normals, dense or instance segmentation |
| [references/text-and-fonts.md](references/text-and-fonts.md) | Words in images, named fonts, exact colours, translation |
| [references/prompting.md](references/prompting.md) | Writing a prompt for any kind of image |
| [references/design-playbook.md](references/design-playbook.md) | Wallpapers, stickers, logos, icons, backgrounds, product images: design rules and target sizes |
| [references/live-docs.md](references/live-docs.md) | You need the current official source |

## Scripts

| Script | What it does |
|---|---|
| `scripts/find_key.py` | Finds and confirms an API key without printing it |
| `scripts/nb.py` | `check`, `generate`, `edit`, `upscale`, `svg`, `perceive`, `raw`. Standard library only |
| `scripts/imgtools.py` | `info`, `preview`, `trim`, `outline`, `fit`, `composite`, `prep`, `mask-box`, `mask-from-alpha`, `restore`, `mark`, `tile`, `svg-info`, `normals`, `masks`. Needs Pillow; the last two need numpy |

## What has been proven

Run against the real API on 2026-12-08, once each unless noted, with `gemini-nano-banana-3`: key check; text to image; a plain edit; a hard-mask edit; a multi-turn edit; a two-image composite; a transparent asset and an edit of it; an object cutout; a three-layer split and restack; upscaling to 2K, 4K and 8K, from a file and from a previous turn; layered SVG from text and from an image; depth, surface-normal and instance maps; Google Search grounding; `--no-store`; named fonts and hex colours. Four deliberately wrong requests were rejected as the rules above say.

**Not run:** generating a new image directly at 8K (8K was reached by upscaling), video input, Image Search grounding, more than two input images, the Batch API, Files API uploads, Google's `gemini-api` CLI, and every model other than Nano Banana 3 (apart from four `gemini-3-pro-image` calls). Those parts rest on the docs alone.

One run of each is thin evidence. If a real call returns something these scripts do not expect, trust the live docs and fix the script. Details and measurements are in the reference files, and the list of what is observed rather than documented is at the end of [references/live-docs.md](references/live-docs.md).

## Using the artwork in Giltpip

Before generating or extracting art for this repository, read the [Giltpip animation skill](../giltpip-animation/SKILL.md). It shows how the paintings were composed, how to cut and register limbs and props for motion, and which poses to compare when reviewing the result.
