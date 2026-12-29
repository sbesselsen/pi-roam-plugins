# Schedules

On a schedule, start a fresh session that does something: after 15 minutes, or every Monday at 20:00. A schedule is a
thing of kind `sbesselsen.schedule.schedule` with a prompt and a time; when it fires, the plugin makes a fresh session
in the schedule's target workspace and sends that session's agent the prompt as its first message. The fresh session
doesn't carry the conversation the schedule was asked in, so its context is small and clean.

## Using it

Tell any session what you want, in your own words:

- "In 15 minutes, turn off the lights in the house."
- "Every Monday at 20:00, look for news about security vulnerabilities and create a fresh document for me in project X."

The session's agent makes a schedule with its `make` tool. Each firing starts a new session named after the schedule
(with the date and time of the run), working in the schedule's target workspace: the project's Session defaults give it
its model, folder and shared setting, so a schedule made in a project starts its sessions in the project's folder. Its
first message is the prompt; the transcript shows it as the schedule's message (`<sender kind="plugin"
plugin="sbesselsen.schedule" name="…"/>`).

A schedule lives where it is made: the agent's `make` tool puts it in the session it is called from, and the page's
"+ New" puts it in the place you make it (make it in a project there, and it starts its sessions in that project).
Find schedules with `pi__things__workspace__things({ kind: "sbesselsen__schedule__schedule" })`; open one to see its
status, prompt and last run; remove it with `pi__things__workspace__remove({ thing })` (that is also how to cancel it).
If the session holding a schedule is removed, its schedules go with it.

## Timing

- **Once**: `in` minutes from now, or `at` an ISO 8601 date-time with an offset or `Z` (e.g.
  `2026-01-05T20:00:00+01:00`; in a shell the agent can read the date with `date -Iseconds`). A once schedule is done
  after it fired.
- **Repeating**: a five-field cron expression `minute hour day-of-month month day-of-week`, with `tz`, an IANA time
  zone such as `Europe/Berlin` (left out: the server machine's time zone). Fields take `*`, a number, a range
  `a-b`, a list `a,b,c` and steps `*/n` or `a-b/n`; months take `JAN`-`DEC` and weekdays `SUN`-`SAT`; 0 and 7
  are Sunday. As in Vixie cron, when both day-of-month and day-of-week are restricted, a day matches when either does.
  Examples: `0 20 * * 1` every Monday at 20:00; `*/15 * * * *` every 15 minutes; `30 7 * * 1-5` weekdays at 07:30;
  `0 9 1 * *` the first of every month at 09:00. The next time is computed after each run in the schedule's zone;
  wall-clock times a zone skips (the hour a spring-forward skips) are skipped too.

A paused schedule keeps its next time and doesn't fire; resuming a repeating schedule sets its next run after now (a
once schedule keeps its time and fires at once if that passed). A schedule whose time came while the Pi was off fires
once at the next start. The schedule's state has `nextAt`, `enabled`, `lastRunAt`, `lastSession` (the session the
last run made) and `lastError` (why the last run could not start its session).

## The agent's tools

- `sbesselsen__schedule__schedule__make` — `{ name?, prompt, in? | at? | cron?, tz?, workspace? }`: makes a schedule in
  the session. Exactly one of `in`, `at`, `cron`. `prompt` is all the fresh session sees: say what to do and what
  it needs to know, self-contained. `workspace` is where the fresh sessions are made (from
  `pi__things__workspace__workspaces`), left out the place above the session (a project, or Global); it must hold
  workspaces, not be a session. Answers `{ schedule, nextAt }`.
- `sbesselsen__schedule__schedule__set_enabled` — `{ schedule, enabled }`: pauses or resumes; answers `{ nextAt,
  enabled }`.
- `sbesselsen__schedule__schedule__run_now` — `{ schedule }`: starts the fresh session now, as if it fired; answers
  `{ session, error }`. A repeating schedule keeps its next run; a once schedule is done afterwards.

The tools are installed in every session and work on schedules the agents may manage (Write: Participant of the place a
schedule lives in or comes down to, a session's own agents are its Editors). The page offers the same Pause, Resume and
Run now to people.

## On the page

The kind's view shows a schedule's status (next run, paused or done), its prompt, its last run with a link to the
session it made, and any last error; its make form takes the prompt, once in some minutes or a cron expression with a
time zone. The kind's texts are in English and German.

## Limits

- The prompt is at most 10,000 characters; `in` is 1 to 525,600 minutes (one year).
- Runs are sequential in one loop; a due schedule's fresh session is made and the prompt is placed before the next
  due schedule is handled.
- The fresh session is made as the server (the plugin's source): it gets the target workspace's Session defaults
  (model, folder, shared) and its agents work in that session. Things they make live in that session (in a project,
  its documents include those of its sessions).

## Develop

Run these from the repository root:

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```

`npm run test:page` runs the view in a page of a real browser: it needs Chrome or Chromium (`CHROMIUM_BIN` names one it
doesn't find by itself). The tests that start a server with the plugin (`test/harness.test.ts`, `test/schedule.test.ts`)
run it from a copy in a temporary folder: Pi Roam 1.12's plugin build refuses a copy of a built-in contract (such as the
sessions plugin's, which the scheduler sends through) when the running Pi Roam package lies inside the plugin's own
`node_modules`.
