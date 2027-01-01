# Changelog

## [Unreleased]

- Removed the action bar above the VS Code editor; the start screen and the sidebar box keep the server controls.
- While the editor frame is open, Pi Roam's top ribbon is hidden; a small floating pill with Pi's mark (to Home) and the
  person's name (their settings) sits at the editor's top left. The start and install screens keep the ribbon.

## [0.3.0]

- The Home tile shows only while the reader may use VS Code at the Pi workspace (Use on This device there); anyone
  else gets no tile.

## [0.2.0]

- The VS Code server box at the bottom of the coding rail's sidebar (a `CodingRailSections` body group after Archive):
  while code-server is running, the CPU and memory its process group uses and Stop and Restart buttons; hidden while
  the server is stopped, not installed or installing.
- `VscodeStatus` now carries `cpuPercent` and `memoryBytes`, sampled every two seconds while code-server runs.

## [0.1.0]

- The VS Code app: folder picker and recents, embedded code-server behind Pi Roam's routes and roles, no external port.
- Install code-server from the app, or use an existing install.
- The agents' `show` tool and its chat card: a button that opens the app in a new tab at a folder, file or diff.
