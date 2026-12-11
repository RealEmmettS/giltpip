# Editing images the user gives you

When someone hands you a picture and asks for a change, make the change. This is the model's main job: Google's launch notes present Nano Banana 3 as a model that changes the one object you pick and leaves the rest of the scene alone, and whose edits stay stable over many turns. Expect it to work, check that it did, and tighten your method when it did not.

Example prompts in this file follow the wording of Google's documented examples where one exists, because that wording is known to work.

## Contents

1. [Before you send anything](#before-you-send-anything)
2. [Rung 1: say it](#rung-1-say-it)
3. [Rung 2: point at it](#rung-2-point-at-it)
4. [Rung 3: mask it](#rung-3-mask-it)
5. [Rung 4: layer it](#rung-4-layer-it)
6. [Working across several turns](#working-across-several-turns)
7. [Several images at once](#several-images-at-once)
8. [Recipes by kind of edit](#recipes-by-kind-of-edit)
9. [Checking an edit](#checking-an-edit)
10. [When an edit goes wrong](#when-an-edit-goes-wrong)
11. [People, rights and privacy](#people-rights-and-privacy)

## Before you send anything

1. **View every image.** Note what is in it, where, the lighting direction, the style, and anything the user will want kept (faces, logos, text, a product).
2. **Get the facts about the file:** `python scripts/imgtools.py info photo.jpg`. You need the pixel size for masks and to notice a file that is far larger than necessary.
3. **Restate the edit to yourself in one sentence:** what changes, and what must not. If you cannot, ask the user one question.
4. **Shrink huge files.** A 12-megapixel phone photo is slow to upload and gains nothing: `imgtools.py prep photo.jpg photo.png --max-side 2048`. `prep` also applies the camera's rotation, which matters for masks.

## Rung 1: say it

Most edits need only a clear instruction. The pattern has three parts: the target, the change, the things to keep.

```
python scripts/nb.py edit \
  "Change only the blue sofa to a brown leather chesterfield. Keep the rest of the room, the cushions on the sofa and the lighting exactly as they are." \
  -i living_room.jpg --mime png --out living_room_edit.png
```

What makes these prompts work:

- **Name one target precisely.** "the blue sofa", "the mug on the left", "the sky above the roofline".
- **Say how the change should sit in the scene.** "matching the soft window light", "following the folds of the fabric", "with a contact shadow on the table".
- **List what must survive,** and describe it if it matters: "the woman's face, brown hair and expression remain completely unchanged".
- **Describe the result, not the absence.** "an empty street with no traffic" works better than "no cars".

Leave `--aspect` and `--size` off unless the user wants a different shape: the output follows the input.

## Rung 2: point at it

Words fail when the scene has lookalikes: five bottles on a shelf, a row of chairs, one face in a crowd. Point instead.

```
python scripts/imgtools.py mark shelf.png shelf_marked.png --box 410,120,560,640

python scripts/nb.py edit \
  "Image 1 is the clean original photo. Image 2 has a red box around one bottle. In Image 1, replace only that bottle with a green glass bottle of the same size. Do not draw the red box. Change nothing else." \
  -i shelf.png -i shelf_marked.png --mime png --out shelf_edit.png
```

Always send the clean original first and tell the model to work on it. If you send only the marked copy, red pixels can bleed into the result.

Box coordinates are pixels: left, top, right, bottom. Get them by viewing the image and reading positions against the size that `imgtools.py info` reports.

## Rung 3: mask it

Use a hard mask when the change must stay inside one region: a retouch on a product photo, a change inside a signed-off layout, a fix next to a face.

```
python scripts/imgtools.py prep photo.jpg base.png
python scripts/imgtools.py mask-box mask.png --like base.png --box 300,200,520,460

python scripts/nb.py edit \
  "Replace the cracked blue mug inside the masked area with a matte terracotta mug with a carved leaf pattern, matching the soft workshop lighting." \
  -i base.png --mask mask.png --mime png --out edited.png

python scripts/imgtools.py restore base.png edited.png mask.png final.png --grow 12
```

**What a mask does and does not guarantee.** Measured on one live edit (a fox replaced by a rabbit inside a box, 1344x756):

- The output had the same pixel size as the base, and the scene looked untouched.
- More than 20 pixels away from the mask, almost nothing changed: 0.4% of those pixels differed by more than 4 levels out of 255.
- Within 20 pixels of the mask edge the picture was blended, and the largest single change outside the mask was 210 levels: the new object's edge and shadow spilled slightly past the box.
- A plain, well-worded edit with no mask did just as well away from the subject in the same test.

So the mask controls where the edit happens. It does not hand back the original bytes. The last command above does: `restore` keeps the edit inside the mask and copies every other pixel from the original. After it ran on that live edit, zero pixels outside the kept area differed from the original. `--grow 12` widens the kept area by 12 pixels so the new object's soft edge and shadow are not cut off; `--feather` softens the seam if one shows.

The rules, all from Google's docs:

- The mask is a **PNG**. White pixels (above 127) are editable; black are kept. At least one white pixel.
- The mask is **exactly the base image's pixel size**, measured after the camera's EXIF rotation. `mask-box --like` handles that; `nb.py` checks it before sending.
- The base image is between 512x512 and the 2K budget, with an aspect ratio of at most 8:1.
- Nano Banana 3 only.

Other ways to make a mask:

- `--ellipse x0,y0,x1,y1` for round regions. Repeat `--box` and `--ellipse` to combine shapes.
- **From an object's shape:** cut the object out first (see [transparency-and-layers.md](transparency-and-layers.md)) with "keep the object at its original canvas position", then `imgtools.py mask-from-alpha cutout.png mask.png --dilate 8`. Add `--invert` to make the background editable and protect the object.

Make the mask a little larger than the thing you are replacing. The new object needs room for its own edge and shadow.

## Rung 4: layer it

When the user will keep adjusting separate parts (swap the backdrop, move the product, restyle the title), split once and work on pieces. Full method in [transparency-and-layers.md](transparency-and-layers.md). In short:

```
python scripts/nb.py edit \
  "Decompose this studio photo into 3 separate full-canvas registered layers, keeping every element at its exact original pixel coordinates and scale (do not re-center, enlarge, or crop any layer): (1) the clean, fully inpainted tabletop and backdrop with the mug and plant removed, (2) the ceramic mug with its soft contact shadow isolated on a transparent background, and (3) the plant isolated on a transparent background." \
  -i product.png --mime png --aspect 1:1 --size 2K --thinking medium --out layer.png
# -> layer-0.png (background), layer-1.png, layer-2.png

python scripts/nb.py edit "Replace the tabletop and backdrop with a sunlit travertine counter. Keep the camera angle and horizon line identical." \
  -i layer-0.png --background opaque --mime png --aspect 1:1 --size 2K --out layer-0-marble.png

python scripts/imgtools.py composite final.png layer-0-marble.png layer-1.png layer-2.png
```

The product's pixels in `layer-1.png` are never touched by the second call, which is the point.

## Working across several turns

Each run prints an `interaction_id`. Pass it to continue:

```
python scripts/nb.py edit "Make the lighting warmer, like late afternoon." --previous v1_abc123 --mime png --out step2.png
python scripts/nb.py edit "Keep everything the same, but change her expression to a slight smile." --previous v1_def456 --mime png --out step3.png
```

- **One change per turn.** Small steps keep the rest of the picture stable and make it obvious which step went wrong.
- **Repeat your settings.** `--mime`, `--size`, `--background` and `--thinking` do not carry over.
- **Branch from a good turn.** If step 3 is bad, continue again from step 2's id rather than from step 3.
- `--no-store` turns this off, because the server no longer keeps the turn. Such a run prints no interaction id.
- Not for the Lite model, which is not optimised for sequential editing.

## Several images at once

Up to 14 images in one request. Give each one a role and refer to it by number.

| Role | Limit on Nano Banana 3 | Limit on Pro |
|---|---|---|
| Objects to reproduce faithfully | 10 | 6 |
| People to keep recognisable | 4 | 5 |
| Style references | not a separate category | 3 |

```
python scripts/nb.py edit \
  "Image 1 is a woman standing outdoors. Image 2 is a blue floral dress on a hanger. Create a realistic full-body photo of the woman from Image 1 wearing the dress from Image 2, with lighting and shadows that match the outdoor setting. Keep her face and hair exactly as in Image 1." \
  -i model.png -i dress.png --aspect 3:4 --size 2K --mime png --out lookbook.png
```

Tips:

- Put the image that defines the composition first.
- Use clean, well-lit, uncluttered references. The model copies what it sees, including bad lighting.
- For a set of images in one style, reuse the same reference images in every request rather than describing the style again.
- To keep a character consistent across many pictures, feed earlier approved outputs back in as references.

## Recipes by kind of edit

Each line is a prompt pattern. Square brackets are yours to fill.

**Add something.** "Using the provided image of [subject], add [thing] [where]. Make it [how it should sit in the scene: scale, lighting, shadow]."

**Remove something.** "Remove [thing] from the image. Fill the space with [what should be there], consistent with the surroundings. Change nothing else." Then check for a ghost shadow or reflection left behind, and remove that in a follow-up turn.

**Replace something.** "Change only [thing] to [new thing]. Keep [list] exactly as they are."

**Recolour to an exact colour.** "Recolour [thing] to exactly #1F6FEB. Keep its material, texture, highlights and shadows; change only the hue." Google lists hex-code recolouring as a Nano Banana 3 feature. Verify by sampling the result: lighting means the pixels will vary around the target, not equal it.

**Change the text.** "Change the headline from 'SUMMER SALE' to 'WINTER SALE'. Keep the font, size, colour, position and everything else identical." More in [text-and-fonts.md](text-and-fonts.md).

**Translate the text.** "Translate all text in this image into Spanish. Do not change any other element." Have a fluent reader, or at least a second model pass, check the result.

**Swap the background.** Either "Replace the background with [scene]. Keep the subject, its edges and its lighting unchanged", or, for a cleaner result, cut the subject out and composite it yourself.

**Change the style.** "Transform this photograph into [style: a watercolour, a flat vector illustration, a 1970s film still]. Preserve the original composition and the position of every element; render them with [the style's traits]."

**Relight.** "Relight the scene as [golden hour from the left / overcast and soft / a single warm lamp on the right]. Keep every object and its position unchanged."

**Reframe or extend.** Set a new `--aspect` and say what should fill the new area: "Extend the scene to the left and right with more of the same beach and sky. Keep the original content unchanged in the centre."

**Finish a sketch.** "Turn this rough pencil sketch of [subject] into [a polished studio photo / a clean vector illustration]. Keep [the lines, proportions and features that matter] from the sketch; add [materials, colour, lighting]."

**Restore a photo.** "Restore this photograph: remove scratches, dust and creases, correct the fading, and sharpen gently. Do not change faces, clothing or composition, and do not add detail that is not there." Tell the user that restoration invents plausible detail; it does not recover it.

**Put a logo or artwork on a product.** "Image 1 is [the product]. Image 2 is a logo. Place the logo from Image 2 on [surface] of the product in Image 1, following its curvature and folds as if printed on it. Keep the logo's shapes, letters and colours exactly as in Image 2."

**Show a different angle.** "A studio photo of this same [object/person] against [background], seen [in profile facing right / from above / from three-quarters behind]." Include earlier views as references to keep it consistent.

**Make it bigger without changing it.** Do not use `edit`. Use `nb.py upscale` ([svg-and-upscale.md](svg-and-upscale.md)).

## Checking an edit

Do all of these before you show the user.

1. **View the before and after together.** Is the requested change there? Did anything else move, change colour, or lose detail?
2. `imgtools.py info before.png after.png`: same pixel size and shape, unless a change was intended.
3. **Look hard at what was meant to survive:** faces (eyes, teeth, skin texture), hands, logos, small text, patterns, product labels.
4. **Look at the seam:** edges, shadows and reflections of anything added or removed.
5. For a masked edit, the area outside the mask should be visibly identical.

If the user needs certainty that nothing else changed, run `imgtools.py restore original.png edited.png mask.png final.png`. The untouched pixels are then the original's by construction, and the command reports what share of the image that is. With no mask to hand, make one from the region you edited with `imgtools.py mask-box`.

What the live tests showed about plain edits, so you know what to expect: a fox was changed to a wolf with one sentence and no mask. The output kept the input's exact pixel size; the region around the animal changed (mean 25 levels out of 255) and the rest of the picture barely moved (mean 0.25, largest single change 34). A follow-up turn ("now make it night") kept the composition, and a two-image request placed an object from the second image into the first at a sensible scale with a shadow.

## When an edit goes wrong

| Symptom | Fix |
|---|---|
| Something else changed too | Add the changed thing to your "keep" list and retry. If it happens again, move up a rung: mark, then mask, then `restore`. |
| The wrong object was edited | Rung 2: mark it. |
| A face or logo drifted | Describe it in detail in the prompt and say it must not change; or mask it out of the editable area; or composite the original back over it. |
| The whole picture was recomposed | You set `--aspect` or `--size` to something different from the input. Remove them. |
| The edit is too weak or ignored | Say it more concretely, raise `--thinking high`, or split it into two turns. |
| The new object looks pasted on | Say how it should be lit and where its shadow falls. |
| Quality drops over many turns | Use `--previous` rather than re-uploading; keep `--mime png`. |
| No image came back (exit code 3) | Generation was blocked. Read the saved response, rephrase, and do not try to get round a safety block. |
| Text is misspelled | See [text-and-fonts.md](text-and-fonts.md): shorter text, in quotes, one text change per turn. |

Re-running the same prompt unchanged is rarely the answer. Change the method.

## People, rights and privacy

- The user should have the right to use the images they upload. Google's Prohibited Use Policy applies: no content that deceives, harasses or harms, and nothing that infringes someone's rights. https://policies.google.com/terms/generative-ai/use-policy
- Do not make an image that passes off a real person as doing or saying something they did not, or an explicit image of a real person. Ordinary retouching, restyling and compositing of the user's own photos is normal work.
- Requests, including uploaded images, are stored for 55 days on the paid tier unless you pass `--no-store`. Mention this when the images are sensitive (identity documents, medical images, children, unreleased products).
- Outputs carry an invisible SynthID watermark and C2PA Content Credentials. Do not promise the user an image that cannot be identified as AI-made.
