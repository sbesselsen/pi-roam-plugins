# VS Code

A browser-based VS Code server on This device, behind Pi Roam's sign-in, roles and sharing, with no external port open.

## What it adds

- **The VS Code app** (`sbesselsen.vscode.app`, on Home and in Switch app): pick a folder on This device and open
  code-server in a frame of Pi's own origin, at that folder. While the editor frame is open, Pi Roam's top ribbon is
  hidden and a small pill floats at the editor's top left: Pi's mark (a link to Home) and the person's name (their
  settings); the start and install screens keep the ribbon. A path can also be in the address: the app's piece is
  `~open/<encoded folder, file/diff>`; recents and the folder picker are the nicer way. The frame is reloaded when the
  folder or file changes; the app opens at any workspace, and the permission is the machine rule there (Use on This
  device: an Editor role at that place).
- **Install code-server from the app**: when no code-server is found (on `PATH`, `~/.local/bin`, `/usr/local/bin`,
  `/opt/homebrew/bin`, `$CODE_SERVER`/`$PI_VSCODE_SERVER`, or our own install), the app offers **Install code-server**.
  It downloads the latest Coder code-server release for this machine into `~/.local/share/pi-vscode/code-server` and
  leaves it there; installing it yourself (apt, npm, brew, a tarball) works too. Its user data and extensions use
  code-server's normal places (`~/.local/share/code-server`, `~/.config/code-server`), so settings and extensions
  persist on the VM and can also be managed from a terminal (`code-server --install-extension …`).
- **The agents' `show` tool and its chat card**: the agent gives a **Open in VS Code** button in the chat; pressing it
  opens the app in a new tab at a folder, a file at a line, or a diff of two files. Nothing opens in the session's
  sidebar.
- **The VS Code server box at the bottom of the sidebar**: a `CodingRailSections` group after Archive in the coding
  rail, shown while code-server is running: the CPU and memory its process group is using, and **Stop** and
  **Restart** buttons. While it is stopped, not installed or installing it draws nothing; the app has Start and
  Install.

## Rules

- **No external port**: code-server binds to a free port on `127.0.0.1` only. The browser talks to Pi Roam's own HTTP
  and WebSocket routes (`/x/sbesselsen.vscode/...`), which proxy to that loopback port.
- **Authenticated by Pi Roam**: the routes take one-time entry tokens issued by the `Vscode` object, which is admitted
  only for a person with Use on This device at the place (Editor there); the gateway cookie is HttpOnly, scoped to that
  workspace's proxy path, and access is rechecked while it lives (every request, at most a second cached, and every two
  seconds on a WebSocket). Losing the role ends access.
- **What Use means**: code-server runs as Pi's OS user on This device, with its files and a terminal. Give Use only to
  people you would let use This device's terminals and files here. To share it, share the place as Editor (or make the
  person Editor at Global), the same as This device's machine rule.
- **Persistence**: extensions, settings and the installed binary live outside the Pi's data folder and survive
  updates/restarts. The running code-server process starts lazily on first use and stays running until stopped: the
  start screen has **Stop server**, **Restart server** / **Start server** controls (the sidebar box has Stop and
  Restart while running); the process also stops on an apply or server stop, and a stale
  process left by a crash is stopped on the next start. The next use starts it again. CPU (percent of one core) and
  resident memory are sampled every two seconds from the process group's `/proc` entries on Linux (or `ps` on macOS).

## For agents

`sbesselsen__vscode__preview__show`: give the person an **Open in VS Code** button in the chat. Give `folder` (a folder
on This device, full path or `~/…`; left out, the conversation's working folder) and optionally `file` (with optional
`line`, `column`) or both `primary` and `secondary` for a diff; without either, the folder opens. Paths may be relative
to the folder. Pressing the card opens the app in a new tab. Answers `{ folder, file, line, column, primary,
secondary }`.

## Settings

Nothing to configure in Pi itself. To point at a specific code-server binary, set `PI_VSCODE_SERVER` or `CODE_SERVER`
in the server's environment.
