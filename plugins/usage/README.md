# Usage

A live counter of today's model spend in the sidebar, summed across every session, and a small OpenRouter credit box.

## What it adds

- **Today** in the coding rail: a `CodingRailSections` group at the bottom of the sidebar, after Archive, shaped like
  the VS Code plugin's server box — a pink euro sign and **Usage** on the first line, then the cost so far today
  across the whole Pi on the left and the OpenRouter credit on the right. The cost is as live as the cost figure in a
  chat; hover or open it to see the cost by kind (input, output, cache reads, cache writes) and how many sessions
  spent today.
- Each session's worker watches its Durable usage ledger (`pi.usage`) and reports its session's daily total to the
  server as the ledger grows. The server keeps one row per session and sums the rows of the day.
- A session whose worker stopped before the plugin was installed is filled in once from its Durable store on the
  plugin's start, so earlier sessions of the day are included without starting their workers.
- **OpenRouter credit**: a separate small box showing the remaining account credit from OpenRouter's official
  `/credits` route, read through the configured `openrouter` MCP server's `execute` tool once a minute
  (`total_credits - total_usage`).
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
