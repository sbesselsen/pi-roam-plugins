# Usage

A live counter of today's model spend in the sidebar, summed across every session, and a small OpenRouter credit box.

## What it adds

- **Today** in the coding rail: the cost so far today across the whole Pi, as live as the cost figure in a chat. Hover
  or open it to see the cost by kind (input, output, cache reads, cache writes) and how many sessions spent today.
- Each session's worker watches its Durable usage ledger (`pi.usage`) and reports its session's daily total to the
  server as the ledger grows. The server keeps one row per session and sums the rows of the day.
- A session whose worker stopped before the plugin was installed is filled in once from its Durable store on the
  plugin's start, so earlier sessions of the day are included without starting their workers.
- **OpenRouter credit**: a separate small box showing the remaining account credit from OpenRouter's official
  `/credits` route, read through the configured `openrouter` MCP server's `execute` tool once a minute
  (`total_credits - total_usage`).
- **The VS Code server box**: the same foot draws the VS Code plugin's `VscodeRailBox` above its buttons when that
  plugin is on, so its server status, CPU/memory and Start/Stop/Restart controls sit at the bottom of the sidebar too.
- The day is the local calendar day of the Pi's machine; the row re-holds at the reader's midnight.

Owners only: anyone else gets no counters (the server refuses the objects).

## Develop

Run these from the repository root:

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```
