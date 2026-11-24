# Repo standup and design intake: fixes from the real-SOW trial — Design spec

**Status:** draft for review. Branch `trial-fixes`, cut from `main` at 0aa323d (plugin 0.27.0). Ships as 0.28.0.

## Why

The real-SOW trial ran design intake stages 1 to 6 and 3 of stage 7's 39 units, then logged what went wrong. Three things stand out:

- **Cost.** Stage 7 as written needs about 30M worker tokens, 48 hours of running, some 18 five-hour windows and four weekly limits. Nothing sized it or told the engineer. Units grew to seven screens through chained stubs, every unit's brief was rebuilt by hand, and a compaction dropped what earlier units had learned.
- **The guard refused ordinary commands**: the word `push` in JavaScript, a quoted variable holding a script's path, `$'\r'`, `"isSystem"` in Python, PowerShell expressions.
- **The session wasn't in the fork's own checkout.** The desktop app opened the first session in a git worktree under `.claude/worktrees/`. Setup would have written the guard into the wrong place and every commit onto the wrong branch.

Plus smaller defects in the skills' text: contradictions, missing steps, and rules that made agents guess.

## Goals

- A long stage is sized before it starts, from measured rates, and the engineer knows the cost.
- No worker runs above Opus.
- A stage's running state (figures, lessons, briefs) survives a compaction, a usage-limit stop and a new session.
- Each check runs once per tree it can say something new about.
- The guard stops refusing the ordinary commands the trial hit, without widening what it lets through for a push.
- A session in the wrong checkout stops before it writes anything.

## Non-goals

- The generator's link gaps and a supported way to extend a generated page. Stage 7's "never eject or add to a generated page" rule (`stages.md:310`) stays as it is until the framework has the mechanism.
- Framework defects: Vitest's partial result files, `DataTable`'s fixed loading label, the scoreboard's model words, the harness's speed, the scaffolder's checks.
- The app's own behavior: the `update_plan` hook in subagents, the Bash tool's heredoc and removal checks, `TaskStop`, background time limits.

## Decisions

**Where a stage's running state lives (Claude's call).** Three ways were weighed:
- **A. Committed files in the fork, `docs/project/stage-<n>/`.** Durable across compaction, sessions and machines; the engineer can read what agents were told; costs one small bookkeeping write per unit, which the next unit's "work so far" commit picks up. **Picked.**
- B. The session's scratchpad or notes folder, as the trial did by hand. Lost when cleared; invisible to a session on another machine.
- C. New per-unit lines in `run-log.md`. The scaffolder parses that file for the cost report, so new line kinds risk its reader, a framework change.

**Models are named per dispatch (Claude's call).** Each dispatch passes the Agent tool's `model`, as the work loop already does (`loop.md`, "Models"). Agent frontmatter stays `model: inherit`. This works for the general-purpose stand-ins a trial dispatches, and leaves the `conductor-*` agents' other users (`coordinate-agents`) alone. Every design intake worker runs on `opus`. The conductor stays on the session's model.

**The go-ahead before a long stage: OPEN, Brandon's call.** See 1.5.

## 1. Cost and sizing

### 1.1 The stage folder

Stages 7 and 8 keep `docs/project/stage-<n>/`. Phase 6 needs none: its unit lines in `run-log.md` already hold each unit's figures.
- `implementer-brief.md` and, for stage 7, `steward-brief.md`: written once, at the stage's first unit, from `stages.md` (1.2).
- `notes.md`: the stage's running record (1.3, 1.4).

They are written on `main` between units, so the next unit's `Design intake stage <n>: <name>, work so far` commit carries them, and the stage's own commit at its end. An uncommitted change to them while a stage is in progress is that stage's work (design intake's "Before a stage", step 4), so nothing new is needed for a stop between units.

### 1.2 Shared briefs, written once

`stages.md` "Working with agents" lists what an implementer's brief holds. Today the skill assembles it per unit, 39 times. Instead the skill writes it once as `implementer-brief.md` and each dispatch is short: the plugin root's path, the brief's path, the unit (its rows, expected tip, commit subject, what the unit is told to fix or finish), and the model. The brief holds the role file to act as, where it works and the branch, the references, the stage's rules, the unit's checks, the commit, the guard's denied commands (pointing at `SKILL.md`'s list), how to wait on a long check, and the report's shape. It names no machine path: the dispatch gives the plugin root. The steward's brief is the same for the design review. The brief's report shape replaces the role file's where they differ, and says so.

### 1.3 What earlier units left

`implementer-brief.md` ends with a section, "What earlier units left you", that the skill adds to after each unit merges: one line per thing a later unit would otherwise rediscover, taken from the unit's report (a framework gotcha and its workaround, a file layout the units set, an example file to copy). It dedupes, and keeps the section short by replacing a line rather than adding a near-copy. `steward-brief.md` has the same section for review rulings (a finding whose only fix is a shared pattern's option is `outside`, see 4.7).

### 1.4 Running figures

`notes.md` holds one block per closed unit: its worker tokens by agent, minutes, failed rounds, flakes, questions added, `decisions.md` lines, seams, steward findings that flagged nothing, framework defects, and the usage readings (1.5). It also records each wait (a stop on the usage limit, an engineer's pause, a wait for the engineer) with its start and end. At the stage's end the run-log line and its note are written from it.

Two rules change with it (`SKILL.md` "Log", `formats.md` "run-log.md line"):
- **Minutes** run from the start commit to the line, less the waits `notes.md` records, and the note names each wait. A stage that resumes in a new session or after a stop counts the gap since `notes.md`'s last entry as a wait. Stages 1 to 6 have no notes file; their waits (a checkpoint answer in the same stage, a pause the engineer asked for) are named in the note and taken out the same way.
- **The skill's own token share** is the sum of the context's growth between readings of `get_usage`'s `context.tokensUsed`, taken at the stage's start and at each unit boundary. A reading lower than the last is a compaction: the next interval counts from it. The note says the share is an estimate when a compaction fell inside the stage.

### 1.5 Sizing a long stage

Before stage 7's first unit, stage 8's first unit, and phase 6's first unit (`loop.md`, "Building the queue"), the conductor estimates the stage and tells the engineer:
- **Units**, from the inventory under the unit rule (1.7), or the workflows, or the queue.
- **Per-unit rates**: the averages of the units this stage has closed, from `notes.md` (phase 6: its `merged` unit lines); before any has closed, the seed rates in `stages.md` (stage 7, from the trial: about 800k worker tokens and 80 minutes for a one-screen unit, plus 100k and 15 minutes for each further screen; stage 8 and phase 6 seeds marked as guesses until measured).
- **Limits**: `get_usage`'s `plan.windows` gives the five-hour and weekly percentages and reset times. The points a unit costs are measured from the readings before and after each unit, so the first estimate gives tokens and hours only, and each later one gives five-hour windows and the share of the weekly limit too.

The estimate goes in `notes.md` (phase 6: the `queue` line's note) and in chat, and as a notification under `from repo-standup`. After the first unit closes, the conductor estimates again and tells the engineer again when the total moved by more than a quarter.

**OPEN (Brandon): does the stage wait for a yes?** Options:
- **A. Tell and go on.** The run never waits outside its two checkpoints; the engineer stops the session if the cost is wrong.
- **B. Wait only when the estimate runs past the weekly limit's reset** (more points than the weekly limit has left). `notes.md` then says `Go-ahead: waiting`, the run ends its turn as at a checkpoint (`design-intake: waiting on docs/project/stage-<n>/notes.md`), and the engineer changes it to `Go-ahead: yes` or answers in chat. Phase 6 does the same with a `Go-ahead:` line in `status.md`. In the trial this would have waited at stage 7, as the conductor did by hand. **Recommended.**
- C. Always wait before a long stage.

### 1.6 Models

Design intake's "Working with agents" gets a models table: `intake-analyst`, `design-director`, `conductor-implementer` and `conductor-design-steward` run on `opus`, passed as the Agent tool's `model` on every dispatch, revisions and continuations included. `repo-standup/SKILL.md` "Phases 6 and 7" says the same holds for every worker: never omit `model`, so no worker runs above Opus whatever the session runs. `formats.md`'s tokens-by-model split puts the conductor's share under `opus` when the session runs a model the split has no word for (the cost report already prices unowned tokens at Opus's rate).

### 1.7 A unit's size

A stage 7 unit is its first `planned` row plus each later row that shares a `stub to write` with that first row directly, up to three rows, in the inventory's order. Sharing no longer chains. A row left out runs in a later unit, where the stubs an earlier unit wrote are `stub` and join nothing.

### 1.8 Checks

- **A revision**, after a design review or a failed round, runs only the checks its change can affect before it commits: a change only under `<Code>.React/` runs the React chain and the screenshots; one that touches C# runs the build, the unit and integration tests and `check:api` too. The skill then runs all six once, as now.
- **No second run on the same tree.** After a fast-forward merge, `main`'s tree is the tree whose checks just passed. Stage 3's step 5 and stages 7 and 8's "checks once more at the stage's end" run only the checks the unit's checks left out (end to end and `generate --check`) when `main`'s tree equals the last checked commit's tree.
- **A narrowed rerun** (`-g`, one file) made while fixing doesn't count toward "the third failed run"; only a full run of the check does. The stage still ends on a full passing run.
- **The stage's own stale Storybook snapshots** don't count as a failed run: after a spec fix that follows the first `npm test`, run `npm test -- -u` at once. A stage's own untracked baselines that a fix made stale are deleted (listed by `git ls-files --others`, never `git clean`) and written again with `--update-snapshots=missing`.

### 1.9 The design review reads less

Stage 7's steward reads every unit capture in light, and each screen's default state in dark, mobile and print, plus the touch state in mobile where there is one; it opens another mode of a state only when the light capture raises a doubt, and its report names what it didn't open. Its cohesion captures are `home-default` and the main entity's generated list when the page group has none of its own.

### 1.10 Agents and interruptions

- **A revision goes to a new implementer** with the shared brief, the flagged findings and the branch's tip, never to the agent that built the unit, whose context is the unit's whole history.
- **An agent that ends without a report** (the usage limit, an error) leaves its tree as it is. When the limit resets, the skill continues that agent once with a message naming what the tree holds; when it can't be continued, a new implementer starts from the tree and keeps or replaces what it finds. It is no failed round.
- **An engineer's pause mid-unit**: commit the unit's tree on its branch as `<the unit's subject>, part way`, `git switch main`, and record the pause in `notes.md`. On resume, a branch whose tip ends `, part way` is switched to without `-C`, and a new implementer finishes the unit from that commit. `repo-standup/SKILL.md`'s stop table gains the row.

### 1.11 Smaller cost fixes

- Stage 5: a flagged direction's revision reruns the harness for that direction's theme only.
- A bulk first baseline write (stage 3's hundreds) reads every failing capture and one capture per page pattern per mode, not every image.
- Stage 5's director copies the gate's `manifest.json` and `fingerprint.json` before any rerun, so the skill can check the gate after it.

## 2. The guard

Its threat model stays as specced (repo-standup design spec, "The push guard"): aimed at an agent's mistakes and plausible workarounds, not an adversary, with the git `pre-push` hook as the second layer. The allowed push shape doesn't change. Each fix comes with tests, and all existing tests stay green.

|#|Refused today|Fix|
|-|-|-|
|G1|`$'\r'` anywhere in a command that names git (stages 2 and 6)|The Bash lexer decodes ANSI-C strings into the word's value, as Bash does. Only one that decodes to text naming git or push is denied (fatal). A decoded value that names a protected path is caught by the path checks, which today see the undecoded text.|
|G2|Python naming `"isSystem"` (stage 3)|The interpreter-code rule matches whole words (`system`, `exec...`, `spawn...`, `subprocess`, `child_process`, `popen`, `git`, `push`), not substrings.|
|G3|`node -e` or a heredoc whose JavaScript calls `arr.push(...)` (stages 6 and 7)|For a program other than git, `push` as a method call (`.push(`, `.push.call(`, `.push.apply(`) doesn't count as naming push when the command names no `git` anywhere, even inside a word, so a git library's `.push(` is still refused.|
|G4|A `node -e` one-liner with a regular expression or an index (stage 7)|An interpreter's code string (`node -e`, `python -c`, `perl -e`, `ruby -e`) gets the literal protected-path checks only, not the glob check: no shell expands it.|
|G5|`"$S/waitlog.sh" ...` as the command word (stage 6)|In Bash, a double-quoted word whose last path component is literal runs that file, as `bash <path>` does, and is allowed unless that component is git, a shell, an interpreter or a wrapper. Unquoted, it stays denied: word splitting can turn it into any command.|
|G6|PowerShell statements led by an expression: `"exit: $LASTEXITCODE"`, `$s.CounterSamples \| ...`, `[math]::Round($_.X, 1)`, `% { ... }` (stages 4 and 5)|PowerShell evaluates a variable, member access, string or type literal at the start of a statement; only `&`, `.`, `iex` and `.Invoke(` run code. A statement led by one is allowed unless the command line names git or push, or names `Invoke`, `ScriptBlock` or `Process`. `%` and `?` alone are ForEach-Object and Where-Object. Dot-sourcing a variable (`. $x`) is denied like `& $x`, which today it isn't.|
|G7|Not refused, broken: the `pre-push` hook resolves `pre-push.mjs`, and `pre-push.mjs` the pinned client repo, from `--show-toplevel`|Both resolve from the main worktree, the parent of `git rev-parse --path-format=absolute --git-common-dir`, so a push from any checkout of the fork runs the one installed hook.|

`SKILL.md`'s "Commands the guard denies" is rewritten to match, adds the interpreter-code rule it never named, and is the list every worker's brief points at. `SKILL.md` also says the guard can go live in the setup session itself once step 8 writes the settings file (the trial saw it), so setup does everything that reads `.git/` or `.claude/repo-standup/` before step 8.

## 3. The session's checkout

- **Before anything writes**, both skills check where the session runs, once `client.yaml` exists: `git rev-parse --path-format=absolute --git-dir` against `--git-common-dir`. When they differ, the session is in a linked worktree, such as the desktop app's `.claude/worktrees/<name>`. It writes nothing, names the fork's own folder (the common dir's parent), tells the engineer to open the session there with no worktree, and ends the turn. `repo-standup` puts this before its "Where the run stands" table; design intake in "Before a stage", step 1.
- **The branch.** `git branch --show-current` must be `main`, or a branch the run made (`unit/U-<n>`, `perf/smoke`, `intake-<stage>`). Anything else, a detached `HEAD` included, stops the same way.
- **Other worktrees** of the fork (`git worktree list`) are named to the engineer and left alone, and an agent's repository-wide search leaves out `.claude/`.
- The `pre-push` fix is G7.

## 4. Other skill fixes

Each is a sentence or two in the file the gap log names. The hand-off ties each to its gap-log entries.

**4.1 repo-standup setup and status**
- Setup step 4 makes `.claude/repo-standup/` first (`mkdir -p`).
- Step 9 names `status.md`'s lines at setup: Phase, State, Unit, Stop date, Updated, Next. Scoreboard and Staging come later. `formats.md` says `status.md` keeps the fork tool's description line under its title.
- A checkpoint's `State: waiting on` and its `notified` line, and a phase end's `phase` line with its `status.md` change, go in one `Repo standup: status` commit, which `formats.md`'s commit table allows.

**4.2 Questions reach the engineer while a stage runs**
- `repo-standup` sends the question batch after any design intake call whose stage added questions, not only at a phase end.
- Under `from repo-standup`, stages 7 and 8 send the batch at a unit boundary when questions were added since the last `notified` line, in `repo-standup`'s wording, and append its `notified` line, since one call runs the whole stage. The count comes from `open-questions.md` against the last `notified` line, with no scoreboard run.

**4.3 Design intake, every stage**
- Stage commits end with the session's co-author line as a last `-m`; the subject is unchanged, so the `--grep` lookups still match.
- `formats.md` lists every stage word (`sources`, `extract`, `generate`, `brief`, `directions`, `lock`, `prototype`, `acceptance`).
- The framework-defect rule (Terms) is bounded: a spec change may change examples, limits, columns, sorts, sample counts and names no reader sees. One that changes what the engineer approved (renames a status, makes a required link optional, adds a field, widens `deletable`) is allowed only with the pack carried along (`workflows.md`, the glossary) by the skill, a `decisions.md` line, and a line in the stage's chat message and notification, "changes to the approved model". An implementer never changes a spec; it stops and reports.
- A later stage whose work changes what an open question's guess says the app does rewrites that guess, with a `decisions.md` line.
- Terms: `-g` takes a regular expression, so several routes are one run (`-g "a|b"`); light, dark and mobile captures show the first screen only, and print shows the whole page.

**4.4 Stages 2 and 3**
- Stage 2's "Passes when" adds a format check the skill runs: `scoreboard --json` (it exits 1 with `<file>:<line>` on a bad row), then `git restore docs/project/scoreboard.md`. The analyst never runs it.
- `intake-analyst` checks each grant against what the SOW limits (a field only some roles may read, a status after which a record must not change) and names each gap on the sheet's existing "Where the SOW and the framework disagree" table. The trial's four security findings reached checkpoint 1 unflagged.
- Stage 3's corrections diff leaves out `status.md` and `run-log.md`, the orchestrator's bookkeeping.
- Stage 3 runs `npm ci` in `<Code>.React/` when `node_modules` is missing, before `generate`.
- Step 4 says the implementer rewrites and reads the home's baselines inside its commit.

**4.5 Stages 4 and 5**
- Stage 4's Writes add `sources/originals/site/<host>/`.
- Stage 4 names the main persona, the one the home serves first, in the brief; stage 5's home capture and the steward use it.
- Stage 4's Brand rule applies stage 5's body-text check (I, l and 1) before naming a font. A font that fails sets nothing: `--font-heading` sets every heading, and headings hold numbers. The check renders `<package>-latin-wght-normal.woff2`, and candidates are shortlisted outside the repo.
- Stage 5 names the harness's states (`<plural>-list-empty`, `<singular>-detail-load-error`, `<singular>-form-server-errors`), defines a flag as stage 7 does (fails a litmus question or is ranked `blocks`), and asks the steward for findings per direction plus "Across the directions".
- Stage 5's gate: a demo theme's failure blocks nothing and isn't rerun; the gate passes when the script's closing list of failed projects names no `direction-*` project.
- `directions.md`'s template names the page group the copy serves, whose home the side-by-side shows, and `screens-output/index.html`.

**4.6 Stage 6**
- **The director and the commit.** Stage 6 runs in two parts: the director does steps 1 and 2 and hands back; the skill commits the work so far; the same agent, continued, does steps 3 to 8. `design-director.md` names the hand-back point, which files part 1 reads, and the final object for part 1.
- **Writes** add `package.json` and `package-lock.json`, the deleted direction folders (`git rm -r`), `decisions.md`, and `directions/README.md`, which gets one line under its title saying the pick is locked as `<lower>` and the `direction-*` folders are gone.
- The README's title and opening line, and `theme.css`'s opening comment, describe the client theme.
- When the lock uses the site's logo, `Q-1` keeps its new guess and stays open, and its Blocks becomes `none`: the requirement can be built on the guess.
- **The first-page check** for a persona whose role holds no permission (a portal role whose screens are all hand-built): `conventions.md` names a new permission for its first page, in a group of its own, and stage 7's first unit for that page adds it and grants it.
- `conventions.md` also gets the theme's own rules.
- A `review` requirement about hosting, process or data that no screen shows is listed under the inventory's tables as landing on no screen, instead of failing the director's "lands on a screen" rule.
- The inventory: `seam:` covers a way in from the home's queues or a generated menu item; the links table also takes the hand-built links the sheet names only in its Generator column; a unit may rename a `stub to write` route before writing it, updating the row.

**4.7 Stage 7**
- Which states a page owes: `empty` and `load-error` where it lists things, `form-errors` per form, `touch` in a touch group.
- A control on another unit's screen that is a page's way in comes with the page that it opens.
- **A change that shows on many screens** (a nav item, a header control, a crumb, a shell revision): run the harness once, take the routes it failed on, and rewrite exactly those with one `--update-all -g` pattern, then run it whole. Never `screens:update`.
- A unit rewrites only its own Storybook snapshots (`-t <its modules> -u`) after changing a component whose snapshot it already wrote.
- An endpoint a screen needs that exists already goes on its row as `existing`. A list stub declares its column map and checks its sorts and filters before the throw.
- A unit's tests carry no requirement tags; stage 8's scenarios do.
- A revision commit carries no bookkeeping.
- The steward's rulings: a finding whose only fix is a shared pattern's option is `outside` and flags nothing; a flagging finding names every capture its revision applies to.
- The implementer's report lists every capture it added or changed, as `<route>-<state>`, which the steward reads.
- The shared brief's tips from the trial: write scripts with the Write tool and run them by path; send a filtered `dotnet test`'s results to a folder of its own, so the scoreboard's TRX stays whole; `MSYS_NO_PATHCONV=1` for an argument that starts with `/` in Git Bash; wait on a background check by `tail -f <log> | grep -m1 "^exit="` under `timeout`, repeated.

## Skipped

Full list, with reasons, in the hand-off. In short: framework defects (`F-`), pack slips (`PK-`), the app's behavior, judgments the agents made well where a rule would add text without changing the outcome, and findings that belong to Brandon's call 1 (extending generated pages). Also skipped: the implementer's six checks before reporting, which the skill then runs again. The skill's run is the only one not on a worker's word, and the implementer needs its own to find failures before a round counts.

## Testing

- `node --test "tests/**/*.test.mjs"` green, with new tests for G1 to G7: each trial command that was refused is allowed, and each nearby form that hides a push is still denied (a decoded `$'\x70ush'`, `simple-git`'s `.push(`, `"$X/git"`, unquoted `$S/x.sh`, PowerShell `$x.Invoke()`, `. $x`).
- `claude plugin validate ./plugins/pell` passes.
- No client name, and none of the trial's domain words, anywhere on the branch: a grep before each commit.
- The next trial run is the real test of sections 1, 3 and 4.

## Left to the builder

The exact wording, where each sentence sits in its file, the seed rates' presentation, and the regular expressions behind G1 to G6, within the behavior above.
