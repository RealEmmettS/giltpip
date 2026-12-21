# giltpip
a pear.no parody & experiment

## Working on Giltpip

We track work in [SHAUGHV Tasks](https://shaughv.com/tasks). With Node.js 22.20 or later, run this from the repository root and open the local URL it prints.

```sh
node .tasks/setup.mjs
```

Add `--offline` to skip the update check. In Codex, review the project hooks in `/hooks` to open the board automatically at session start.

Linked worktrees use the primary checkout’s board. Separate clones share task records through Git. This repository is public, so keep private notes and credentials out of the shared records.
