# Transparency, cutouts and layers

Nano Banana 3 only, API version `v1beta`. Source: `image-generation.md`, sections "Native alpha transparency", "Object segmentation" and "Layer decomposition".

Older models could only fake transparency by painting a checkerboard or a white backdrop. Nano Banana 3 returns a real alpha channel: an RGBA PNG whose empty pixels are empty.

**Observed on 2026-12-08**, one run each:

- A generated icon came back as an RGBA PNG with alpha from 0 to 255 and clean edges on both a checkerboard and a near-black backdrop.
- Editing that icon's material kept its outline to within one pixel.
- A cutout of one subject from a 1344x756 scene came back at 1344x756 with the subject in its original place, as asked.
- A three-layer split returned exactly three PNGs of the input's size: an opaque repainted background, then two transparent layers. Restacked, they looked like the original but were not identical to it (see [Split an image into layers](#split-an-image-into-layers)).

Example prompts below follow Google's documented wording where one exists.

## Contents

1. [Make a transparent asset](#make-a-transparent-asset)
2. [Prompt rules for clean edges](#prompt-rules-for-clean-edges)
3. [Edit an image that is already transparent](#edit-an-image-that-is-already-transparent)
4. [Remove a background or cut out one object](#remove-a-background-or-cut-out-one-object)
5. [Cut out several objects in one call](#cut-out-several-objects-in-one-call)
6. [Pick one object among lookalikes](#pick-one-object-among-lookalikes)
7. [Split an image into layers](#split-an-image-into-layers)
8. [Edit one layer and restack](#edit-one-layer-and-restack)
9. [Check every transparent file](#check-every-transparent-file)
10. [Finishing: trim, square, outline, resize](#finishing)

## Make a transparent asset

```
python scripts/nb.py generate \
  "A brass steampunk compass game icon with crisp silhouette edges, zero white outline, zero outer glow, and zero drop shadow." \
  --background transparent --aspect 1:1 --size 2K --out compass.png
```

`--background transparent` forces an RGBA PNG. You do not need `--mime png`, and `--mime jpeg` is an error.

The three settings:

| `--background` | Use it when |
|---|---|
| `transparent` | You want a cutout: icon, sticker, logo, sprite, product on nothing. |
| `opaque` | You are placing a transparent input onto a new scene and want a solid result. |
| `auto` (default) | You are happy for the model to decide from the prompt and the input. Avoid it when the result matters: decide yourself. |

## Prompt rules for clean edges

The setting forces transparency, but the wording still affects the edge.

- **Describe the subject only.** Leave the background out of the prompt, or write "isolated on a transparent background".
- **Never write "checkerboard".** The model can paint grey and white squares into the picture.
- **Never write "white background", "black background" or "solid background".** Mixed signals leave a pale or dark fringe along the outline, even on light subjects.
- **Rule out halo effects you do not want:** "crisp silhouette edges, no white outline, no outer glow, no drop shadow". Shadows and glows are legitimate only when you ask for them.
- **Glass, smoke, soft shadows:** name the material and its alpha behaviour: "a crystal goblet, semi-transparent in the alpha channel". Alpha stores how much of a pixel is covered, not how light bends through it, so a glass cutout looks right only on a background lit like the one it was imagined on.
- **Hair, fur, foliage:** ask for "fine edge detail preserved". Use `--size 2K` or larger; thin strands need pixels.

## Edit an image that is already transparent

Send an RGBA PNG and the alpha channel survives changes of material, colour, lighting and style.

```
python scripts/nb.py edit \
  "Turn the brass into weathered verdigris copper. Keep the original silhouette and transparency intact." \
  -i compass.png --background transparent --size 2K --out compass_verdigris.png
```

- Keep it transparent: `--background transparent`.
- Put it in a scene: `--background opaque` and describe the scene.
- For follow-up changes, use `--previous <id>` and repeat `--background transparent` each turn.

## Remove a background or cut out one object

There is no separate "remove background" switch. Ask for the subject to be segmented and extracted, with a transparent background.

```
python scripts/nb.py edit \
  "Segment and extract only the red espresso machine onto a transparent background. Keep the object at its original canvas position, scale, lighting, and edge detail. Remove all other objects, shadows on the counter, and background." \
  -i kitchen.jpg --background transparent --size 2K --out espresso.png
```

Choose the placement deliberately:

- **In place** ("keep the object at its original canvas position and scale"): the cutout lines up with the source photo. Use this when you will composite it back, build a mask from it, or stack it with other layers.
- **Centred** ("Center the isolated object on the canvas with even transparent margins and preserve all fine details."): a standalone asset for a catalogue, a sticker or an icon.

Say what to do with the shadow. "Remove shadows on the counter" gives a clean object; "keep its soft contact shadow" gives one that sits naturally on a new surface.

For a portrait: "Segment and extract the person, including all hair strands, onto a transparent background. Keep their original position and scale."

## Cut out several objects in one call

```
python scripts/nb.py edit \
  "Extract 3 separate full-canvas transparent cutouts from this image, returning one image per object in order: (1) the mustard velvet armchair, (2) the ceramic floor lamp on the right, and (3) the potted monstera plant. Keep each object at its original position and scale on a transparent background." \
  -i living_room.jpg --background transparent --size 2K --thinking high --out object.png
# -> object-0.png, object-1.png, object-2.png
```

- Number the objects in the prompt. The images come back in that order.
- `--background transparent` applies to every image in the response.
- Use `--thinking high` for more than two objects.
- Count the files. The model does not always return the number you asked for; ask again for any that are missing.

## Pick one object among lookalikes

Text cannot reliably separate "the third bottle" from its neighbours. Mark it.

```
python scripts/imgtools.py mark shelf.png shelf_marked.png --box 410,120,560,640

python scripts/nb.py edit \
  "Image 1 is the clean original photo. Image 2 has a red box around one specific bottle. Extract ONLY the bottle indicated by the red box from Image 1 onto a transparent background, keeping its original canvas position, scale, and glass highlights. Do not include the red box or any neighboring objects." \
  -i shelf.png -i shelf_marked.png --background transparent --size 2K --out bottle.png
```

The clean original goes first so that no red reaches the cutout's edge. A circle (`--ellipse`) or an arrow works as well as a box.

## Split an image into layers

One request returns 3 to 6 full-canvas PNGs:

- **Layer 0**, the first image: the background, with the foreground things removed and the gaps painted in.
- **Layers 1 to N:** each named element alone on a transparent canvas, at its original position and size.

```
python scripts/nb.py edit \
  "Decompose this image into 4 separate full-canvas registered layers, keeping every element at its EXACT original pixel coordinates and scale (do not re-center, enlarge, or crop any layer): (1) the clean, fully inpainted background with all foreground subjects and text removed, (2) the vermilion torii gate isolated at its exact original position and size on a transparent background, (3) the calico cat and stone lantern isolated at their exact original position and size on a transparent background, and (4) the 'KYOTO' title lettering isolated at its exact original position and size on a transparent background." \
  -i poster.png --mime png --aspect 3:4 --size 2K --thinking high --out layer.png
# -> layer-0.png ... layer-3.png
```

Settings that matter, and why:

| Setting | Why |
|---|---|
| **No `--background`** | `transparent` would apply to every returned image, including the base layer, and punch holes in your background. Leave it unset (auto). |
| `--mime png` | Otherwise Layer 0 comes back as JPEG. |
| `--aspect` equal to the input's | Stops the layers drifting out of register. Get the ratio from `imgtools.py info`. |
| `--thinking high` | For dense layouts and overlapping elements. `medium` is enough for a simple three-layer studio shot. |
| 300 seconds or more | Complex splits can take several minutes. |

Prompt rules:

- **Name every layer.** "Split into layers" gives muddy boundaries. List background, each subject or group, and the text.
- **Say "do not re-center, enlarge, or crop any layer."** Without it the model tidies each piece into the middle.
- **Layers are pictures, not editable text.** If the user wants type they can change, ask the model to leave the text out of the layers and set it yourself in HTML or SVG between layers, or use layered SVG ([svg-and-upscale.md](svg-and-upscale.md)).
- **Layer 0 is repainted across the whole frame**, so areas that were never covered can shift slightly. In the live test the restacked layers differed from the original by a mean of 7 levels out of 255, mostly small plants and ground detail redrawn in the background. A layer split is a re-rendering, not a lossless separation: tell the user, and view the restack beside the original.
- If untouched areas must match the original exactly, keep the original and use Layer 0 only where the foreground was. Make a mask of the foreground with `imgtools.py mask-from-alpha layer-1.png m.png --dilate 12`, then `imgtools.py restore original.png layer-0.png m.png background.png`. With several foreground layers, stack them first (`imgtools.py composite fg.png layer-1.png layer-2.png`) and make the mask from that.

## Edit one layer and restack

```
python scripts/nb.py edit \
  "Replace the studio tabletop and backdrop with a warm sunlit travertine marble counter and soft morning window light. Keep the camera angle and tabletop horizon line identical." \
  -i layer-0.png --background opaque --mime png --aspect 1:1 --size 2K --out layer-0-marble.png

python scripts/imgtools.py composite scene.png layer-0-marble.png layer-1.png layer-2.png
```

`composite` stacks bottom to top and reports any layer it had to resize. A resized layer means the sizes drifted: check that `--aspect` and `--size` were the same on every call.

Things layers make easy: swapping a backdrop without re-rendering the product; parallax animation; moving or resizing one element; giving a designer separate pieces.

## Check every transparent file

A file can be RGBA and still be completely opaque. A cutout can look clean on a white viewer and have a white fringe on anything dark. Check both.

```
python scripts/imgtools.py info compass.png
```

Read these fields:

- `really_transparent`: must be `true`. If `alpha_min` is 255 the image is opaque despite its RGBA mode.
- `content_box`: the bounds of the visible content, ignoring stray pixels. Empty regions can contain faint alpha values of 1 to 5, so the tools treat anything below 16 as empty. Use the same threshold if you write your own slicing code.
- `coverage_percent`: a cutout that covers 100% is not a cutout.

Then look at the edges on two backdrops:

```
python scripts/imgtools.py preview compass.png on_dark.png --bg "#101010"
python scripts/imgtools.py preview compass.png on_light.png --bg "#FFFFFF"
```

View both. A light fringe on the dark one or a dark fringe on the light one means the prompt mentioned a background colour, or the subject was cut from a busy scene. Regenerate with a cleaner prompt rather than trying to repair the edge.

## Finishing

```
# Crop to the content and centre it on a square with an 8% margin, at a set size
python scripts/imgtools.py trim compass.png icon.png --square --margin 8 --resize 512x512

# Add a white die-cut border for a sticker
python scripts/imgtools.py outline sticker.png sticker_cut.png --width 14

# Place a cutout on a canvas of exact size without cropping it
python scripts/imgtools.py fit logo.png logo_1200.png --size 1200x630 --mode contain
```

Sizes and design rules for stickers, icons and logos: [design-playbook.md](design-playbook.md).
