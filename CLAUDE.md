@AGENTS.md

## Task management system

Keep tasks and check-ins in the background. Without a project hook or account launcher, run `node .tasks/board-server.mjs session` once when work starts. Open once on request with `node .tasks/board-server.mjs ensure --open`. Use `node .tasks/board-server.mjs agent auto-open on|off` only when asked to change the local preference for this project (default off). Use `agent checkins [ID]` to read local updates.

Write task descriptions, comments, results and local check-ins and checkouts in plain English. Use `agent evidence` for technical details. Comment on discoveries, setbacks and fixes. Finish with the problem, how you investigated, the solution, what changed and what passed. Before a requested commit, use `node .tasks/board-server.mjs agent handoff [ID]` and include related tracked records and archives. Leave unfinished tasks open with the next step.

Follow the shared workflow in `AGENTS.md`. Both tools use `.tasks/CLAUDE.md` for project context and `.tasks/TASKS.md` for the board. See the [SHAUGHV Tasks guide](https://github.com/RealEmmettS/shaughv-tasks/blob/main/AGENT-QUICKSTART.md).
