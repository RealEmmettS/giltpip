# Working on Giltpip

Giltpip is a scroll-driven animation demo dressed as a fictional studio website. The reason to visit is to see the work unfold. Keep the chapter rail and opening arrow as visual cues. The pear slider, drawing tilt and FAQ arrows let visitors explore the scene they have reached. Keep the mock inquiry late in the story and local to the browser. A persistent Apply button, clickable chapter menu or hero link to the form would skip the work the site exists to show. Preserve native scrolling, keyboard access and the reduced-motion reading layout.

For changes to artwork, motion, layout, transitions or navigation, use the [Giltpip animation skill](.agents/skills/giltpip-animation/SKILL.md). It records the art direction, the first attempts that prompted revisions, and how to inspect the resulting gestures in a running checkout.

## Image generation

When creating or editing images for Giltpip, follow the [Nano Banana skill](.agents/skills/nano-banana/SKILL.md). Its scripts and reference guides are bundled alongside it. Run `python .agents/skills/nano-banana/scripts/nb.py` from the repository root to use the image helper.

For live image requests, use the contributor’s own Gemini credentials. If a key is needed, ask them to set `GEMINI_API_KEY` or `GOOGLE_API_KEY` in their environment. Keep key values out of chat and Git. To check a generation request without credentials or an API charge, add `--dry-run`.

## Task management system

Keep tasks and check-ins in the background. Without a project hook or account launcher, run `node .tasks/board-server.mjs session` once when work starts. Open once on request with `node .tasks/board-server.mjs ensure --open`. Use `node .tasks/board-server.mjs agent auto-open on|off` only when asked to change the local preference for this project (default off). Use `agent checkins [ID]` to read local updates.

Write task descriptions, comments, results and local check-ins and checkouts in plain English. Use `agent evidence` for technical details. Comment on discoveries, setbacks and fixes. Finish with the problem, how you investigated, the solution, what changed and what passed. Before a requested commit, use `node .tasks/board-server.mjs agent handoff [ID]` and include related tracked records and archives. Leave unfinished tasks open with the next step.

Use [SHAUGHV Tasks](https://github.com/RealEmmettS/shaughv-tasks/blob/main/AGENT-QUICKSTART.md) for repository work. Run `node .tasks/setup.mjs` to start or update the board. Run commands from your own checkout so linked worktrees share the board and report the correct branch.

Read `.tasks/CLAUDE.md` for shared context. Use `node .tasks/board-server.mjs agent brief` to find the relevant task in `.tasks/TASKS.md` and `brief ID` for its notes in `.tasks/tasks/<id>.md`. Reuse a matching task or create one. Use `checkin` for significant progress and `finish ID --by NAME --text "RESULT"` after verification. Leave decisions in Review. Keep all tracked notes suitable for a public repository.
