## [0.1.0]

### Added

- A schedule kind (`sbesselsen.schedule.schedule`): a prompt, a one-time or cron timing in a time zone, a target
  workspace, and its next run, last run and last error.
- The scheduler on the server: fires due schedules by making a fresh session in the target workspace and sending its
  agent the schedule's prompt, and survives restarts.
- The agents' tools: `make`, `set-enabled`, `run-now`.
- The schedule's view (status, prompt, last run with a link to its session, Pause/Resume, Run now) and its make form,
  in English and German.
