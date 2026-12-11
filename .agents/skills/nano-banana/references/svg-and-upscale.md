# Layered SVG and upscaling

Nano Banana 3 only, API version `v1beta`. Both features are switched on with `generation_config.image_config.task`. Source: `image-generation.md`, sections "Layered SVG generation" and "Direct upsampling".

## Contents

1. [Layered SVG: what you get](#layered-svg-what-you-get)
2. [Generate an SVG](#generate-an-svg)
3. [Inspect the SVG before you promise anything](#inspect-the-svg-before-you-promise-anything)
4. [Edit the SVG by hand](#edit-the-svg-by-hand)
5. [When you need a true vector](#when-you-need-a-true-vector)
6. [Upscaling: what it does](#upscaling-what-it-does)
7. [Upscale an image](#upscale-an-image), including [reaching 8K](#reaching-8k)
8. [Upscaling rules](#upscaling-rules)
9. [Which size to ask for](#which-size-to-ask-for)

## Layered SVG: what you get

One request returns two files:

- an **SVG** (`image/svg+xml`): self-contained, with live `<text>` elements and `<g>` groups you can edit;
- a flattened **PNG preview** of the same design.

Google's launch post describes the SVG as carrying editable text (rewrite, restyle or move the copy inside the file) and "adaptive scene effects" such as shadows and reflections that respond to the scene.

**What is inside, observed on 2026-12-08.** The docs do not say whether the artwork is true vector or embedded bitmap. Two live results say: both.

| | Poster from a text prompt | Poster from an input image |
|---|---|---|
| File size | 0.7 MB | 2.5 MB |
| Named `<g>` groups | 4 (`title-paris-jazz`, `geometric-field`, `saxophone-silhouette`, `header-typography`) | 5 (`layer-background`, `layer-fox`, `layer-title` and two more) |
| Live `<text>` | the title, exactly as asked | the title, exactly as asked |
| Font | asked for Futura Bold; file says `'Jost', 'Futura', sans-serif` | file says `'Futura', 'Jost', sans-serif` |
| True vector shapes | 22 (paths, rectangles, circles) | none |
| Embedded bitmaps | 1 JPEG | 2 (one PNG, one JPEG) |
| Colours | the three hex codes requested appear exactly in the fills | not checked |

What this means in practice:

- **The text is real and editable.** That part of the promise holds.
- **Simple geometric artwork can come back as true vector; textured or illustrative artwork comes back as embedded bitmaps.** Neither file passed `scales_cleanly`. Do not tell a user a layered SVG will scale to any size without checking.
- **The font is a stack, and the model adds a free look-alike.** Jost is an open geometric typeface close to Futura. A viewer uses the first font in the stack that is installed, so the same file can render in Jost on one machine, Futura on another, and a generic sans-serif on a third.
- **Layers are named**, which makes hand edits easy.

Inspect every SVG (below) before you describe it to the user.

## Generate an SVG

```
python scripts/nb.py svg \
  "A minimalist mid-century modern poster for a jazz festival in Paris, bold geometric saxophone silhouette, warm terracotta, navy, and cream palette, clean title 'PARIS JAZZ 2026'." \
  --aspect 3:4 --size 2K --out poster
# -> poster.svg and poster-preview.png
```

Rules:

- **Single turn only.** `--previous` is not supported with this task. To change the result, edit the SVG yourself or generate again with a better prompt.
- **No tools.** Google Search, Image Search and code execution are unavailable.
- **Allow 300 seconds or more.**
- Billed at the normal text and image output rates; there is no separate SVG price.
- The docs show text prompts only. Passing an input image is **not documented, but it worked** in one live test: `nb.py svg "Turn this illustration into a layered poster with the title 'AUTUMN' set in Futura Bold at the top." -i scene.png --aspect 16:9` returned an SVG with the scene as bitmap layers and the title as live text. The command still prints a warning, because undocumented behaviour can change. If it is rejected, describe the image in words, or split it into layers instead ([transparency-and-layers.md](transparency-and-layers.md)).
- Allow about a minute: the two live runs took 46 and 69 seconds and cost $0.09 and $0.12.

Prompting for a useful SVG:

- Put every piece of text in quotes, exactly as it should read.
- Name the font you want ([text-and-fonts.md](text-and-fonts.md)).
- Name the elements you want as separate groups: "title, subtitle, date line, saxophone illustration, background".
- Give colours as hex codes.
- Prefer flat, graphic styles. A photographic scene cannot be expressed as clean vector shapes.

## Inspect the SVG before you promise anything

```
python scripts/imgtools.py svg-info poster.svg
```

| Field | What it tells you |
|---|---|
| `live_text` | The text that is really editable. If the headline is missing here, it was drawn as shapes or pixels. |
| `fonts` | The font stack the file asks for, in order. The viewer uses the first one it has installed, so check which that will be on the user's machine. |
| `groups` | How many `<g>` layers there are. |
| `vector_shapes` | Count of paths and basic shapes. |
| `embedded_bitmaps`, `image_elements` | Bitmaps inside the file. |
| `scales_cleanly` | `true` only when there are no bitmaps. |

Also view `poster-preview.png`, and open the SVG in a browser if you can: the preview is what the model intended; the SVG in a viewer is what the user will see, and a missing font can make them differ.

Tell the user what you found in plain words. "The title and date are live text you can retype; the saxophone is an embedded picture, so it will blur if enlarged a lot" is more useful than "here is your SVG".

## Edit the SVG by hand

An SVG is a text file. For small changes, edit it directly instead of paying for another generation:

- **Change the wording:** edit the contents of the `<text>` element.
- **Change the font:** edit `font-family` on the `<text>` element or in the `<style>` block. This is exact, unlike asking a model.
- **Change a colour:** edit `fill` or `stroke` hex values.
- **Move or hide a layer:** edit the `transform` on its `<g>`, or add `display="none"`.

After any edit, run `svg-info` again and view the file.

Fonts in SVG are looked up on the viewer's machine. For a file that must look identical everywhere, convert the text to outlines once the wording is final. Inkscape can do this from the command line (`inkscape in.svg --export-text-to-path --export-filename out.svg` in Inkscape 1.x; this is from general knowledge, so confirm with `inkscape --help`). Outlined text is no longer editable, so keep the live-text version too.

## When you need a true vector

For a logo or icon that must scale from a favicon to a billboard, `scales_cleanly` must be `true`. Both live SVGs contained bitmaps, so expect to need another route:

1. **Generate a clean flat raster** designed to be traced: "flat vector-style mark, solid shapes, 2 colours, no gradients, no shading, no texture", transparent background, `--size 2K`.
2. **Trace it** with a vectoriser such as `vtracer`, `potrace` (one-colour shapes) or Inkscape's Trace Bitmap.
3. **Set the wordmark as real text** in the SVG with the brand font, rather than tracing letters.
4. Run `svg-info` on the result and view it at 16 px and at full screen.

For simple geometric marks it is often faster and cleaner to write the SVG by hand from the raster concept.

## Upscaling: what it does

Makes an existing image larger while keeping its composition and aspect ratio. It is not a prompt-driven edit: you send only images. The model writes its own detail-enrichment prompt, or reuses the generation prompt when you upscale a previous turn.

Use it when the user has approved a picture and wants that same picture bigger. Regenerating at a larger size gives a different picture.

## Upscale an image

```
# One image
python scripts/nb.py upscale -i draft_1k.png --size 4K --mime png --out final.png

# Several at once: one output per input, in the same order
python scripts/nb.py upscale -i a.png -i b.png -i c.png --size 2K --out set.png

# The images made in an earlier turn, without uploading them again
python scripts/nb.py upscale --previous v1_abc123 --size 4K --out final.png

# All the way to 8K, from an image of any size
python scripts/nb.py upscale -i draft_1k.png --size 8K --out final_8k.jpg
```

### Reaching 8K

The API has no upscaler from 1K to 8K. An 8K upscale needs an input that is already 2K or larger, so a small image has to go up in two passes: first to 2K, then that 2K result to 8K.

`nb.py upscale --size 8K` handles this for you, and does it in the open:

- **Large input** (more than about 2.1 megapixels, or a long side of 4,096 pixels or more): one call.
- **Small input:** it upscales to 2K, then upscales that result to 8K by its interaction id, with no second upload.
- **Size unknown** (a `--previous` turn, a `--file-uri`, or no Pillow installed): it tries one call, and if the API refuses, falls back to the two passes.

The JSON it prints tells you which happened. After two passes, `notes` says so and `earlier_calls` holds the 2K pass: its interaction id, its token usage and, with `--keep-2k`, its file. If the 8K pass fails, the 2K image is saved anyway, because it has been paid for.

| Flag | Effect |
|---|---|
| `--dry-run` | Prints the request and the plan (one call, two passes, or try-then-fall-back). Free. |
| `--keep-2k` | Also saves the intermediate 2K image as `<name>-2k.png`. |
| `--one-call` | Sends exactly one request as written. No automatic 2K pass. A refusal is reported. |

You can run the same thing by hand whenever you want control, for example to look at the 2K result before spending on 8K:

```
python scripts/nb.py upscale -i draft_1k.png --size 2K --mime png --out step_2k.png
# read "interaction_id" from the output, view step_2k.png, then:
python scripts/nb.py upscale --previous v1_abc123 --size 8K --out final_8k.jpg
```

Mixed batches are not split for you: if some images are large enough for a direct 8K upscale and some are not, the command stops and asks you to run them separately.

## Upscaling rules

| Rule | Detail |
|---|---|
| Images only | 1 to 14 images, or `--previous`. Any text returns `400 INVALID_ARGUMENT`. |
| No aspect ratio | Each output keeps its input's ratio. Setting one returns `400`. |
| Target sizes | `2K` (default), `4K`, `8K`. |
| Input limits | Each side 16 to 16,384 px; at most 8192x8192 in total; aspect ratio between 1:8 and 8:1. |
| 8K needs a 2K input | At least a long side of 4,096 px, or more than about 2.1 megapixels (a square 2K image is 2048x2048). Smaller inputs fail. From 1K, upscale to 2K first, then upscale that to 8K. `nb.py` does this for you: see [Reaching 8K](#reaching-8k). |
| Scaling factor at 4K | Inputs up to about 2.1 megapixels are enlarged 4x (512x512 becomes 2048x2048; 1024x1024 becomes 4096x4096). Larger inputs are enlarged 2x (2048x2048 becomes 4096x4096). |
| Small inputs | 2K and 4K accept inputs down to 16 px with no pre-enlarging. |
| No tools, no thinking control | Search is unavailable and `thinking_level` has no effect. |
| Time | Allow 300 seconds or more for 4K and 8K. |

Billing: 1,120 input tokens per image, and output at the tier actually produced, capped at the tier you asked for. Example from the docs: a 512x512 image upscaled with `4K` comes out 2048x2048 and is billed as 2K (about $0.05), not 4K.

**Observed on 2026-12-08** with a 1344x756 (1K, 16:9) input:

| Asked for | Got | Factor | Cost | Time |
|---|---|---|---|---|
| `2K` | 2688x1512 | 2x | $0.050 | 14 s |
| `4K` | 5376x3024 | 4x | $0.113 | 17 s |
| `2K`, from `--previous` | 2688x1512 | 2x | $0.051 | 6 s |
| `8K`, sent directly | rejected with "Request contains an invalid argument." | | nothing | 1 s |
| `8K`, from the 2688x1512 result | 10752x6048 (65 megapixels) | 4x on the 2K, 8x overall | $0.340 | 42 s |
| `8K` in one command (`nb.py` runs both passes) | 10752x6048 | 8x overall | $0.39 for both passes | 55 s |

- The results were JPEG, because no type was requested. Pass `--mime png` when the upscale will be edited further.
- **An 8K file is big.** The 8K JPEG was 33 MB. Going by the 2K PNG (7.5 MB for 4 megapixels), an 8K PNG would be over 100 MB; that figure is an estimate, not a measurement. Keep JPEG at 8K unless you need lossless, and expect image viewers and upload limits to struggle.
- Viewed at 100%, the 4K and 8K results had crisp paper texture and clean cut edges where a plain resize of the original was blurred. The overall composition was unchanged.
- **At 8x, small shapes are redrawn.** In the 8K crop the main features (eyes, outline) were where they were, but minor shapes, such as individual tufts and a small patch of colour, came out differently from the original. Check faces, logos and text at 100% before delivering.
- The upscaled sizes are exact multiples of the input, not the sizes in the generation table (a generated 16:9 is 5440x3060 at 4K and 10880x6120 at 8K).
- The `usage` block showed 1 input token and no thinking tokens for these calls, not the 1,120 the docs describe. Treat the bill as the authority.

Always check the real size afterwards: `imgtools.py info final.png`. "4K" is a tier, not a promise of 3840 pixels.

## Which size to ask for

Work back from where the image will be used.

| Destination | Pixels needed | Ask for |
|---|---|---|
| Web hero, slide, 1080p or 1440p screen | up to 2560 wide | 2K |
| 4K or 5K monitor wallpaper, large web banner | 3840 to 5120 wide | 4K |
| A4 or Letter print at 300 dpi | about 2480x3508 | 4K |
| A3 or tabloid print at 300 dpi | about 3508x4961 | 4K |
| A2 poster at 300 dpi, or A0 at 150 dpi | about 4961x7016 or more | 8K |
| Video wall, heavy cropping later | very large | 8K |

Print sizes are standard paper dimensions at the stated resolution, not figures from Google's docs.

An upscaler adds plausible detail; it does not recover what was never there. Faces, small text and logos can change subtly. Compare the upscale with the original at 100% on those areas before delivering, and if text matters, set it as live text after upscaling instead of trusting enlarged letters.
