# Working on Giltpip

Giltpip is a scroll-driven animation demo dressed as a fictional studio website. The reason to visit is to see the work unfold. Keep the chapter rail and opening arrow as visual cues. The pear slider, drawing tilt and FAQ arrows let visitors explore the scene they have reached. Keep the mock inquiry late in the story and local to the browser. A persistent Apply button, clickable chapter menu or hero link to the form would skip the work the site exists to show. Preserve native scrolling, keyboard access and the reduced-motion reading layout.

For changes to artwork, motion, layout, transitions or navigation, use the [Giltpip animation skill](.agents/skills/giltpip-animation/SKILL.md). It records the art direction, the first attempts that prompted revisions, and how to inspect the resulting gestures in a running checkout.

## Image generation

When creating or editing images for Giltpip, follow the [Nano Banana skill](.agents/skills/nano-banana/SKILL.md). Its scripts and reference guides are bundled alongside it. Run `python .agents/skills/nano-banana/scripts/nb.py` from the repository root to use the image helper.

For live image requests, use the contributor’s own Gemini credentials. If a key is needed, ask them to set `GEMINI_API_KEY` or `GOOGLE_API_KEY` in their environment. Keep key values out of chat and Git. To check a generation request without credentials or an API charge, add `--dry-run`.
