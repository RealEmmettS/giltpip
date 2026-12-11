# Live documentation

This skill was written from these pages on **2026-12-08**. The API changes often: Nano Banana 3 itself was released that day. When something here does not match what the API does, the live page is right and this skill is out of date.

## How to read the live docs

Every page under `https://aistudio.google.com/docs/` has a plain-markdown twin: add `.md` to the address. Fetch that with any HTTP tool. It needs no browser, no sign-in and no JavaScript.

```
curl -sS -L "https://aistudio.google.com/docs/image-generation.md" -o image-generation.md
```

The image generation page is large (about 330 KB) because every example is repeated in six languages. Search it for the section you need instead of reading it whole. Section anchors are listed below.

- **Index of every page:** https://aistudio.google.com/llms.txt
- **Docs MCP server**, if your environment can connect to one: https://gemini-api-docs-mcp.dev
- **What changed and when:** https://aistudio.google.com/docs/changelog.md . Read this first if a call that used to work has stopped.

## Nano Banana

| Topic | Address |
|---|---|
| **Image generation guide** (the main page) | https://aistudio.google.com/docs/image-generation |
| The same, as markdown | https://aistudio.google.com/docs/image-generation.md |
| Nano Banana 3 model page: capabilities, limits, prices | https://aistudio.google.com/docs/models/gemini-nano-banana-3.md |
| Nano Banana 2.1 model page | https://aistudio.google.com/docs/models/gemini-nano-banana-2.1.md |
| Nano Banana Pro (Gemini 3 Pro Image) | https://aistudio.google.com/docs/models/gemini-3-pro-image.md |
| Nano Banana 2 Lite (Gemini 3.1 Flash Lite Image) | https://aistudio.google.com/docs/models/gemini-3.1-flash-lite-image.md |
| Nano Banana 2 (Gemini 3.1 Flash Image) | https://aistudio.google.com/docs/models/gemini-3.1-flash-image.md |
| All models | https://aistudio.google.com/docs/models.md |
| Choosing a model | https://aistudio.google.com/docs/choosing-a-model.md |

Sections of the image generation page (append to the address):

| Section | Anchor |
|---|---|
| Which model is which | `#model-selection` |
| Text to image | `#image-generation-text-to-image` |
| Editing | `#gemini-image-editing` |
| Multi-turn editing | `#multi-turn-image-editing` |
| Feature list | `#gemini-3-capabilities` |
| Transparent backgrounds | `#native-alpha-transparency` |
| Prompt tips for transparency | `#transparency-prompting-tips` |
| Splitting into layers | `#layer-decomposition` |
| Restacking layers | `#recomposite-layers` |
| Cutting out objects | `#object-segmentation` |
| Picking one object with visual markup | `#segment-visual-markup` |
| Segmentation, depth, normals | `#promptable-dense-visual-perception` |
| Depth | `#monocular-metric-depth` |
| Surface normals | `#surface-normals` |
| Upscaling | `#direct-upsampling` |
| Upscaling rules and billing | `#direct-upsampling-rules` |
| Layered SVG | `#svg-layering` |
| Hard-mask editing | `#hard-mask-editing` |
| Reference images (up to 14) | `#use-14-images` |
| Google Search grounding | `#use-with-grounding` |
| Image Search grounding | `#image-search` |
| Video to image | `#video-to-image` |
| Thinking | `#thinking-process` |
| Thinking levels | `#thinking-levels` |
| Text and pictures interleaved | `#interleaved-output` |
| Prompt guide | `#prompt-guide` |
| Best practices | `#best-practices` |
| Limitations | `#limitations` |
| Output format | `#output-format` |
| Aspect ratios and sizes | `#aspect-ratios-and-image-size` |

## Keys, billing and limits

| Topic | Address |
|---|---|
| Create or manage API keys | https://aistudio.google.com/api-keys |
| API keys: types, environment variables, security | https://aistudio.google.com/docs/api-key.md |
| Pricing | https://aistudio.google.com/docs/pricing.md |
| Billing | https://aistudio.google.com/docs/billing.md |
| Rate limits | https://aistudio.google.com/docs/rate-limits.md |
| Project verification | https://aistudio.google.com/docs/verification.md |
| Available regions | https://aistudio.google.com/docs/available-regions.md |

## The API

| Topic | Address |
|---|---|
| Interactions API overview: state, storage, retention | https://aistudio.google.com/docs/interactions-overview.md |
| API reference | https://aistudio.google.com/api-reference |
| Error codes | https://aistudio.google.com/docs/api-errors.md |
| Troubleshooting | https://aistudio.google.com/docs/troubleshooting.md |
| Image inputs: types, inline limits | https://aistudio.google.com/docs/image-understanding.md |
| Files API, for large images and local video | https://aistudio.google.com/docs/files.md |
| Google Search grounding | https://aistudio.google.com/docs/google-search.md |
| Thinking | https://aistudio.google.com/docs/thinking.md |
| Batch API | https://aistudio.google.com/docs/batch-api.md |
| SDK libraries | https://aistudio.google.com/docs/libraries.md |
| Service status | https://aistudio.google.com/status |

## Tools from Google

| Topic | Address |
|---|---|
| `gemini-api` command-line tool | https://aistudio.google.com/docs/cli.md |
| Google's own agent skills and setup | https://aistudio.google.com/docs/coding-agents.md |
| Skills repository (`gemini-api-dev`, `gemini-api-cli` and others) | https://github.com/google-gemini/gemini-skills |
| Cookbook: runnable examples | https://github.com/google-gemini/cookbook |
| Perception notebook: prompt templates and decoders for masks, depth and normals | https://colab.research.google.com/github/google-gemini/cookbook/blob/main/quickstarts/Promptable_visual_perception_NB3_Preview.ipynb |
| Try it in the browser | https://aistudio.google.com/prompts/new_chat?model=gemini-nano-banana-3 |

## Background reading

| Topic | Address |
|---|---|
| Launch post: what is new in Nano Banana 3, including colour and font control | https://blog.google/innovation-and-ai/models-and-research/gemini-models/nano-banana-3/ |
| Logan Kilpatrick's launch post on X | https://x.com/OfficialLoganK/status/2130348107565293715 |
| DeepMind guide to depth, normals and segmentation, with benchmarks | https://aistudio.google.com/learn/visual-perception-with-nano-banana-3 |
| SynthID watermarking | https://deepmind.google/technologies/synthid/ |
| SynthID Detector | https://synthid.com/ |

## Policies

| Topic | Address |
|---|---|
| Prohibited use policy | https://policies.google.com/terms/generative-ai/use-policy |
| Terms of service, including rules for showing search results | https://aistudio.google.com/docs/terms.md |
| Abuse monitoring | https://aistudio.google.com/docs/usage-policies.md |

## What in this skill is not from Google's docs

So you know what to trust less. Everything "observed" was seen on 2026-12-08 with `gemini-nano-banana-3`, usually in a single call. One call shows that something can happen, not that it always will.

**Observed, and not in the docs:**

- A bad key returns HTTP 400 "API key not valid", not 401. A request with no key returns HTTP 403.
- `"store": false` is the REST spelling, and the response then has no `id`.
- The thought step of a response carried a `signature` of more than a megabyte and no `summary`.
- Layered SVG contains live text, named groups, some true vector shapes and embedded bitmaps. It did not pass as a cleanly scaling vector in either test.
- Layered SVG accepts an input image.
- Asked for Futura in an SVG, the model wrote a font stack that adds Jost, a free look-alike.
- Upscaling a 1344x756 image gave exactly 2x for `2K` and 4x for `4K`. Upscaling the 2K result to `8K` gave 4x again: 10752x6048, a 33 MB JPEG, in 42 seconds.
- At 8x enlargement the upscaler kept the composition and main features but redrew some small shapes.
- A hard-mask edit confines the change but blends within about 20 pixels of the mask edge. It does not return identical bytes outside the mask.
- A three-layer split, restacked, differed slightly from the original.

**Observed, and different from the docs:**

- The docs say the model returns text and image by default. Nano Banana 3 returned text in 1 of 8 calls that asked for it; `gemini-3-pro-image` in 3 of 4. In the fourth Pro call about 150 non-image output tokens were billed but no text block was found; that response was not saved, so the cause is unknown.
- The docs say an upscaled image is billed as 1,120 input tokens. The `usage` block of the upscale responses showed 1 input token.
- `max_output_tokens` did not raise an error; it returned status `incomplete` with no image.

**Confirmed as documented:** the request and response shapes this skill uses; JPEG as the default output; real alpha transparency; cutouts kept in place; edits keeping the input's size; multi-turn editing and upscaling from a previous turn; the layer order; the depth and normal colour codes, by eye; search grounding steps; the rejection of a lowercase `k`, of JPEG with transparency, of text with upscale, and of 8K from a 1K input; and the documented route to 8K (upscale to 2K, then to 8K), both by hand and through `nb.py upscale --size 8K`.

**Not run at all:** generating a new image directly at 8K (8K was reached only by upscaling); video input; Image Search grounding; more than two input images; the Batch API; Files API uploads; Google's `gemini-api` CLI; visual markup for picking one object; the SDK, CLI and curl snippets in `api.md` (they follow Google's examples but were not executed); every model except Nano Banana 3 and four calls to `gemini-3-pro-image`.

**Not from Google at all:** every screen, platform, store, print and accessibility figure in `design-playbook.md` and `text-and-fonts.md` is general design knowledge.
