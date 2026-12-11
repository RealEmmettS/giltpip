# Depth maps, 3D surface normals and dense segmentation

Nano Banana 3 only, API version `v1beta`. Google calls this "promptable dense visual perception". Sources: `image-generation.md` section "Promptable dense visual perception", and Google DeepMind's guide https://aistudio.google.com/learn/visual-perception-with-nano-banana-3

## Contents

1. [The idea](#the-idea)
2. [Settings that always apply](#settings-that-always-apply)
3. [Instance and dense segmentation](#instance-and-dense-segmentation)
4. [Metric depth](#metric-depth)
5. [3D surface normals](#3d-surface-normals)
6. [Steering what the model measures](#steering-what-the-model-measures)
7. [Several maps from one image](#several-maps-from-one-image)
8. [How far to trust the numbers](#how-far-to-trust-the-numbers)
9. [When to use a specialist model instead](#when-to-use-a-specialist-model-instead)

## The idea

The model does not return numbers. It returns a **picture**, lined up pixel for pixel with your input, in which colour stands for the measurement: a colour per object, a colour per distance, or a colour per surface direction. You then decode the colours.

That only works if the prompt fixes the colour code exactly. Google calls this the "RGB contract". Three steps:

1. State the contract in the prompt: what to predict and how to encode it in colour.
2. Request a lossless PNG.
3. Decode the PNG with code that matches the contract.

`nb.py perceive` carries the documented contracts for depth and normals so you do not retype them. Do not reword them: the decoders depend on the exact encoding.

## Settings that always apply

| Setting | Value | Why |
|---|---|---|
| Output type | PNG (`perceive` forces it) | JPEG compression smears colours, and smeared colours decode to wrong values |
| Size | `2K` (default) | Google's benchmarks used 2K |
| Thinking | `high` (default) | Crowded scenes and geometry need it |
| Timeout | 300 s | High thinking at 2K is slow |

The map can come back at a different pixel size from your input. Resize it to the input's size before you use it alongside the original.

**Observed on 2026-12-08**, one run each, on a 1152x864 photo of a room and a 1344x756 illustration:

| Map | Asked | Got | Thinking tokens | Cost | Time |
|---|---|---|---|---|---|
| Depth | 2K | 2336x1752, twice the input | 5,976 | $0.097 | 43 s |
| Normals | 1K | 1152x864, same as input | 12,612 | $0.135 | 66 s |
| Instances ("leaf") | 1K | 1344x756, same as input | 5,334 | $0.075 | 32 s |

On inspection all three followed their colour codes. Depth: the near floor and table in reds and oranges, the walls in greens, the view through the window in violet and white. Normals: the floor light green (facing up), the ceiling purple (facing down), the two walls in the blue and pink of surfaces angled towards the camera. Instances: each leaf a flat, distinct colour on black. These were judged by eye and by decoding, not against ground truth.

Most of the cost is thinking, not the image.

## Instance and dense segmentation

Each object gets its own flat colour; everything else is black.

```
python scripts/nb.py perceive instances -i corn.png --target "corn kernel" --out corn_masks.png

python scripts/imgtools.py masks corn_masks.png corn_masks/
# -> one black-and-white mask per object, plus index.json with colour, area and box
```

The built-in prompt is the documented one: segment each *target* in a distinct solid colour, other pixels solid black, no gradients, no borders. It handles hundreds of small, tightly packed objects in one call.

For anything else, write the contract yourself with `nb.py edit ... --mime png --thinking high`. The model follows rules far beyond fixed categories. Patterns from Google's guide:

| You want | Say |
|---|---|
| One class of thing | "Generate a segmentation mask for each instance of [thing]. Each mask will have a distinct solid color, and all other pixels will be solid black. No gradients, no borders, just solid colors." |
| Named parts in named colours | "Segment the [part A] in solid blue, the [part B] in solid red, and the [part C] in solid green. The rest of the pixels will be yellow. No gradients, just solid colors." |
| An ordering in the colours | "Each mask will have a distinct solid greyscale shade on a solid red background. The [faster/larger/older] the [thing], the brighter its mask." |
| Letters or characters | "Generate a segmentation mask for each instance of the letter 'e' (both lowercase and uppercase)..." |
| Objects chosen by coordinates, no labels | see below |

**Selecting by box or point.** Coordinates are normalised from 0 to 1000. A box is `[ymin, xmin, ymax, xmax]`; a point is `[y, x]`. Note the order: y comes first.

```
Generate a flat-color segmentation map aligned 1:1 with this image corresponding to the
following geometric prompt annotations (normalized [0, 1000] coordinates where box_2d is
[ymin, xmin, ymax, xmax] and point is [y, x]). Segment only the exact object specified by
each box_2d or point using its exact mask_hex_color, and render everything else in pure
black (#000000). No outlines, no shading, no gradients, no original textures, just crisp
solid flat color masks:
[
  {"box_2d": [40, 236, 438, 458], "mask_hex_color": "#E63946"},
  {"point": [680, 390], "mask_hex_color": "#FFB703"},
  {"label": "segmentation background", "mask_hex_color": "#000000"}
]
```

To convert pixels to this scale: `x_norm = round(x / width * 1000)`, `y_norm = round(y / height * 1000)`.

Giving the colours yourself, as above, makes decoding trivial: you already know which colour is which object.

**Decoding notes.** `imgtools.py masks` groups similar colours (`--tolerance`, default 16) and ignores specks below 0.02% of the image, which are mostly blended pixels along edges. On the live leaf map it wrote 87 masks and ignored 1,333 specks. That count was not checked leaf by leaf: for a number the user will rely on, view the masks and spot-check. If two objects share a mask, their colours were too close: lower `--tolerance`, or ask again with explicit, well-separated hex colours.

**Segmentation or cutout?** If the user wants the object as a usable image, do not make a mask at all: ask for a transparent cutout ([transparency-and-layers.md](transparency-and-layers.md)). Make masks when the user wants regions, counts, measurements or labels.

## Metric depth

Distance from the camera in metres, drawn as a rainbow ramp from black (0 m) through red, yellow, green, cyan, blue and magenta to white (infinitely far).

```
python scripts/nb.py perceive depth -i room.png --out room_depth.png
```

The contract fixes 16 anchor colours at set distances: black 0 m, dark red 0.38 m, red 0.80 m, orange 1.28 m, yellow 1.83 m, yellow-green 2.47 m, green 3.23 m, aquamarine 4.14 m, cyan 5.28 m, sky blue 6.73 m, blue 8.71 m, violet 11.6 m, magenta 16.5 m, pink 27.4 m, pale pink 50 m, white at infinity.

**Decoding to metres.** The docs name the anchor colours but do not list their exact RGB values. Use Google's decoder rather than inventing one: the Cookbook notebook has prompt templates and RGB decoders for masks, depth and normals.

https://colab.research.google.com/github/google-gemini/cookbook/blob/main/quickstarts/Promptable_visual_perception_NB3_Preview.ipynb

`imgtools.py` has no depth decoder for that reason. For many uses you do not need metres at all: the ramp is ordered, so nearer and farther are already readable, and for parallax or depth-of-field effects a relative depth is enough.

Two depth variants are built in, because glass is ambiguous:

| Command | Glass is treated as |
|---|---|
| `perceive depth` | invisible: you get the depth of the scene behind it |
| `perceive depth-surface` | solid: you get the depth of the pane itself |

## 3D surface normals

Which way each surface faces, in camera space: x to the right, y up, z towards the viewer. The contract encodes the unit vector as colour:

```
R = (1 - nx) / 2 * 255      G = (1 + ny) / 2 * 255      B = (1 + nz) / 2 * 255
```

So a surface facing the camera is light blue (128, 128, 255), one facing left is pinkish red (255, 128, 128), one facing up is light green (128, 255, 128).

```
python scripts/nb.py perceive normals -i statue.png --out statue_normals.png
python scripts/imgtools.py normals statue_normals.png statue_normals.npy
```

`imgtools.py normals` writes a NumPy array of shape (height, width, 3) holding unit vectors, using the same decoding as Google's quickstart: scale to the range -1 to 1, normalise, then flip x. It was tested against the contract's anchor colours, and it decoded the live room map without error (69% of pixels facing the viewer, which fits a room seen from inside).

Uses: relighting a photo, normal maps for 2.5D or game assets, checking the shape of a surface, material work.

## Steering what the model measures

This is what a fixed vision model cannot do. Append one sentence to say which reading you want. Pass it as the extra argument:

```
python scripts/nb.py perceive normals \
  "Ignore the paper cracks and creases, and predict the 3D surface normals of the person depicted in the photograph." \
  -i old_photo.png --out normals.png
```

| Ambiguity | One reading | The other |
|---|---|---|
| Glass | "...ignore them and predict the depth of the scene behind them." | "...treat the glass as opaque and predict the depth of the glass surface itself, ignoring what is behind it." |
| Mirrors | "...predict the surface normals of the flat mirror glass surface itself, treating it as a flat opaque plane and ignoring everything reflected inside it." | "...do not predict the surface normal of the mirror glass; instead, predict the 3D surface normals of the scene and objects reflected inside the mirror." |
| A printed photo or painting | "Consider the framed painting on the wall as a flat coplanar surface flush with the wall, ignoring the scene painted on it." | "Do not consider the framed painting as a flat surface; instead, estimate the 3D metric depth of the scene depicted inside the painting." |
| Something in the way | (default: measure what is visible) | "Predict the surface normals as if the [object] in the foreground had completely disappeared (treat it as transparent), reconstructing the clean normals of [what is behind it]." |

## Several maps from one image

- For **relighting**, request a depth map and a normal map of the same image (two calls). Together they give the geometry a real-time shader needs for point lights, falloff and shadows.
- For **2.5D characters and game assets**, Google's guide shows one call producing a sheet with a transparent cutout, normals and depth side by side, and further masks such as metalness, roughness or "which parts move when it breathes". Write that as a custom prompt with `nb.py edit`, describing each panel and its contract. This is advanced and was not tested for this skill: check each panel before relying on it.
- For **character turnarounds**, ask for part-ID masks that use the same colour for the same part in every view.

## How far to trust the numbers

Be straight with the user about this.

- **Relative depth is strong; absolute metres are rough.** In Google's own zero-shot benchmarks, depth after per-image scale-and-shift alignment was within 1.25x of ground truth for about 95 to 99% of pixels, but unaligned metric depth only for about 36 to 66%, well behind specialist depth models. Say "about 3 m" at most, and never use these values where a wrong distance matters.
- **Colours can drift.** A generative model sometimes strays from the colour code or keeps a trace of the original texture. If a map looks tinted or textured, run it again, or run it twice and compare.
- **Edges produce stray values.** Anti-aliased pixels along outlines decode to depths between foreground and background ("flying pixels" in a 3D view). Filter at depth discontinuities before building a point cloud.
- **It is slow and costs per image.** Fine for offline work, annotation and asset pipelines. Wrong for real-time use or thousands of frames.
- **No camera calibration is used.** There are no intrinsics behind these maps.

## When to use a specialist model instead

Use a dedicated depth, normal or segmentation model when you need calibrated metric accuracy, real-time speed, video, or very large batches. Use Nano Banana 3 when the question is unusual or ambiguous, when you want to steer the interpretation in words, when you are already in an image pipeline with this API, or when the volume is small.
