@AGENTS.md

## Task management system

Write task descriptions, comments, results and local check-ins and checkouts in plain English. Use `agent evidence` for technical details. Comment on discoveries, setbacks and fixes. Finish with the problem, how you investigated, the solution, what changed and what passed. Before a requested commit, use `node .tasks/board-server.mjs agent handoff [ID]` and include related tracked records and archives. Leave unfinished tasks open with the next step.

Follow the shared workflow in `AGENTS.md`. Both tools use `.tasks/CLAUDE.md` for project context and `.tasks/TASKS.md` for the board. See the [SHAUGHV Tasks guide](https://github.com/RealEmmettS/shaughv-tasks/blob/main/AGENT-QUICKSTART.md).
