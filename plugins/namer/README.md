# Session namer

Names a session automatically from its first message with a short, model-written title, so the session is recognizable
in the sidebar right away without the agent having to remember to rename itself.

A session started from the composer is first given the raw text of its first message as its name (Pi Roam's own
naming). This plugin waits for that name to land, asks the conversation's model for a pithy 2–6 word title of the
first message, and renames the session to it. Nothing else changes the name: a session someone named (or a schedule
made) keeps its name, a person's rename always wins, and if the model call fails or answers nothing the raw
first-message name stays.

## How it works

- A worker facet contributes an always-installed extension with a `beforeRequest` hook. On the main conversation's
  first request it reads the first input's said text, and starts the naming in the background (the agent's answer
  never waits for it).
- The naming calls the server object `SessionName`: `waitForName` waits until the session has the first-message name,
  then the plugin calls the conversation's model (its own choice, the session's default, else the first offered chat
  model) for the title, and `rename` renames the session only while its name is still that first-message name.
- The server object is only for a session's own worker; the rename runs as the server, as Pi Roam's own naming does.

## Develop

Run these from the repository root (`~/pi-roam-plugins`):

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```
