# Words in images: text, fonts, colour

## Contents

1. [What is known, and from where](#what-is-known-and-from-where)
2. [Getting the words right](#getting-the-words-right)
3. [Font control](#font-control)
4. [Three levels of font certainty](#three-levels-of-font-certainty)
5. [Describing type](#describing-type)
6. [Exact colours](#exact-colours)
7. [Changing or translating text in an existing image](#changing-or-translating-text-in-an-existing-image)
8. [Typography rules worth following](#typography-rules-worth-following)
9. [Checking text](#checking-text)

## What is known, and from where

| Claim | Source | Status |
|---|---|---|
| Nano Banana models render legible, stylised text for infographics, menus, diagrams and marketing assets | `image-generation.md`, "Features" | Documented |
| Nano Banana 3 can restyle text when you name a font, and recolour an object to a specific hex code | Google's launch post, 2026-12-08: "Color and font control"; also listed by Logan Kilpatrick in his launch post on X | Announced. **The API docs do not describe it**: there is no font parameter and no published list of supported fonts. It is done in the prompt. |
| Nano Banana 3 improved text rendering and can translate copy inside an existing image | Google's launch post | Announced |
| Layered SVG output contains live, editable `<text>` | `image-generation.md`, "Layered SVG generation" | Documented |
| Text comes out better when you settle the wording first and then ask for the image | `image-generation.md`, "Limitations" | Documented |
| Use `gemini-3-pro-image` for professional text-heavy assets | `image-generation.md`, prompt guide | Documented, written before Nano Banana 3's text improvements |

Links: https://blog.google/innovation-and-ai/models-and-research/gemini-models/nano-banana-3/ and https://x.com/OfficialLoganK/status/2130348107565293715

**Observed on 2026-12-08**, one run each:

| Asked for | Got |
|---|---|
| Headline "MIDNIGHT TRANSIT" in Futura Bold, all capitals, wide letter-spacing, white | A bold geometric sans-serif in capitals with wide spacing, spelled correctly. A convincing Futura likeness by eye; not compared with a specimen. |
| Second line "Live at the Roundhouse, 14 March" in Garamond Italic, in #F2C94C | An italic old-style serif in gold, spelled correctly, comma and numerals included |
| Background #0B1B3B | Measured #0B1A36 in the flat areas: within 5 levels on every channel |
| Layered SVG, title in Futura Bold | Live text reading exactly as asked, with the font written as a stack: `'Jost', 'Futura', sans-serif` |
| Layered SVG, three hex colours | All three codes appear exactly in the file's fills |

So naming a font works as a strong request in a raster image, and exact colours hold well on flat areas. In an SVG the model writes a font *stack* and adds a free look-alike (Jost for Futura), so what the user sees depends on the fonts installed on their machine. Two runs are not proof of how well this holds for less common fonts: still verify by looking.

## Getting the words right

1. **Fix the wording before you prompt.** If the user wants copy written, write it and agree it in the conversation first. Do not ask the image model to invent the words and draw them in one go. Do not expect it to hand the words back as text either: Nano Banana 3 returned text beside the image in only 1 of 8 live calls.
2. **Put the exact text in quotes** and say it must appear exactly: `the headline "OPEN LATE" exactly as written`.
3. **Keep it short.** A headline and a line or two set reliably. Paragraphs do not. For body copy, leave space and set the text yourself.
4. **Say where each piece goes** and how big it is relative to the rest: "headline across the top third, subtitle beneath at one third of its height".
5. **Spell out anything unusual:** names, mixed case, numerals, punctuation, accents. `"Café Müller" with the acute accent on the e and the umlaut on the u`.
6. **One text change per turn** when editing.

## Font control

Name the font, then back the name with a description so the model has something to fall back on if it does not know the name well.

```
python scripts/nb.py generate \
  "A concert poster. Headline \"MIDNIGHT TRANSIT\" set in Futura Bold, a geometric sans-serif, all capitals, wide letter-spacing, white. Below it, the line \"Live at the Roundhouse, 14 March\" in Garamond Italic, a classical old-style serif, in #F2C94C. Deep navy #0B1B3B background with a single diagonal band of light." \
  --aspect 2:3 --size 2K --mime png --out poster.png
```

To restyle text that is already in an image:

```
python scripts/nb.py edit \
  "Restyle the headline text in Bodoni Bold, a high-contrast serif. Keep the wording, size, position and colour, and change nothing else in the image." \
  -i poster.png --mime png --out poster_bodoni.png
```

To be sure the model has the right letterforms, **show it the font.** Render a specimen of the real font (the alphabet and your headline, black on white) and pass it as a reference:

```
python scripts/nb.py edit \
  "Image 1 is a poster. Image 2 shows a typeface specimen. Reset the headline in Image 1 in the typeface shown in Image 2. Keep the wording, size, position and colour, and change nothing else." \
  -i poster.png -i specimen.png --mime png --out poster_restyled.png
```

Well-known families (Helvetica, Futura, Garamond, Bodoni, Times, Courier, Baskerville, Gotham, Inter, Roboto) are the ones a model is most likely to have seen often. For an obscure or custom brand font, the specimen method or live text is the reliable route.

## Three levels of font certainty

Choose by how much the exact typeface matters.

| Need | Method | Certainty |
|---|---|---|
| The right feel | Name and describe the font in the prompt | A good likeness, not a guarantee |
| A close match | Name it, and pass a specimen image as a reference | Closer; still a drawing of the letters |
| The actual font, exactly | Generate the artwork without the text, or as layered SVG, then set the text as live type with the real font file | Exact |

For exact type from an SVG: run `nb.py svg`, check the stack with `imgtools.py svg-info`, then set `font-family` yourself to the one font you want ([svg-and-upscale.md](svg-and-upscale.md)). The model writes a stack such as `'Jost', 'Futura', sans-serif`, and the viewer picks the first that is installed, so leave only the font you mean. That font must be installed where the file is viewed, or the text converted to outlines before delivery.

A picture of letters in a font's style is not the font. For brand work that requires the true typeface, the user needs a licensed copy and live text. Say so if they ask for "our brand font" in a raster image.

## Describing type

When you name a font, add the properties you care about. When you cannot name one, these words are the whole instruction.

| Property | Words to use |
|---|---|
| Class | geometric sans-serif, humanist sans-serif, grotesque, old-style serif, high-contrast (Didone) serif, slab serif, monospace, script, blackletter, rounded, stencil, hand-lettered |
| Weight | hairline, light, regular, medium, bold, black |
| Width | condensed, normal, extended |
| Case | all capitals, small capitals, sentence case, lowercase |
| Spacing | tight, normal, wide letter-spacing; tight or open line spacing |
| Slope | upright, italic, oblique |
| Finish | flat fill, outlined, embossed, gold foil, neon tube, letterpress, painted sign, chalk, engraved |
| Layout | centred, flush left, on a baseline arc, stacked, wrapped around the object |

Limit a design to two typefaces: one for display, one for everything else. Contrast them clearly (a heavy sans with a light serif) or do not mix at all.

## Exact colours

Google lists recolouring to a specific hex code as a Nano Banana 3 feature. Give hex codes rather than colour names wherever colour matters.

- In a new image: `"palette limited to #0B1B3B (navy), #F2C94C (gold) and #FAF7F0 (cream)"`. Naming each colour next to its code helps.
- In an edit: `"Recolour the jacket to exactly #1F6FEB. Keep the fabric texture, folds, highlights and shadows."`
- Say what each colour is for: background, headline, accent.

**Verify.** Flat graphic areas should match the code closely. Lit, shaded or textured surfaces will vary around it, because the light is part of the picture. Sample the pixels of a flat area and compare. If a brand colour must be exact, fix it afterwards in the SVG `fill`, or produce flat artwork where the colour is not shaded.

For text over a picture, check the contrast: body text needs a ratio of at least 4.5:1 against what is behind it, large headlines at least 3:1 (WCAG 2 AA). If the background is busy, ask for a calm area, or place a solid or gradient panel behind the text.

## Changing or translating text in an existing image

```
python scripts/nb.py edit \
  "Change the headline from \"SUMMER SALE\" to \"WINTER SALE\". Keep the font, size, colour and position, and change nothing else." \
  -i banner.png --mime png --out banner_winter.png

python scripts/nb.py edit \
  "Translate all text in this infographic into Spanish. Do not change any other element of the image." \
  -i infographic.png --mime png --out infographic_es.png
```

- Translated text changes length. German and Spanish often run about a third longer than English. Say what to do when it does not fit: "reduce the type size slightly rather than letting text overflow its box".
- Supply the translation yourself when accuracy matters: `Replace "Add to basket" with "Añadir a la cesta"`. Then the model only has to draw it.
- Have a fluent person check any translated image before it is published. A model can produce a confident mistranslation.
- For right-to-left scripts, say that the layout should mirror where appropriate.

## Typography rules worth following

- **Hierarchy first.** One element is the loudest. Make the headline two to three times the size of the next level.
- **Leave margins.** Keep text at least 5% of the image width away from every edge; more for print.
- **Short lines.** Two to seven words per line in a headline.
- **Do not put text over the busiest part of a picture.**
- **Minimum sizes.** Text that will be read on a phone should be no smaller than about 1/30 of the image height. Smaller text in a generated image tends to break up.
- **Avoid tiny legal text, URLs, phone numbers and QR codes in generated images.** They must be exact; set them as real text or real codes afterwards.

## Checking text

Text errors are the most common defect in generated images, and the easiest for a reader to spot.

1. View the image and read every word **letter by letter**, including small text. Look for doubled or missing letters, invented characters and wrong accents.
2. Compare against the exact string you requested.
3. Check the font against a specimen if the typeface matters.
4. For an SVG, `imgtools.py svg-info` prints the live text: compare it with what you asked for.
5. If a word is wrong, fix that one word in a follow-up turn: `The second word should read "TRANSIT". Correct only that word.` If it is still wrong after two tries, shorten the text or set it as live type.
