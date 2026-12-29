# Agent progress

A little numbered progress widget beside the chat (a side pane of the session's area, to the right of the transcript),
showing what the session's agent is considering, planning, working on and has finished.

- **Considering** (question mark): an action the agent is weighing but has not committed to.
- **Planned** (open todo): a committed action still to do.
- **In progress** (rotating arrows): the action the agent is working on now.
- **Done** (checked box) and **Failed** (cross): finished actions, with a short status note when there is one.
- Every action has a stable number so you can refer to it when you talk to the agent (e.g. "skip #3", "what happened
  with #5?").

The Progress pane opens beside the chat automatically the first time actions appear, without taking the focus or moving
the address. It is also in the session area's **+** menu like other widgets, and can be closed, dragged or moved like any
pane. When there are no actions it says so; when switched off where the session works, it says that too.

## The agent's tool

The session's main conversation gets one progress tool, `sbesselsen__progress__tools__update` (behind code mode, in the
`sbesselsen__progress__tools` namespace). It replaces the session's list with `{ actions }`: each action has `text`,
`status` (`considering`, `planned`, `in_progress`, `done`, `failed`) and an optional `note`. Give an existing
action's `number` to update it; leave `number` out for a new action and the tool assigns the next number. Numbers stay
stable.

A prompt section tells the agent the widget exists, to keep it current as it plans and works, and to use it for any
task with several steps. Both the prompt section and the tool are only there while the progress tool is switched on
where the session works; subagents do not get the tool.

## Switching it on and off

The plugin adds a **Progress** agent-tools setting to each place's Settings (Global, a project, a session), using Pi
Roam's overrides:

- **Global**: open Pi's Settings and switch **Update progress** on or off (or **Agents pick their own tools** for the
  progress tool's own make/config/switch tools).
- **Project**: open the project's Settings. On the inherited **Progress** thing, choose **Disable here** to turn the
  widget and the agent's tool off in that project and its sessions, or **Override here** for a different switch value.
- **Session**: open the session's Settings (a rail row's ⋯ → Settings) and do the same there; a session's override wins
  over its project's and Global's.

When switched off, the pane says it is disabled here, and the agent gets neither the tool nor the instruction to use it.

## Develop

Run these from the repository root (`~/pi-roam-progress`):

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```

The plugin lives in `plugins/progress/`. `npm run test:page` runs the widget in a page of a real browser: it needs
Chrome or Chromium (`CHROMIUM_BIN` names one it doesn't find by itself).
