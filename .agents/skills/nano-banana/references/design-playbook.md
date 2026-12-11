# Design playbook

How to make each kind of asset well, with the sizes to aim for and the checks to run.

Pixel sizes for Nano Banana 3 come from Google's size table (see [api.md](api.md)). Screen, platform, store and print specifications here are **general design knowledge, not from Google's docs, and were not re-checked against each platform when this was written.** Platforms change their rules. Confirm the current specification with the platform before the user ships something that depends on it.

## Contents

1. [Rules for every asset](#rules-for-every-asset)
2. [Computer and phone wallpapers](#computer-and-phone-wallpapers)
3. [Stickers](#stickers)
4. [Logos](#logos)
5. [Icons and icon sets](#icons-and-icon-sets)
6. [Backgrounds](#backgrounds)
7. [Product images](#product-images)
8. [Social and marketing sizes](#social-and-marketing-sizes)
9. [Delivery checklist](#delivery-checklist)

## Rules for every asset

- **Ask where it will be used** before you choose a shape or size. The destination decides almost everything.
- **One idea per image.** A clear subject and a clear hierarchy. If everything is emphasised, nothing is.
- **Limit the palette.** Two or three main colours plus neutrals. Give hex codes.
- **Leave space.** Margins and empty areas are part of the design, and they are where text, icons and interface elements will go.
- **Generate larger than you need, then reduce.** Downscaling sharpens; enlarging softens.
- **Draft at 1K, finish big.** Agree the composition cheaply, then upscale the approved image.
- **Text that must be exact is set as real text**, not drawn by the model. See [text-and-fonts.md](text-and-fonts.md).
- **Use PNG for graphics, flat colour, text and transparency; JPEG for photographs** where file size matters.
- **Look at the result at the size it will be seen.** A wallpaper at full screen; an icon at 24 pixels.

## Computer and phone wallpapers

### Find the real screen size first

Do not guess. Ask, or read it:

- Windows (PowerShell): `Get-CimInstance Win32_VideoController | Select-Object CurrentHorizontalResolution, CurrentVerticalResolution`
- macOS: `system_profiler SPDisplaysDataType | grep Resolution`
- Linux (X11): `xrandr | grep '\*'`

On a scaled or high-density display, use the panel's native pixel count, not the scaled "looks like" size.

### What to generate for common screens

There is no 16:10, 32:9 or tall-phone ratio in the API. Generate the nearest ratio that covers the screen in both directions, then crop to the exact pixels.

| Screen | Pixels | Generate | Gives you |
|---|---|---|---|
| Full HD | 1920x1080 | 16:9 at 2K | 2720x1530 |
| QHD / 1440p | 2560x1440 | 16:9 at 2K | 2720x1530 |
| 4K UHD | 3840x2160 | 16:9 at **4K** | 5440x3060 |
| 5K | 5120x2880 | 16:9 at 4K | 5440x3060 |
| 8K | 7680x4320 | 16:9 at 8K | 10880x6120 |
| 16:10 laptop | 1920x1200 | 3:2 at 2K | 2496x1664 |
| 16:10 laptop, high density | 2560x1600, 2560x1664, 3024x1964, 3840x2400 | 3:2 at 4K | 4992x3328 |
| Ultrawide | 3440x1440, 5120x2160 | 21:9 at 4K | 6122x2624 |
| Super ultrawide (32:9) | 5120x1440 | 4:1 at 4K | 8192x2048 |
| Phone, about 1080 to 1180 wide | 1080x2400, 1170x2532 | 9:16 at 2K | 1530x2720 |
| Phone, larger | 1290x2796, 1440x3200 | 9:16 at 4K | 3060x5440 |
| Tablet, portrait | 2048x2732 | 3:4 at 4K | 3504x4672 |

Note the 4K row: 16:9 at 2K is only 2720 pixels wide and does not cover a 3840-pixel screen. Also note that 16:9 at 2K is 1530 pixels tall, which is too short for a 2560x1600 screen.

Then crop to the exact size:

```
python scripts/imgtools.py fit art.png wallpaper.png --size 3840x2160
python scripts/imgtools.py fit art.png wallpaper.png --size 2560x1600 --anchor center
```

`fit` warns if the source is smaller than the target. Heed it: an enlarged wallpaper looks soft across a whole screen.

### The cheap route to a large wallpaper

1. Draft at 1K in the right ratio until the user approves one (about $0.03 each).
2. Upscale that exact image: `nb.py upscale -i draft.png --size 4K --mime png`. From a 1K image this is a 4x enlargement: in a live test 1344x756 became 5376x3024 in 17 seconds for $0.11, which covers both a 4K and a 5K screen. `--size 2K` gave 2688x1512, enough for 1440p. `--size 8K` gave 10752x6048 (two passes, about a minute, $0.39), which covers an 8K screen.
3. `imgtools.py info` to confirm the size, then `fit` to the screen.

### Composing for a desktop

A wallpaper sits behind icons, windows, a taskbar or dock, and widgets. Design for that.

- **Keep the point of interest off the icon areas.** Windows puts desktop icons down the left edge and the taskbar along the bottom. macOS puts the menu bar at the top, the dock at the bottom, and desktop files down the right edge. Put the subject centre or centre-right on Windows, centre or centre-left on macOS.
- **Calm where icons live.** Low contrast and little fine detail in those zones, so labels stay readable.
- **Mid-tones and darker.** A mostly white wallpaper glares and hides white icon text. Dark and muted images are easier to live with for hours.
- **Avoid high-frequency detail across the whole frame.** Busy texture everywhere is tiring and makes windows hard to pick out.
- **No text, logos or watermarks** unless asked. They end up under an icon.
- **Gradients need grain.** Smooth gradients band into visible stripes, worse after JPEG compression. Ask for "subtle film grain" and save as PNG.
- **Multi-monitor:** for one image across two screens, generate at 4:1 or 21:9 and keep important content away from the join in the middle. Otherwise make one image per screen in a shared palette.
- **Light and dark versions:** offer a pair when the user switches themes. Generate one, then edit it: "the same scene at night, same composition".

Prompt pattern:

```
A [style] wallpaper of [subject], composed for a desktop: the subject sits [right of
centre], with calm, low-detail [sky / water / gradient] across the left third and
along the bottom edge. Muted palette of [hex codes], mid to dark tones, soft
[direction] light, subtle film grain. No text.
```

### Composing for a phone

- **Lock screen:** the clock sits in the top third and notifications stack from the middle or the bottom. Keep the subject in the lower-middle and the top third simple.
- **Home screen:** app icons cover nearly everything. Use a soft, low-contrast image, or a blurred or darkened version of the lock-screen image.
- **Stay clear of the corners and the very top**, where the camera cutout and rounded corners are.
- Some phones shift the wallpaper slightly as you move between pages. Leave a little spare margin at the sides.

## Stickers

### What makes a good sticker

- **Reads at thumb size.** Design for about 128 pixels. One subject, one expression or idea.
- **Bold, clean outline** and simple shading. Fine detail disappears.
- **Limited, saturated palette.**
- **A clear silhouette.** If the outline alone does not say what it is, simplify.
- **Exaggerated expression and pose** for character stickers.
- **Short text, if any:** one to three words, thick lettering, inside the silhouette.
- **A die-cut border:** an even white (or coloured) edge all round. It separates the sticker from any chat background and is the look people expect.

### Make one

```
python scripts/nb.py generate \
  "A kawaii-style sticker of a happy red panda wearing a tiny bamboo hat, munching a green bamboo leaf. Bold, clean outlines, simple cel-shading, a vibrant palette. Crisp silhouette edges, no outer glow, no drop shadow." \
  --background transparent --aspect 1:1 --size 1K --out panda.png

python scripts/imgtools.py info panda.png
python scripts/imgtools.py trim panda.png panda_tight.png --square --margin 4
python scripts/imgtools.py outline panda_tight.png panda_sticker.png --width 16
python scripts/imgtools.py preview panda_sticker.png check_dark.png --bg "#202020"
```

Add the border with `outline` rather than asking the model for a "white border": the tool's border is even all round and sits on real transparency, where a prompted border invites a white fringe or an uneven edge. Scale `--width` to about 3 to 5 percent of the sticker's width.

### A matching set

Stickers come in packs, and a pack must look like one hand drew it.

- Generate the first sticker, get it approved, then pass it as a reference for every other: "Image 1 shows the character and the art style. Draw the same character, in exactly the same style, [new pose and expression]."
- Keep the style sentence identical across the set.
- List the set before you start: greetings, yes, no, thanks, laughing, sad, celebrating, tired, love, question.
- Finish every sticker with the same `trim` margin and `outline` width.

### Platform sizes

General knowledge; confirm before publishing.

| Platform | Size | Format | File limit |
|---|---|---|---|
| WhatsApp | 512x512, with a small transparent margin | WebP | about 100 KB static |
| Telegram | 512 on the longer side | PNG or WebP | about 512 KB |
| Discord | 320x320 | PNG or APNG | about 512 KB |
| Slack emoji | 128x128 | PNG, JPEG or GIF | about 128 KB |
| iMessage | 300, 408 or 618 square | PNG | about 500 KB |
| Printed die-cut | 300 pixels per inch of finished size, plus about 3 mm bleed | PNG or PDF | per printer |

Resize with `imgtools.py trim sticker.png sticker_512.png --square --margin 4 --resize 512x512`. Converting to WebP and squeezing under a size limit needs another tool (Pillow or `cwebp`).

## Logos

### Honest scope

A model can produce strong logo *concepts* quickly. A finished identity also needs a true vector file, tested sizes, colour and one-colour versions, and a check that it does not resemble an existing mark. Say this to the user at the start, so "make me a logo" ends in something usable and not just a nice picture.

### Principles

- **Simple.** A mark someone could draw from memory.
- **Works in one colour.** If it needs a gradient to work, it does not work.
- **Works small.** Legible at 16 to 32 pixels, as a browser tab icon.
- **Few colours.** One to three, by hex code.
- **Distinct silhouette.**
- **Appropriate** to what the business is. State that in the prompt.
- **Flat and front-on.** No mockup on a wall, no 3D bevel, no shadow, no paper texture. Those hide whether the mark itself is any good.

### Process

1. **Brief.** Name, what the business does, its character in three words, where the logo will appear, colours if any, things to avoid.
2. **Explore widely at 1K.** Several distinct directions, not variations of one: a pictorial mark, an abstract mark, a lettermark, a wordmark, a combination.
   ```
   python scripts/nb.py generate \
     "A minimal geometric logo mark for 'Northwind', a bicycle courier company: fast, friendly, urban. The idea: a wheel that is also a compass needle pointing north. Flat solid shapes, two colours (#0B3D2E and #F2C94C), no gradients, no shading, no texture, no mockup. Centred with clear space. Must stay legible at 32 pixels." \
     --background transparent --aspect 1:1 --size 1K --out logo_a.png
   ```
3. **Choose one, refine in turns.** One change at a time with `--previous`.
4. **Test it.** View it at 32 pixels; on white, on black and on the brand colour (`imgtools.py preview logo.png on_black.png --bg "#000000"`); in one colour ("the same mark in solid black, no other change").
5. **Set the name as real type.** Do not rely on drawn letters for the wordmark. Pick a real font and set the text in the SVG.
6. **Make the vector.** Try `nb.py svg`, then `imgtools.py svg-info`. Both layered SVGs made in live tests contained embedded bitmaps, so expect `scales_cleanly` to be false and be ready to trace the flat raster instead. Simple geometric marks fared best: that test's shapes came back as real vector paths, with the requested hex colours exact. See [svg-and-upscale.md](svg-and-upscale.md).
7. **Deliver a small kit:** the mark alone, mark with name, one-colour version, reversed (light on dark) version; SVG plus PNG at a few sizes with transparent backgrounds.

### Cautions to give the user

- Do not ask for a logo "like" a named company's. Distinctive marks are protected, and a look-alike is a liability, not a shortcut.
- A generated mark may by chance resemble an existing one. Anyone adopting a logo for a business should search for similar marks first.
- Whether an AI-generated image can be protected by copyright or registered as a trade mark varies by country and is unsettled. That is a question for a lawyer, not for you to answer.

## Icons and icon sets

### One icon

```
python scripts/nb.py generate \
  "A flat icon of a paper plane, two-tone (#1F6FEB and #A5C8FF), rounded corners, simple bold silhouette that reads at 24 pixels, centred with even padding. Crisp silhouette edges, no outer glow, no drop shadow." \
  --background transparent --aspect 1:1 --size 1K --out plane.png

python scripts/imgtools.py trim plane.png plane_512.png --square --margin 10 --resize 512x512
```

### A consistent set

A set fails when icons differ in line weight, corner radius, perspective, lighting or level of detail. Fix all of those in words and keep the words identical for every icon.

```
Style for every icon: flat, front-on, 2 colours (#1F6FEB, #A5C8FF), consistent
4-pixel rounded stroke at 96 pixels, rounded corners, no shadows, no gradients,
same visual weight, centred with even padding.
```

Two ways to hold the set together:

- **One by one with a reference.** Approve the first icon, then pass it with each request: "Image 1 sets the style. Draw a [new object] icon in exactly the same style."
- **One sheet, then slice.** "A 4 by 3 grid of 12 icons, evenly spaced with wide gaps, on a transparent background: [list]." Then cut it up using each icon's content box. Count the result: the model does not always draw the number asked for. Treat alpha below 16 as empty when finding the boxes.

### Sizes

General knowledge; confirm against the platform's current guidelines.

| Use | Master | Notes |
|---|---|---|
| Interface icon | 24 px grid, exported at 1x, 2x, 3x | Simple enough to read at 16 px. Prefer SVG. |
| Browser tab icon | 16, 32, 48 px | Often needs a simplified version of the logo. |
| Home-screen icon for a website | 180 px (Apple), 192 and 512 px (web manifest) | For "maskable" icons keep the content in the central 80%. |
| iOS app icon | 1024x1024, square, **no transparency** | The system rounds the corners. Fill the square. |
| Android adaptive icon | 108x108 dp foreground and background layers | Keep the content in the central 66 dp circle. |
| Game or inventory icon | 256 or 512 square, transparent | Strong silhouette, readable at 64 px. |

For an app icon, generate with `--background opaque`, a full-bleed coloured field and a centred symbol with generous padding, because the platform will crop the corners.

## Backgrounds

### Web and presentation backgrounds

The background's job is to make the content on top easy to read.

- **Decide where the content goes first**, and ask for emptiness there: "calm, empty area across the left two-thirds for a headline".
- **Low contrast and low detail** behind text.
- **Check the text will be readable:** body text needs a contrast ratio of at least 4.5:1 against the background. If the image is busy, put a solid or gradient panel between image and text rather than fighting it.
- **Shapes:** 16:9 for slides and most hero areas, 21:9 for shallow banners, 9:16 for mobile.
- **File size matters on the web.** Finish at the pixel size the page needs, as JPEG or WebP for photographs.

```
python scripts/nb.py generate \
  "A website hero background for a climbing gym: a climber on an indoor wall at the far right of the frame, seen from below. The left two-thirds are a calm, softly lit plain wall in deep teal #0E3A40 with very little detail, leaving clear space for a headline. Soft directional light from the upper right. No text." \
  --aspect 16:9 --size 2K --out hero.jpg
```

### Video-call backgrounds

1920x1080. Keep the middle of the frame plain, because the person covers it. Avoid text: many apps mirror the preview. Avoid busy detail near where the head and shoulders will be, since the cut-out edge flickers against it.

### Seamless textures and patterns

Ask for "a seamless, tileable texture of [material], evenly lit, no vignette, no focal point". Then test it:

```
python scripts/imgtools.py tile texture.png tiled.png
```

View `tiled.png` and look at the centre cross. Visible seams mean it does not tile. If so, ask again and stress "edges must match when repeated", or use a tool that makes textures tileable.

### Abstract and gradient backgrounds

Name the colours by hex, the direction of the blend, and add "subtle grain" to prevent banding. Save as PNG.

## Product images

### Start from the real product

When the user has photos of the real item, use them as references. The model can keep an object faithful across new scenes, up to 10 objects per request on Nano Banana 3. Invented products are for concepts and mockups only.

**Accuracy is a duty here.** An image used to sell something must not show features, colours, sizes or accessories the product does not have. Compare every output with the reference and say plainly when something drifted.

### Kinds of shot

| Shot | How |
|---|---|
| Clean studio shot on white | Reference photo, plus: "on a pure white seamless background, soft even studio light, gentle contact shadow, product centred and filling most of the frame" |
| Cutout for a catalogue | Extract onto transparency ([transparency-and-layers.md](transparency-and-layers.md)), centred, with or without its contact shadow |
| Lifestyle scene | "Place the product from Image 1 on [surface] in [setting], lit to match" |
| Same product, new backdrop, product untouched | Split into layers, edit only the background layer, restack |
| Several angles | Ask for each angle with the earlier images as references |
| Colour variants | "Recolour the body to exactly #C0392B. Keep the material, logo, stitching and shape unchanged." |
| Detail close-up | "Macro shot of [detail]", with the reference |
| In use, with a person | Product reference plus a description of the person and action |

Studio prompt pattern:

```
A high-resolution, studio-lit product photograph of [the product in Image 1], on
[surface]. [Lighting, e.g. a large softbox from the upper left with a white fill
card on the right] to [show the texture / avoid harsh reflections]. Camera at
[a slightly elevated three-quarter angle]. Sharp focus across the product.
[Background]. Keep the product's shape, proportions, colours, label text and logo
exactly as in Image 1.
```

### What to check

- **The label and logo:** every letter, the logo's shapes, the colours. This is where drift shows first.
- **Shape and proportion** against the reference.
- **Count** of buttons, ports, straps, anything countable.
- **Shadows and reflections** match the new scene's light.
- **Scale** against anything else in the scene.

If the label will not stay exact, composite the real label back from the reference photo, or keep the product on its own layer and never regenerate it.

### Marketplace requirements

General knowledge; each marketplace publishes its own rules and changes them.

- Main listing images commonly need a pure white background (#FFFFFF), the product filling most of the frame, no added text, badges or props, and a longest side of 1000 to 2000 pixels or more so that zoom works.
- Square (1:1) is the safest shape.
- Some marketplaces restrict or require disclosure of AI-generated or heavily altered product images. The user should check the rules where they sell.

## Social and marketing sizes

General knowledge; confirm with the platform.

| Use | Pixels | Nearest ratio to generate |
|---|---|---|
| Link preview image | 1200x630 | 16:9, then crop |
| Square post | 1080x1080 | 1:1 |
| Portrait post | 1080x1350 | 4:5 |
| Story or vertical video cover | 1080x1920 | 9:16 |
| Video thumbnail | 1280x720 | 16:9 |
| Wide profile banner | about 1500x500 | 21:9 or 4:1, then crop |
| Presentation slide | 1920x1080 | 16:9 |

Keep faces and text out of the outer 10%, where apps overlay buttons and crop previews.

## Delivery checklist

Before handing anything over:

1. You have **viewed** the final file, at the size it will be used.
2. `imgtools.py info` shows the **pixel size** the destination needs.
3. Transparent assets are **really transparent**, and clean on both a dark and a light backdrop.
4. Every word of **text** has been read letter by letter.
5. **Colours** that had to be exact have been checked.
6. Anything that had to **match a reference** (product, face, logo) has been compared with it.
7. The **file type and name** suit the use: PNG, JPEG or SVG, with a descriptive name.
8. You have told the user **what is not verified**, and anything they should check themselves, such as a platform's current rules or a trade mark search.
