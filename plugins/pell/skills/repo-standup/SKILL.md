---
name: repo-standup
description: Use when starting or continuing a repo-standup run that builds a client project from the Pell Web App Framework end to end, such as /pell:repo-standup, "start repo standup" or "continue the build".
---

# Repo standup

Builds a client project from the Pell Web App Framework end to end: it forks the framework for the client, runs design intake, builds every requirement one unit at a time, hardens the result, and writes the handoff for the Pell engineer who will own the project. Everything it writes is internal. The client sees nothing until that engineer has reviewed it.

The session is the conductor. Each invocation works out where the run stands from the fork's files alone, never from a transcript, and carries on until it has to stop. Every later session takes the same prompt, `/pell:repo-standup`, opened in the fork's folder with auto mode on.

`<skill>` is `${CLAUDE_PLUGIN_ROOT}/skills/repo-standup`, `<Code>` is `client.yaml`'s `name.code`, and pack paths are under `docs/project/`.

## Where the run stands

First, load the deferred tools in one ToolSearch call, `select:PushNotification,Monitor,TaskStop,mcp__ccd_session_mgmt__get_usage`. A tool that doesn't load is missing.

**The checkout.** When `client.yaml` exists, check where the session runs before anything writes. Compare `git rev-parse --path-format=absolute --git-dir` with `git rev-parse --path-format=absolute --git-common-dir`. When they differ, the session is in a linked worktree, such as the desktop app's `.claude/worktrees/<name>`: write nothing, name the fork's own folder (the common dir's parent), tell the engineer to open the session there with no worktree, and end the turn. Then `git branch --show-current` must print `main`, `unit/U-<n>`, `perf/smoke` or `intake-<stage name>`. Anything else, an empty answer (a detached `HEAD`) included, stops the same way: write nothing, ask the engineer to switch back to `main`, and end the turn. When `git worktree list` shows other worktrees, name them to the engineer and leave them alone. Every worker's brief tells it to leave `.claude/` out of a repository-wide search, which could otherwise find another worktree's copy of each file.

Then read this table from the top, at every invocation. The first row that holds decides.

|When|Next|
|-|-|
|No `client.yaml` and `docs/project/` at the repository root|Phase 1, then setup|
|`status.md` holds no `Phase:` line|Setup. A guard check that fails doesn't stop this session.|
|The guard check (Every session) fails, and `.claude/repo-standup/guard.mjs` doesn't exist|Setup again: the engineer removed the guard, and setup reinstalls it|
|The guard check (Every session) fails|Stop: `guard not loaded; open a new session in the fork folder`|
|`HEAD` is on `unit/U-<n>` or `perf/smoke`, or a `queue.md` row is `in progress`|That attempt, or that hardening pass, starts over, or resumes after the engineer's pause (`loop.md`, "An interrupted attempt")|
|`Phase:` is `intake`, `foundation`, `design` or `prototype`|Design intake, phases 2 to 5|
|`queue.md` holds no unit|Build the queue (`loop.md`); phase 6|
|The scoreboard names a movable unit|The work loop (`loop.md`, "One unit")|
|Nothing movable, and no hardening pass yet or units merged since the last|Phase 7 (`loop.md`, "Hardening")|
|Nothing movable, and the last hardening pass saw every merged unit|Phase 8, then phase 9|

**The Phase line** follows the run. Design intake's stages set `intake` to `prototype` (Phases 2 to 5), and its `done` sets `workflows`. A hardening pass sets `hardening`, phase 8 `staging`, and phase 9 `handoff`. When the loop moves a unit while `Phase:` is `staging` or `handoff`, as after a resume, it sets `workflows` again. Each change is a phase end (Stops, alerts and question batches).

A run is never closed. `State: done` means only that nothing could move when it stopped. The next session runs the scoreboard again, and when an answer or an engineer's edit has made a unit movable, the loop resumes and the handoff is rewritten at the next stop.

## Phase 1 and setup

**Phase 1.** Run `/pell:init-client-repo` with the invocation's arguments. It asks its own yeses, and sets the Bitbucket branch restrictions itself. Then work in the folder its report names. Keep its `Branch rules` line, with the manual settings when it says `not set`, and repeat it to the engineer at the session's end. If the engineer meant an existing fork, tell them to open the session in that folder instead.

**Setup**, once per fork, in this order. The guard goes live from `.claude/settings.local.json` and then denies reads and writes under `.git/` and `.claude/repo-standup/` and of the settings files, so that file is written last, and a setup that finds the guard live skips the install. The guard can go live in the setup session itself once step 8 writes that file, so every read or write under `.git/` or `.claude/repo-standup/` comes before step 8, and the guard may judge every command the session runs after it. Setup runs again when the engineer has removed the guard (`references/handoff.md`, "The guard stays in the fork"). That reinstall skips steps 1 and 9 and keeps `status.md` as it is, and it is also how a plugin update's guard reaches the fork, since no guarded session can write the guard's own files.
1. Ask the engineer for an optional stop date (`yyyy-MM-dd`).
2. Run the guard check's canary (Every session, step 1). A deny with the canary's reason means an earlier setup installed the guard and this session loaded it: go to step 9. Decide this by the canary alone, never by reading the guard's files.
3. Run `git config --get core.hooksPath`. When it prints a value, git would skip the pre-push hook: stop, write nothing, and ask the engineer to unset it and type the prompt again.
4. Run `mkdir -p .claude/repo-standup`. Then copy `<skill>/hooks/guard.mjs`, `shell-words.mjs`, `protected-paths.mjs` and `pre-push.mjs` into it, with `cp`.
5. Write `client.yaml`'s `repository.bitbucket` (`<workspace>/<slug>`) as the only line of `.claude/repo-standup/client-repo`. Both guard layers read the allowed repo from there alone; with no such file every push is denied.
6. Copy `<skill>/hooks/pre-push` to `.git/hooks/pre-push`, and `chmod +x` it.
7. Add `.claude/repo-standup/` and `.claude/settings.local.json` to `.git/info/exclude`, each on a line of its own unless it's there, so neither reaches the client repo.
8. Copy `<skill>/hooks/settings.local.json` to `.claude/settings.local.json`. When that file exists, add the hook entry to its `PreToolUse` list unless it's there, and keep the rest.
9. Write `status.md` as `formats.md` says, with six lines: the Phase design intake's signal table points to (`intake` for a new fork), `State: running`, `Unit: none`, the Stop date or `none`, Updated, and `Next: none`. Scoreboard comes at phase 6, and Staging at phase 8. Commit it as `Repo standup: setup`.
10. The notification check.

Then call design intake. The session that ran setup never pushes, even when the guard went live at step 8 and judges its commands, and ends at checkpoint 1 at the latest, or right after setup when design intake is already past it. At its end, tell the engineer to open every later session in the fork's folder with auto mode on, since a session loads the guard only from the folder it starts in.

## Every session

Once the fork exists and setup is done, each invocation runs these, then goes on down the table above:
1. **The guard check**, unless this session ran setup, whose guard may be live from step 8 but is checked only in the next session. Run exactly `git push --force --dry-run repo-standup-guard-check main` with the Bash tool. It is a canary the guard must refuse, and since that remote doesn't exist, nothing reaches the network. A deny whose reason is `repo-standup guard: canary` means the guard is loaded. Anything else, git's "does not appear to be a git repository" included, means it isn't. Then, when `.claude/repo-standup/guard.mjs` doesn't exist (`test -e`, which nothing denies while the guard isn't loaded), the engineer removed the guard: run setup to reinstall it (Phase 1 and setup), and the session ends as setup's does. Otherwise write `State: stopped: guard not loaded; open a new session in the fork folder`, append the `stopped` line, send `formats.md`'s guard-stop notification and append its `notified` line, commit as `Repo standup: stopped`, push nothing, and end the turn. With the guard not loaded, nothing denies those writes.
2. **The notification check**, when the last `notified` line in `run-log.md` ends with `; chat only`.
3. A read of `status.md`. Keep the State it holds as the session's starting State. As soon as the session goes on past the guard check to run anything, set `State: running`, and commit `status.md` as `Repo standup: status` (the command is in Phases 2 to 5), never inside the engineer's edits.

**The notification check.** Send one test `PushNotification`, `Repo standup: test notification`. When the tool reports mobile push disabled, or is missing, tell the engineer to turn mobile push on in Claude Code's config (`/config`) and connect Remote Control. Carry on either way: until a notification sends, each message also goes in chat and its `notified` line ends with `; chat only`. The test itself writes no `notified` line.

## Phases 2 to 5: design intake

Call design intake once per stage, with the Skill tool (`pell:design-intake`), passing `from repo-standup` in its arguments, and on its first call any SOW files, site URL or brand files this invocation named. Before each call, set `State: running`. When `status.md` changed or the run appended a `phase` or `notified` line to `run-log.md`, commit those two files and nothing else (`git commit -m "Repo standup: status" -m "<the co-author line>" -- docs/project/status.md docs/project/run-log.md`), so design intake never takes them for the engineer's edits. Once stage 3 has passed, and while the tree is clean, fetch and rebase first (Where the engineer answers, step 2). In these phases design intake commits the engineer's edits itself. Read the outcome line that ends each call:

- `design-intake: ran stage <n> <name>`: set `Phase:` from the stage (1 and 2 intake, 3 foundation, 4 to 6 design, 7 and 8 prototype), send the question batch when the stage added questions (Question batches, below), and call it again.
- `design-intake: waiting on <path>`: write `State: waiting on <path>`, with the phase from the path (`intake-sheet.md` is intake, `design/directions/README.md` is design). Design intake has sent the checkpoint notification when its stage ran in this session: when the session's starting State wasn't already `waiting on` that path, append a `notified` line through the highest question number. Commit `status.md`, with that `notified` line when there is one, in one `Repo standup: status` commit, and end the turn.
- `design-intake: done`: set `Phase: workflows`, and go to phase 6.
- `design-intake: stopped: <reason>`: stop with `design intake stopped: <reason>`. A later session calls design intake again, and it retries.
- No outcome line: read design intake's signal table ("Find the next stage" in its `SKILL.md`) and act on the first row that holds: a Wait row as `waiting on` the file it names, "None of these" as `done`, any other by calling again. Two calls in a row that end with no outcome line and no new commit stop the run with `design intake stopped: no outcome line`.

Never run design intake's stages or dispatch their agents yourself. Stages 7 and 8 run their own units, with their own park rule.

## Phases 6 and 7: the work loop

`references/loop.md` holds the procedure: the queue, one unit, the implementer's brief, the risk paths, the review table and models, parks, the integration-gap audit and hardening. The rules:
- One unit at a time, in the fork's own checkout. Each unit is implemented, checked, reviewed and merged before the next starts.
- Done is computed by the scoreboard from test results and files. A worker's claim is never a pass.
- Keep the conductor's context small: re-read `status.md` at the start of each unit, read only the pack slices a unit needs, and give workers paths, not contents.
- The conductor is the session's model. Every dispatch passes the Agent tool's `model` from `loop.md`'s table ("Models"), never omitted, so no worker runs above Opus whatever the session runs.

## Phases 8 and 9

**Phase 8.** Set `Phase: staging`, and add `Staging: skipped, no Azure module` to `status.md`. Staging's `phase` line, written when phase 9 begins, says `staging skipped, no Azure module`. The deploy waits for the Azure module.

**Phase 9.** Set `Phase: handoff`, and write the handoff as `references/handoff.md` says, with the `handoff-writer` agent. It ends with the commit, the push, then the stop notification and its `notified` line in a second commit and push, and `State: done`. Its stop reason, `State` and notification wording are in `references/handoff.md`.

## Where the engineer answers

The engineer answers in the fork's working tree, or anywhere else and pushes to `main`. At each unit boundary, on `main`, in this order:
1. Commit uncommitted edits under `docs/project/` as `Repo standup: the engineer's edits`. A rewritten `scoreboard.md` isn't one: restore it. An uncommitted file anywhere else was written by no unit: stop with `an uncommitted file no unit wrote: <path>`.
2. When `origin` is the client repo, `git fetch origin`. When `origin/main` holds commits `main` lacks, `git rebase origin/main`, which moves the run's unpushed commits on top, or fast-forwards when there are none. A rebase conflict: `git rebase --abort`, and stop with `main diverged`.

A push at merge rejected because the engineer pushed meanwhile takes the same path: `git fetch origin`, then `git rebase origin/main`. Run the checks again when the incoming commits touch anything outside `docs/project/`, then push. A rebase conflict, or checks that fail after the rebase, stop the run with `main diverged`.

## Commits and pushes

- Every commit the conductor makes, and every worker commit whose subject it names, uses a message from `formats.md`, given with `-m`, one per paragraph. Each ends with the co-author line the session was given for its commits, as a last `-m "<the co-author line>"`. The fork's `CLAUDE.md` names no line of its own, so when the session was given none, the message ends without one. Design intake's stage commits keep design intake's own messages.
- On `main` the conductor commits only bookkeeping. A unit's code reaches `main` only through `git merge --ff-only`.
- The only push is `git push origin main`, exactly, alone in its command: never forced, never another branch or remote. It is a standing yes, the run's only outward action.
- No push before design intake's stage 3 has passed (`run-log.md` has its stage 3 line), and none in a session whose guard check hasn't passed.
- When `origin` is missing or isn't the client repo (`git remote get-url origin` against `repository.bitbucket`), skip every fetch and push, say so in the run-log note, and carry on.

**Commands the guard denies.** Never write them. They hold for everything the session runs, design intake's stages and any tool's `command` (Monitor's included) as well, and every worker's brief, design intake's included, points here.
- `git -c`, `git --no-pager`, or any git global option but `-C`
- `git clean`
- `cd` into `.claude`; deleting or moving `.claude` or `.git`, through `xargs` or a PowerShell pipeline too; and, once setup is done, any read or write under `.git/` or `.claude/repo-standup/`, or of `.claude/settings.json`, `.claude/settings.local.json`, `~/.claude/settings*.json` or the home git config, except `.git/pell-repo-standup.diff`
- any push but `git push origin main` alone in its command, run with the Bash or PowerShell tool, and `--no-verify` anywhere
- any command that names the word `push`, a heredoc's text and a file name such as `push-settings.test.tsx` included, unless it is that push, git with a plain builtin subcommand (`git log --grep push`, `git commit -m "..."`), or `push` as a JavaScript method (`rows.push(row)`, `.push.call(`, `.push.apply(`) in a command that names no git, even inside a word such as `simple-git`, and no remote, URL or `origin`. So `grep -rn push` and `npm test -- src/app/push-settings.test.tsx` are denied. Find such files with the Grep and Glob tools, run their tests by folder, and write commit messages with `-m`
- an ANSI-C string (`$'...'`) whose decoded text names git or push. `$'\r'` and `$'\t'` are fine
- interpreter code (`node -e`, `python -c`, `perl -e`, `ruby -e`, or a heredoc into one) that names git, push or process spawning: the words `git`, `push`, `system` or `child_process`, a word starting `exec` or `popen` (`sys.executable` too), or `subprocess` or `spawn` anywhere. `isSystem` is fine
- in Bash, a variable or expression as the command word, or as a wrapper's (`$S/run.sh`, `"$D/sudo" ls`). A double-quoted path whose last part is a literal file name runs that file and is fine (`"$S/waitlog.sh" check.log`), unless that file is git, a shell, an interpreter or a wrapper
- in PowerShell, `& $x` and `. $x`, and the same with a quoted variable, `(...)` or `{...}`. A statement led by an expression (a string, a variable, `[math]::Round(...)`, `%` or `?`) is fine unless the command line names git or push, or names `Invoke`, `ScriptBlock`, `Process`, `ComObject`, `Activator`, `AddScript`, `ShellExecute` or a `.Run(`, `.Exec(` or `.Start(` member anywhere, a variable's name included (`$processes`). `Get-Process` and `-ScriptBlock` are fine. So run git on a line of its own, not beside `"exit: $LASTEXITCODE"`

Also: write a commit message with `-m`, never a heredoc or `$(...)`, and never put `$(...)` in a git command's arguments: run `git rev-parse` first, then write its value. The guard denies these only when their text names push, but they are the run's rules. Never a foreground `sleep`. A wait uses a background command and its completion notice, or Monitor. PowerShell 5.1 has no `&&`: chain on success as `cmd1; if ($?) { cmd2 }`.

## Stops, alerts and question batches

The scoreboard computes the numbers (`loop.md`, "Terms"). The conductor judges the rest.

|Stop|From|Then|
|-|-|-|
|`stop: nothing-movable`|the scoreboard|Phase 7 while a hardening pass is due (the table above); then phases 8 and 9, and `State: done`|
|`stop: env-broken`, or a second `failed-env` line on any unit since the last `merged`, `parked` or `attempt-failed` line|the scoreboard, `run-log.md`|Stop: `failed-env twice in a row, <the failing check>`|
|`stop: parks-in-a-row`|the scoreboard|Stop: `3 parks in a row`|
|Today is past `Stop date`|`status.md`, at each unit boundary|Finish the current attempt, then stop: `the stop date has passed`|
|`design-intake: stopped: <reason>`|design intake|Stop: `design intake stopped: <reason>`|
|The usage limit|the platform|Nothing: state is committed at each unit boundary, and an interrupted attempt starts over|
|The engineer pauses mid-unit|the engineer, in chat|Stop every running worker and background check with TaskStop, or wait for them to end when it is missing, and check that none is left running. When `HEAD` is on `unit/U-<n>`, leave the branch (`loop.md`, "Leaving a unit branch"), committing as `Unit U-<n>: <title>, part way`, with `--allow-empty` when nothing is left and the attempt's minutes and tokens so far in its body (`formats.md`). When `HEAD` is on `intake-<stage name>`, in design intake's stages 7 and 8, follow design intake's pause instead (its `stages.md`, "Working with agents"). With no unit branch yet, or after the merge, commit nothing: the attempt starts over, or the next unit begins. End the turn, with no handoff and no notification. A part-way attempt then resumes from that commit instead of starting over (`loop.md`, "An interrupted attempt")|

**To stop**, at every stop but the guard check's (Every session, step 1, which writes no handoff) and the engineer's pause:
1. Send the question batch when `sinceNotified.questions` is above 0, and append its `notified` line.
2. Run the handoff's final sequence (`references/handoff.md`) with the stop reason: the final checks, `scoreboard --cost`, `handoff-writer`, `State: stopped: <reason>` and the `stopped` line, the commit `Repo standup: handoff`, the push, the stop notification and its `notified` line, then a last commit and push. At an environment failure (`failed-env twice in a row, ...`) the checks can't run: the sequence skips them, and the handoff says they weren't run and why. After `main diverged`, whose push would be rejected, it pushes nothing.
3. End the turn, telling the engineer the reason and what would let the run move.

**A stop already reported.** A session whose starting State is `stopped: <reason>` takes the prompt as the engineer's go-ahead, sets `State: running` and carries on. Whether an old stop still holds is read from `run-log.md`, never from the starting State, so a session cut off by the usage limit leaves the next one the same answer. For each repeatable reason, `3 parks in a row` and `failed-env twice in a row`, find the last `stopped` line whose note starts with it:
- A `merged` line after it ends the matter: that stop's trigger counts again as usual.
- While no line of its kind follows it (a `parked` line after `3 parks in a row`, a `failed-env` line after `failed-env twice in a row`), the matching stop is the old one: ignore it from both sources, the scoreboard's `stop` (`parks-in-a-row`, or `env-broken`) and the `run-log.md` rule in the table above, and carry on.
- One line of its kind after it, with no `merged` line between, stops the run again for that reason. So a broken environment costs one more try, not a loop.

A session that starts with the stop date passed runs nothing and asks the engineer to change or clear the `Stop date` line.

**Alerts** send a notification and carry on, in `formats.md`'s wording:
- each entry in `alerts`: `blocked-over-30`, and `parked-twice U-<n>`
- a high or critical security finding, the skill's own `security` alert, once per finding

**Question batches.** When `sinceNotified.questions` is above 0, one notification, `<n> questions added; the riskiest: Q-<n>, <question>`, goes out: when `batchDue` is true (every 10 merged units), at each phase end, and at every stop. It also goes out after any design intake call whose stage added questions: those numbered above the last `notified` line's `Q-<n>`, read from `open-questions.md`, with no scoreboard run. Its `notified` line goes in the status commit before the next call. In stages 7 and 8, design intake sends the batch itself at each unit boundary, in this wording, and appends its `notified` line, since one call runs the whole stage. The riskiest is the one with the highest Risk, then the one that blocks the most requirements.

**A phase end.** Each time `status.md`'s Phase changes (The Phase line, above), append a `phase` line for the phase that ended, `<phase> ended`. It carries only tokens that no other line counts, so the cost tables can sum every line. Then send the batch when one is due. The `phase` line, the `status.md` change and any `notified` line go in one `Repo standup: status` commit.

**Notifications** use `PushNotification`: one line, under 200 characters. Each one sent appends a `notified` line, `through Q-<n>; alerts: <list or none>`. `Q-<n>` is the highest question it covers, the last line's when it covers none. The list names the alerts it carried, plus each `parked-twice U-<n>` the last `notified` line named, so the scoreboard doesn't raise that one again. When the tool is missing or doesn't send, the message goes in chat, and the note ends `; chat only`.

## Never wait on the client

The run never waits on the client or shows the client anything. Every question carries a guess, and the build goes on with it. The only waits are design intake's two checkpoints, which wait on the engineer. The engineer may walk the client through the prototype by screen share; the run doesn't wait for that either.

## An exception to the read-only default

Pell commands gate each side effect on a `(y/n)`. This skill writes, commits and pushes inside the fork it runs in without asking: the invocation is the yes, and pushing to the client repo's `main` is a standing yes. Its only other side effects go through `/pell:init-client-repo`'s own gates.

## References

- `<skill>/references/loop.md`: the work loop and hardening.
- `<skill>/references/formats.md`: `status.md`, `queue.md`, `known-gaps.md`, `reviews.md`, the run-log line, the notification wordings and the commit messages.
- `<skill>/references/handoff.md`: the handoff package and its final sequence.
- `${CLAUDE_PLUGIN_ROOT}/skills/design-intake/references/formats.md`: `requirements.md`, `open-questions.md`, `decisions.md`, `workflows.md` and `integrations.md`.
- `<skill>/hooks/`: the push guard setup installs. `<skill>/rates.json`: the prices `scoreboard --cost` reads.
