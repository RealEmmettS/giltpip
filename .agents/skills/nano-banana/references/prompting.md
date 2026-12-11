# Writing prompts

Google's own prompt guide, with templates and worked examples for each kind of image, is in the live docs under "Prompting guide and strategies": https://aistudio.google.com/docs/image-generation.md#prompt-guide . This file is the short working version.

## Contents

1. [Describe a scene, do not list keywords](#describe-a-scene-do-not-list-keywords)
2. [The six parts of a good prompt](#the-six-parts-of-a-good-prompt)
3. [Templates by kind of image](#templates-by-kind-of-image)
4. [Six habits from Google's guide](#six-habits-from-googles-guide)
5. [Settings are not prompt words](#settings-are-not-prompt-words)
6. [Getting variety, and getting consistency](#getting-variety-and-getting-consistency)
7. [Before you send](#before-you-send)

## Describe a scene, do not list keywords

These models understand sentences. A paragraph that describes the picture as you would to a photographer or illustrator beats a string of tags. Compare:

- Weak: `fox, forest, cute, 4k, trending, masterpiece`
- Strong: `A flat paper-cut illustration of a red fox curled asleep under a birch tree in early autumn. Layered paper shapes with soft drop shadows between layers, a palette of rust, cream and sage, and plenty of empty sky in the top third for a title.`

Quality tags such as "4k", "masterpiece" and "trending" do nothing useful. Resolution is a setting. Quality comes from specifics.

## The six parts of a good prompt

Cover these, in roughly this order. Skip one only on purpose.

1. **Purpose.** What it is and what it is for: "a hero image for a climbing gym's home page". The model uses this to judge tone and composition.
2. **Subject.** Who or what, with the details that make it this one and not a generic one.
3. **Setting and composition.** Where, what else is in frame, where the subject sits, where empty space is needed.
4. **Style and medium.** Photograph, watercolour, flat vector, 3D render, risograph print; and whose tradition it sits in, described by its traits.
5. **Light and colour.** Direction and quality of light; palette, with hex codes when they matter.
6. **Constraints.** Exact text in quotes, what must not appear (stated as what should be there instead), what must be preserved in an edit.

## Templates by kind of image

Square brackets are yours to fill.

**Photograph**
```
A photorealistic [close-up / medium / wide] shot of [subject, with specific details]
in [setting]. [Light: source, direction, quality, time of day]. Shot from [camera
angle] with a [lens: 24mm wide, 50mm, 85mm portrait, macro], [depth of field].
[Mood].
```

**Illustration or sticker**
```
A [style] illustration of [subject, with details and action]. [Line quality: bold
clean outlines / no outlines], [shading: flat / cel-shaded / soft gradient],
[palette]. [Composition].
```
For a sticker on nothing, add `--background transparent` and leave the background out of the prompt.

**Design with text** (poster, cover, social graphic)
```
A [poster / cover / banner] for [what, for whom]. The headline "[exact text]" in
[font name, class, weight, case], placed [where]. [Supporting text in quotes, font,
place]. [Imagery]. [Palette with hex codes]. [Overall style]. Generous margins.
```
See [text-and-fonts.md](text-and-fonts.md).

**Logo or mark**
```
A [minimal / geometric / hand-drawn] logo mark for [business, what it does, its
character]. [The idea: what the shape depicts or suggests]. Flat solid shapes,
[1-3] colours ([hex codes]), no gradients, no shading, no texture, no mockup.
Centred, with clear space around it. Must stay legible at 32 pixels.
```

**Product photograph**
```
A high-resolution, studio-lit product photograph of [product, material, colour] on
[surface]. [Lighting setup and what it should achieve]. Camera at [angle] to show
[feature]. Sharp focus on [detail]. [Background].
```
With real product photos as references, say that shape, proportions, label and logo must match the reference exactly.

**Background with room for content**
```
A minimalist composition with a single [subject] in the [corner or edge] of the
frame. The rest is a calm, empty [colour or texture], leaving clear space for
text. Soft, even light. Low contrast.
```

**Icon**
```
A [style] icon of [object], [flat / glossy 3D / line], [stroke weight], [corner
style], [palette]. Simple, bold silhouette that reads at 24 pixels. Centred with
even padding. Crisp silhouette edges, no outer glow, no drop shadow.
```

**Comic or storyboard**
```
A [N]-panel comic in [style]. Panel 1: [what happens]. Panel 2: [...]. Keep
[character] identical in every panel: [defining features]. [Any speech, in quotes].
```
Works best on `gemini-3-pro-image` or with a character reference image.

**Infographic or diagram**
```
A [clean / playful] infographic explaining [topic] for [audience]. Sections:
[list, in order]. Each has a short label ("[exact text]") and a simple pictogram.
[Palette]. [Layout: flow left to right / numbered steps / central hub].
```
Add `--search web` when it must reflect current facts. Check every number and label afterwards.

**Edit of a supplied image**
```
Using the provided image, change only [the one thing] to [the result]. Keep
[everything that must survive] exactly the same, preserving the original style,
lighting and composition.
```
See [editing.md](editing.md).

## Six habits from Google's guide

1. **Be very specific.** "Ornate elven plate armour etched with silver leaf, with a high collar" gives control; "fantasy armour" gives a guess.
2. **Give the purpose.** "A logo for a high-end, minimalist skincare brand" beats "a logo".
3. **Iterate in conversation.** Do not expect the first image to be final. Follow up with one small change at a time.
4. **Go step by step for complex scenes.** "First, a misty forest at dawn. Then, in the foreground, a moss-covered stone altar. Finally, a single glowing sword on the altar."
5. **Say what you want instead of what you do not.** "An empty, deserted street with no signs of traffic" works better than "no cars".
6. **Direct the camera.** Wide-angle shot, macro shot, low-angle perspective, overhead, three-quarter view, shallow depth of field.

## Settings are not prompt words

Put these in flags, not in the sentence. The model follows the flag; words about them are at best ignored and at worst confuse it.

| Want | Use | Do not write |
|---|---|---|
| Shape | `--aspect 16:9` | "in 16:9" as the only instruction |
| Resolution | `--size 4K` | "4K, ultra HD, 8K" |
| Transparent background | `--background transparent` | "on a transparent checkerboard" |
| More careful composition | `--thinking high` | "think carefully" |
| Current facts | `--search web` | "use the latest data" |

Saying "wide panoramic composition" in the prompt is still worthwhile: it tells the model how to compose inside the shape you set.

## Getting variety, and getting consistency

**Variety.** There is no seed or temperature control for images. To explore options, vary the prompt on purpose: change the style, the angle, the palette or the concept between runs, rather than re-sending the same prompt and hoping. Draft at 1K.

**Consistency.** To keep a set of images in one style or a character recognisable:

- Reuse the same reference images in every request.
- Reuse the same style sentence word for word.
- Feed an approved output back in as a reference for the next.
- Continue with `--previous` rather than starting fresh.
- State fixed facts each time: palette hex codes, line weight, lighting direction.

## Before you send

- Is the purpose stated?
- Is every piece of text in quotes and agreed with the user?
- Are colours given as hex codes where they matter?
- Have you said where empty space is needed?
- In an edit: have you said what must stay?
- Are shape, size and transparency in flags?
- Is there anything in the prompt about a background that fights `--background transparent`?
- Would a person who had never seen the conversation be able to draw this from your words alone?
