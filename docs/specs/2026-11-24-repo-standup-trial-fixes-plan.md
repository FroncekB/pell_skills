# Repo standup and design intake trial fixes: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the repo-standup and design-intake findings from the real-SOW trial, as the spec says, and ship them as plugin 0.28.0.

**Architecture:** Seven tasks. Two change the guard's code with tests (Node, standard library only). Four change skill and agent Markdown, one file group each, in order, since three of them edit `stages.md`. The last bumps the version and updates the docs.

**Tech Stack:** Node's built-in test runner (`node --test`), Markdown skill files, `claude plugin validate`.

**Spec:** `docs/specs/2026-11-24-repo-standup-trial-fixes-design.md`. Read it before any task: each task names the spec sections it implements, and the spec holds the behavior.

## Global Constraints

- Work only in this worktree, `Repo-Standup-Skill/pell-skills-trial-fixes`, branch `trial-fixes`. Never touch `Repo-Standup-Skill/pell-skills-orchestrator` or the trial fork.
- No client names or the trial's domain words anywhere, in files or commit messages. Say "the real-SOW trial". The list lives outside the repo, in `C:/Users/BrandonF/AppData/Roaming/Claude/side-session-notes/local_7c7f3d2a-5f88-45a4-9e41-78a148832adb/trial-fixes-banned-words.txt`. Before each commit, `git diff --cached | grep -i -E -f <that file>` prints nothing.
- Every commit message ends with a last `-m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`. No push, no merge into `main`.
- After any change under `plugins/pell/`: `claude plugin validate ./plugins/pell` passes. After any change under `hooks/` or `tests/`: `node --test "tests/**/*.test.mjs"` passes (104 tests before this branch).
- The skill files' voice: short plain sentences, no emoji or glyphs, tables with the minimal separator `|-|-|`. Match the surrounding text's wording and terms.
- Leave `stages.md`'s "No links of its own" paragraph (stage 7) as it is.
- Line numbers below are 0aa323d's; earlier tasks shift them, so find each place by its text.
- Subagents run on `opus`.

## Review Focus

1. A push hidden behind a relaxed rule is still denied: a decoded `$'\x70ush'`, a git library's `.push(`, `"$X/git"`, PowerShell `$x.Invoke()` and `. $x`. Task 1's tests pin each.
2. A push from the fork's own checkout, not a worktree, still runs the hook and is still judged after G7. Task 2's test pins it.
3. A session resumed on a unit branch an interrupted attempt left (`unit/U-<n>`, `perf/smoke`, `intake-<stage>`) isn't stopped by the new branch check. Tasks 3 and 4 list those branches.
4. A stage resumed in a new session reuses its stage folder: it writes a brief only when the file is missing, and appends to `notes.md`, never rewrites it. Task 4 says so.
5. Design intake run by hand, without `from repo-standup`, keeps its own "Sends" and doesn't write `repo-standup`'s `notified` line. Task 4 says so.

---

### Task 1: The guard's false refusals (spec section 2, G1 to G6)

**Files:**
- Modify: `plugins/pell/skills/repo-standup/hooks/shell-words.mjs` (the `$'` branch near line 355)
- Modify: `plugins/pell/skills/repo-standup/hooks/guard.mjs` (`SPAWNING_CODE` line 68, `judgeSegment` lines 183-236, `checkPaths` lines 110-118)
- Modify, if the code-string scan belongs there: `plugins/pell/skills/repo-standup/hooks/protected-paths.mjs`
- Create: `tests/repo-standup/guard-trial.test.mjs`

**Interfaces:**
- Consumes: `allowed(command, repo?, tool?)` and `denied(command, repo?, tool?, reason?)` from `tests/repo-standup/helpers.mjs`; `decide()` stays the entry point.
- Produces: no new exports needed. If you add one, name it in the commit body.

- [ ] **Step 1: Write the failing tests** in `guard-trial.test.mjs`, one `test()` per fix, Bash unless marked PS (`tool = 'PowerShell'`):

```js
// G1 ANSI-C
allowed("git status && grep -c $'\\r' a.txt");
allowed("printf $'a\\tb\\n'");
denied("git $'\\x70ush' origin main");
denied("$'\\x67it' status");
denied("rm -rf $'.gi\\x74'");
// G2 whole words in interpreter code
allowed(`python -c "import json; rows=[r for r in json.load(open('r.json')) if r['isSystem']]; print(len(rows))"`);
allowed("python - <<'EOF'\nimport json\nprint({\"isSystem\": True, \"digit\": 1})\nEOF");
denied(`python -c "import os; os.system('ls')"`);
denied(`python -c "import subprocess; subprocess.run(['ls'])"`);
denied(`node -e "require('child_process').execSync('ls')"`);
// G3 .push( as a method
allowed(`node -e "const a=[]; a.push(1); console.log(a.length)"`);
allowed("cat > x.py <<'EOF'\nsrc = 'rows.push(row)'\nEOF");
denied(`node -e "require('simple-git')().push('origin','main')"`);
denied(`git status; node -e "const a=[]; a.push(1)"`);
denied(`node -e "const p = 'push'"`);
denied('npm run push');
// G4 no glob check on code strings
allowed(`node -e "const s=require('fs').readFileSync('api/v1.json','utf8'); console.log(s.match(/.*/)[0], Object.keys(JSON.parse(s))[0])"`);
allowed(`python -c "import re; print(re.findall(r'.*x', 'ax'))"`);
denied(`node -e "require('fs').writeFileSync('.claude/repo-standup/client-repo','x')"`);
// G5 quoted variable script path
allowed('S=/tmp/s; "$S/waitlog.sh" check.log');
allowed('"${DIR}/run.sh" a b');
denied('$S/waitlog.sh check.log');
denied('"$D/git" status');
denied('"$D/bash" -c ls');
denied('"$D/node" -e 1');
denied('"$D"');
denied('"$D/$F"');
// G6 PowerShell expressions (tool 'PowerShell')
allowed('Get-Location | Select-Object Path; dotnet build; "exit: $LASTEXITCODE"', fakeRepo(), PS);
allowed('$s = Get-Process; $s.Count', fakeRepo(), PS);
allowed('Get-Process | ForEach-Object { [math]::Round($_.CPU, 1) }', fakeRepo(), PS);
allowed('Get-ChildItem | % { $_.Name }', fakeRepo(), PS);
denied('$x.Invoke()', fakeRepo(), PS);
denied('. $x', fakeRepo(), PS);
denied("$g = 'git'; $g", fakeRepo(), PS);
denied('"$(git push origin x)"', fakeRepo(), PS);
denied("[scriptblock]::Create('ls').Invoke()", fakeRepo(), PS);
denied('$x', fakeRepo());          // Bash keeps the rule
```

Adjust a command only when another, unrelated rule refuses it; say which in the commit body.

- [ ] **Step 2: Run and see the new tests fail.** `node --test tests/repo-standup/guard-trial.test.mjs`. Expected: each `allowed` from the trial fails; the `denied` ones mostly pass already.

- [ ] **Step 3: G1.** In `shell-words.mjs`, decode an ANSI-C string into the word's `value` as Bash does (`\a \b \e \E \f \n \r \t \v \\ \' \" \?`, `\nnn` octal, `\xHH`, `\uHHHH`, `\UHHHHHHHH`, `\cX`); `raw` keeps the source. Push `an ANSI-C string that names git or push` to `out.fatal` only when the decoded value matches `/\b(git|push)\b/i`; otherwise push no problem. Update the header comment.

- [ ] **Step 4: G2.** `SPAWNING_CODE` matches whole words: `git`, `push`, `child_process`, `subprocess`, `spawn` and `exec` with any suffix (`spawnSync`, `execSync`, `execFile`, `execv`), `system`, `popen` with any suffix.

- [ ] **Step 5: G3.** For a program other than git, `push` in `.push(`, `.push.call(` or `.push.apply(` doesn't count as naming push when the whole command line (heredoc bodies included) holds no `git` anywhere, case-insensitive, even inside a word. Apply it to `pushNamed` and to the `push` word inside `SPAWNING_CODE`'s check. The canary check and git segments are unchanged.

- [ ] **Step 6: G4.** For `node`/`nodejs` (`-e -p --eval --print`), `python`/`python3` (`-c`), `perl` (`-e -E`) and `ruby` (`-e`), the code word gets the literal checks only: its path-like fragments, split as `namesProtectedPath` splits them, through `isProtected` and `namesHomeGitConfig`, without `mixesGlobWithDotFolder`. Every other word keeps today's checks.

- [ ] **Step 7: G5.** In Bash, the command word `"<expansion>/.../<literal>"` (double-quoted, a `/` before a last component that holds no `$ % \` * ? [ ] { }`) is allowed past the variable rule unless that component, through `commandName`, is `git`, a shell, an interpreter or a wrapper (`INTERPRETERS`, `CODE_FLAGS`' keys, `WRAPPER`'s names). Unquoted, or with a dynamic last component, it stays denied.

- [ ] **Step 8: G6.** In PowerShell, a segment whose first word starts with `$` (a variable, member access or `$_`), with a quote, or is `%` or `?` alone, is an expression: allowed unless the whole command line, normalized, names `git` or `push` as words, or names `invoke`, `scriptblock` or `process` (case-insensitive). Deny `. $x` (a `.` word followed by a word starting with `$`, `(` or `{`) as dynamic execution, like `& $x`. Bash keeps today's variable rule.

- [ ] **Step 9: Run every test.** `node --test "tests/**/*.test.mjs"`. Expected: all pass, the 104 old ones included. When an old test now fails, it pinned behavior the spec keeps: fix the code, not the test.

- [ ] **Step 10: Commit** `hooks/*.mjs` and the test file: `Guard: stop refusing the ordinary commands the real-SOW trial hit`, with a body naming G1 to G6.

### Task 2: The pre-push hook from any checkout (spec G7)

**Files:**
- Modify: `plugins/pell/skills/repo-standup/hooks/pre-push`, `plugins/pell/skills/repo-standup/hooks/pre-push.mjs`
- Test: `tests/repo-standup/pre-push.test.mjs`

**Interfaces:**
- Produces: `export function mainWorktreeRoot(cwd = process.cwd()): string | null` in `pre-push.mjs`: the parent of `git rev-parse --path-format=absolute --git-common-dir` run in `cwd`, or `null` when git fails or the common dir isn't named `.git`.

- [ ] **Step 1: Write the failing tests.** In a temp repo (`tempDir`, `git init`, one commit) with a linked worktree (`git worktree add <tmp>/wt -b wt`): `mainWorktreeRoot(<wt>)` equals the main repo's folder (compare `realpathSync`, lowercased on Windows); `mainWorktreeRoot(<main>)` equals it too. Install the hook the way setup does (copy `pre-push` to `<main>/.git/hooks/pre-push`, copy `pre-push.mjs` and `guard.mjs`, `shell-words.mjs`, `protected-paths.mjs` to `<main>/.claude/repo-standup/`, write `client-repo`), then run the hook with `sh` from the worktree's folder, args `origin <a framework URL>`, one push line on stdin: its stderr holds `the push URL is the framework repo` and never `Cannot find module`. Run it from `<main>` too, with the client URL and a `refs/heads/main` line whose remote sha is zeros: exit 0.
- [ ] **Step 2: Run them and see them fail.** `node --test tests/repo-standup/pre-push.test.mjs`.
- [ ] **Step 3: Implement.** `pre-push`: `exec node "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.claude/repo-standup/pre-push.mjs" "$@"`, kept LF. `pre-push.mjs`'s `main()` reads `client-repo` from `mainWorktreeRoot()` instead of `--show-toplevel`.
- [ ] **Step 4: Run every test.** `node --test "tests/**/*.test.mjs"`: all pass.
- [ ] **Step 5: Commit**: `Pre-push hook: find its files from the fork's own checkout`.

### Task 3: repo-standup's text (spec 1.5, 1.6, 1.10, 2's text, 3, 4.1, 4.2)

**Files:**
- Modify: `plugins/pell/skills/repo-standup/SKILL.md`, `references/formats.md`, `references/loop.md`

- [ ] **Step 1: The checkout check (spec 3).** In SKILL.md, between loading the deferred tools and the table: when `client.yaml` exists, compare `git rev-parse --path-format=absolute --git-dir` with `--git-common-dir`; when they differ, write nothing, name the fork's own folder (the common dir's parent), tell the engineer to open the session there with no worktree, and end the turn. Then `git branch --show-current` must be `main`, `unit/U-<n>`, `perf/smoke` or `intake-<stage name>`; anything else, an empty answer included, stops the same way and asks the engineer to switch back to `main`. When `git worktree list` shows other worktrees, name them to the engineer, leave them, and tell workers to leave `.claude/` out of repository-wide searches.
- [ ] **Step 2: Setup (spec 4.1, 2).** Step 4: `mkdir -p .claude/repo-standup` first. Step 9: the lines at setup are Phase, State, Unit, Stop date, Updated and Next; Scoreboard comes at phase 6, Staging at phase 8. Lines 39, 51 and 56: the guard can go live in the setup session once step 8 writes the settings file, so every read of `.git/` or `.claude/repo-standup/` comes before step 8, and the setup session's later commands may be judged. `formats.md`'s `status.md` section: the file keeps the fork tool's description line under its title.
- [ ] **Step 3: Status commits (spec 4.1).** Line 67's checkpoint: `State: waiting on` and the `notified` line go in one `Repo standup: status` commit. Line 146's phase end: the `phase` line and the `status.md` change go in one such commit. `formats.md`'s commit table allows both files in that commit.
- [ ] **Step 4: Questions (spec 4.2).** After any design intake call whose stage added questions (those above the last `notified` line's `Q-<n>`, read from `open-questions.md`, with no scoreboard run), send the batch and append its `notified` line, not only at a phase end. Say design intake sends it itself at unit boundaries in stages 7 and 8.
- [ ] **Step 5: Models (spec 1.6).** Line 80: every dispatch passes the Agent tool's `model` from `loop.md`'s table, never omitted, so no worker runs above Opus whatever the session runs. `formats.md`'s split (lines 131 and 168): the conductor's share goes under `opus` when the session runs a model the split has no word for.
- [ ] **Step 6: The guard's list (spec 2).** Rewrite "Commands the guard denies" (lines 104-113) to match Task 1: ANSI-C strings only when they decode to git or push; interpreter code (`node -e`, `python -c`, a heredoc into one) naming git, push or process spawning as words; `push` as a JavaScript method allowed only when the command names no git; a quoted script path behind a variable allowed in Bash, a bare variable command word denied; PowerShell expression statements allowed unless the line names git, push, `Invoke`, `ScriptBlock` or `Process`, and `& $x` or `. $x` denied. Say every worker's brief points at this list.
- [ ] **Step 7: Sizing phase 6 and the pause (spec 1.5, 1.10).** `loop.md` "Building the queue" ends with the estimate: units from the queue, rates from the `merged` unit lines once any exists, else a seed of about 700k worker tokens and 70 minutes per unit, marked a guess; the five-hour and weekly percentages and resets from `get_usage`'s `plan.windows`, read before and after each unit; told in chat and as a notification, written in the `queue` line's note, estimated again after the first merged unit and told again when the total moved by more than a quarter. No wait. SKILL.md's stop table (line 126) gains "The engineer pauses mid-unit": commit the unit's tree on its branch as `Unit U-<n>: <title>, part way`, `git switch main`; the attempt then resumes from that commit instead of starting over (`loop.md`, "An interrupted attempt", gains the same exception).
- [ ] **Step 8: Validate and commit.** `claude plugin validate ./plugins/pell`. Commit: `repo-standup: the checkout check, setup, status commits, questions, models and sizing`.

### Task 4: Design intake's shared rules and the stage folder (spec 1.1 to 1.6, 1.8, 1.10, 3, 4.2, 4.3)

**Files:**
- Modify: `plugins/pell/skills/design-intake/SKILL.md`, `references/formats.md`, `references/stages.md` (Terms, "Working with agents", a new section "Sizing a long stage" after "Working with agents")

**Interfaces:**
- Produces, for Task 6: the stage folder `docs/project/stage-<n>/` with `implementer-brief.md`, `steward-brief.md` (stage 7) and `notes.md`; the section names "Working with agents", "The stage folder" and "Sizing a long stage"; the `notes.md` shape below, defined in `formats.md` as "stage notes".

```
# Stage <n> notes

Start commit: <hash>, <ISO time>.
Estimate: <units> units, about <tokens> worker tokens and <hours> h; <five-hour windows and weekly share, once measured>. Rates: <the seed | the average of units 1 to <k>>.

## Units
### <k> <first screen's or workflow's name>
- Rows <n>, stubs <n>. Tokens: implementer <n>, steward <n>, revision <n>. Minutes <n>. Merged <hash> at <time>.
- Failed rounds, flakes, questions added, decisions.md lines, seams.
- Findings that flagged nothing; framework defects.
- Usage: five-hour <a>% to <b>%, weekly <c>% to <d>%.

## Waits
- <from> to <to>: <why>

## Context readings
- <time> <tokensUsed>
```

- [ ] **Step 1: The checkout check (spec 3).** "Before a stage", step 1, adds the same check as Task 3's step 1, with `intake-<stage name>` among the allowed branches and the stop line `design-intake: stopped: not the fork's own checkout`.
- [ ] **Step 2: Commits, words, rules (spec 4.3).** "Commit": stage commits end with the session's co-author line as a last `-m`, the subject unchanged. `formats.md` lists every stage word: `sources`, `extract`, `generate`, `brief`, `directions`, `lock`, `prototype`, `acceptance`. A rule in "Rules for every stage": a stage whose work changes what an open question's guess says the app does rewrites the guess, with a `decisions.md` line.
- [ ] **Step 3: Terms (spec 1.8, 4.3).** "Framework defects": a spec change may change examples, limits, columns, sorts, sample counts and names no reader sees; one that changes what the engineer approved (a status renamed, a required link made optional, a field added, `deletable` widened) also carries the change into `workflows.md` and the glossary, gets a `decisions.md` line, and is listed in the stage's chat message and notification as "changes to the approved model". The skill makes such changes; an implementer never changes a spec, and stops and reports. "A failing check": a narrowed rerun (`-g`, one file) doesn't count toward the third failed run; a run failing only on the stage's own stale Storybook snapshots doesn't either: run `npm test -- -u` straight after a spec fix that follows the first `npm test`. "Baselines": `-g` takes a regular expression, so several routes are one run (`-g "a|b"`); the stage's own untracked baselines that a fix made stale are deleted (from `git ls-files --others`, never `git clean`) and written again with `--update-snapshots=missing`; a bulk first write reads every failing capture and one capture per page pattern per mode. "Captures": light, dark and mobile show the first screen only; print shows the whole page.
- [ ] **Step 4: Models (spec 1.6).** "Working with agents" gets a table: `intake-analyst`, `design-director`, `conductor-implementer`, `conductor-design-steward` on `opus`, passed as the Agent tool's `model` on every dispatch, revisions and continuations included; the skill itself runs on the session's model.
- [ ] **Step 5: The stage folder (spec 1.1 to 1.3).** A subsection "The stage folder" under "Working with agents": stages 7 and 8 keep `docs/project/stage-<n>/`. At the stage's first unit, write `implementer-brief.md` (and `steward-brief.md` in stage 7) only when missing, from this file: the role file to act as, where it works and its branch, the references, the stage's rules, the unit's checks, the commit, the guard's list (`repo-standup/SKILL.md`, "Commands the guard denies"; for design intake run by hand, the same list), how to wait on a long check, the report's shape (which replaces the role file's where they differ), and a last section "What earlier units left you". No machine path: each dispatch gives the plugin root, the brief's path, the unit (rows, expected tip, commit subject, what to fix or finish) and the model. After each unit merges, add to "What earlier units left you" one line per thing a later unit would otherwise rediscover, replacing a near-copy, and append the unit's block to `notes.md`. `steward-brief.md` ends with the same kind of section, for review rulings the skill made. These files are written on `main` between units, so the next "work so far" commit carries them. `formats.md` defines `notes.md` as above.
- [ ] **Step 6: Figures (spec 1.4).** SKILL.md "Log" and `formats.md` "run-log.md line": minutes run from the start commit to the line, less the waits the stage records (in `notes.md` for stages 7 and 8; in the note for the others), and the note names each wait; a stage resumed in a new session or after a stop counts the gap since `notes.md`'s last entry as a wait. The skill's token share is the sum of the context's growth between `get_usage` readings (`context.tokensUsed`), taken at the stage's start and each unit boundary; a reading below the last marks a compaction, and the next interval counts from it; the note says "estimate" when one fell inside the stage. Stages 7 and 8 write the line from `notes.md`.
- [ ] **Step 7: Agents and rounds (spec 1.8, 1.10).** In "Working with agents": a revision goes to a new implementer with the brief, the findings and the branch tip; before it commits, it runs only the checks its change can affect (only `<Code>.React/` changed: the React chain and the screenshots; anything else: all six), and the skill then runs the unit's checks in full. An agent that ends without a report keeps its tree; when the limit resets, the skill continues it once with a message naming what the tree holds, or, when it can't, a new implementer starts from the tree; no failed round. An engineer's pause mid-unit commits the tree as `<the unit's subject>, part way` on the branch, `git switch main`, and records the pause; step 2's `git switch -C` doesn't run when the branch's tip subject ends `, part way`: `git switch intake-<stage name>` and a new implementer finishes from that commit, which is the expected tip. "Before a stage", step 3, names the same exception.
- [ ] **Step 8: The same tree (spec 1.8).** "The stage's end, in stages 7 and 8" and a sentence the stages can point at: when `git rev-parse main^{tree}` equals the tree of the commit whose checks last passed, a check that passed there isn't run again; only the checks it left out are.
- [ ] **Step 9: Sizing (spec 1.5).** New section "Sizing a long stage": before stage 7's and stage 8's first unit, count the units (stage 7 by its unit rule, stage 8 by its workflows), take rates from `notes.md`'s closed units or else the seeds (stage 7: about 800k worker tokens and 80 minutes for a one-screen unit, plus 100k and 15 minutes per further screen, measured in the real-SOW trial; stage 8: about 400k and 45 minutes per workflow, a guess until measured), read `get_usage`'s `plan.windows` before and after each unit, and give tokens and hours, plus five-hour windows and the weekly share once a unit has measured them. Write it under `Estimate:`, tell the engineer in chat and, under `from repo-standup`, as a notification; estimate again after the first unit and tell again when the total moved by more than a quarter. The run goes on: no wait.
- [ ] **Step 10: Questions (spec 4.2).** SKILL.md "Notify": under `from repo-standup`, stages 7 and 8 also send the question batch at a unit boundary when questions were added since the last `notified` line, in `repo-standup`'s wording (`<n> questions added; the riskiest: Q-<n>, <question>`), and append its `notified` line (`repo-standup/references/formats.md`). Run by hand, a stage keeps its own "Sends" and writes no `notified` line.
- [ ] **Step 11: Validate and commit.** `claude plugin validate ./plugins/pell`. Commit: `design-intake: the stage folder, figures, models, sizing and the checkout check`.

### Task 5: Stages 2 to 6 and their agents (spec 1.11, 4.4, 4.5, 4.6)

**Files:**
- Modify: `plugins/pell/skills/design-intake/references/stages.md` (stages 2 to 6), `references/directions.md`, `plugins/pell/agents/intake-analyst.md`, `plugins/pell/agents/design-director.md`

- [ ] **Step 1: Stage 2 (spec 4.4).** "Passes when" adds the skill's format check: `scoreboard --json`, which exits 1 with `<file>:<line>` on a bad row, then `git restore docs/project/scoreboard.md`; the analyst never runs it. `intake-analyst.md` (near lines 116-118): check each grant against what the SOW limits (a field only some roles may read, a status after which a record must not change) and name each gap on the sheet's "Where the SOW and the framework disagree" table (`intake-sheet.md` says that table takes them).
- [ ] **Step 2: Stage 3 (spec 4.4, 1.8).** Step 1's diff leaves out the orchestrator's files: `... -- docs/project/ ':!docs/project/status.md' ':!docs/project/run-log.md' specs/ ...`. Step 2 runs `npm ci` in `<Code>.React/` first when `node_modules` is missing. Step 4: the implementer rewrites and reads the home's baselines inside its commit. Step 5 points at Task 4's same-tree sentence: after the fast-forward, only the checks the unit's checks left out run.
- [ ] **Step 3: Stage 4 (spec 4.5).** Writes add `sources/originals/site/<host>/`. The brief names the main persona, the one the home serves first; stage 5 and its steward use `home-as-<that role>`. `design-director.md` line 85: the Brand rule applies the body-text check (I, l and 1, line 94) before naming a font; a font that fails sets nothing, since `--font-heading` sets every heading and headings hold numbers; the check renders `<package>-latin-wght-normal.woff2`, and candidates are shortlisted in a scratch folder outside the repo.
- [ ] **Step 4: Stage 5 (spec 4.5, 1.11).** The steward's states are `<plural>-list-empty`, `<singular>-detail-load-error` and `<singular>-form-server-errors`. A direction is flagged when a finding fails a litmus question or is ranked `blocks`; the steward reports per direction plus "Across the directions". A flagged direction's revision reruns the harness for that direction's theme only. The gate: a demo theme's failure blocks nothing and isn't rerun; the gate passes when the script's closing list of failed projects names no `direction-*` project; the director copies `manifest.json` and `fingerprint.json` out of `screens-output/` before any rerun and names where. `directions.md`'s template names the page group the copy serves, whose home the side-by-side shows, and `screens-output/index.html`.
- [ ] **Step 5: Stage 6 (spec 4.6).** "Done by design-director, in two parts": steps 1 and 2, then hand back; the skill commits the work so far; the same agent, continued, does steps 3 to 8 (step 3 no longer opens with the director's commit). `design-director.md`: the Lock job's hand-back point, what part 1 reads (the pick, the picked direction's files, the brief, the design system's theme anatomy, `client.yaml`, `.env`, Q-1), and that part 1 ends with the same `{"files", "questions", "summary"}` object. Step 1: delete the other direction folders with `git rm -r`; the README's title and opening line and `theme.css`'s opening comment describe the client theme. Step 2: when the site's logo is used, Q-1 keeps its new guess and stays open, and its Blocks becomes `none`. Step 7: for a persona whose role holds no permission, `conventions.md` names a new permission for its first page, in a group of its own, which stage 7's first unit for that page adds and grants; `conventions.md` also gets the theme's own rules. `design-director.md` line 127: a `review` requirement about hosting, process or data that no screen shows is listed under the inventory's tables as landing on no screen. Step 8: `seam:` also covers a way in from the home's queues or a generated menu item; the links table also takes the hand-built links the sheet names only in its Generator column; a unit may rename a `stub to write` route before writing it, updating the row. Writes add `package.json`, `package-lock.json`, the deleted direction folders, `decisions.md`, and `directions/README.md`, which gets one line under its title: the pick is locked as `<lower>` and the `direction-*` folders are gone.
- [ ] **Step 6: Validate and commit.** `claude plugin validate ./plugins/pell`. Commit: `design-intake: stages 2 to 6 from the real-SOW trial`.

### Task 6: Stages 7 and 8 (spec 1.7, 1.9, 4.7)

**Files:**
- Modify: `plugins/pell/skills/design-intake/references/stages.md` (stages 7 and 8)

**Interfaces:**
- Consumes: Task 4's "The stage folder", "Sizing a long stage" and same-tree sentence; refer to them by name, don't restate them.

- [ ] **Step 1: The unit (spec 1.7).** Line 288: a unit is its first `planned` row plus each later row that shares a `stub to write` with that first row directly, up to three rows, in the inventory's order; sharing doesn't chain; a stub an earlier unit wrote is `stub` and joins nothing. Before the first unit: the stage folder and the estimate (Task 4's sections).
- [ ] **Step 2: The steps (spec 4.7).** Step 1: an endpoint a screen needs that exists already goes on its row as `existing`; a list stub declares its column map and checks its sorts and filters before the throw. Step 2: a control on another unit's screen that is a page's way in comes with the page it opens. Step 3: the states a page owes: `empty` and `load-error` where it lists things, `form-errors` per form, `touch` in a touch group. Step 4: a unit's tests carry no requirement tags; a unit that changes a component whose Storybook snapshot it already wrote rewrites only its own (`-t <its modules> -u`). Baselines for a change that shows on many screens (a nav item, a header control, a crumb, a shell revision): run the harness once, take the routes it failed on, rewrite exactly those with one `--update-all -g` pattern, then run it whole; never `screens:update`.
- [ ] **Step 3: The review (spec 1.9, 4.7).** Step 6: the steward reads every unit capture in light, each screen's default state in dark, mobile and print, and the touch state in mobile; another mode of a state only when the light capture raises a doubt; its report names what it didn't open. Cohesion: `home-default` and the main entity's generated list when the page group has none of its own. A finding whose only fix is a shared pattern's option is `outside` and flags nothing. A flagging finding names every capture its revision applies to. The implementer's report lists every capture it added or changed, as `<route>-<state>`. A revision commit carries no bookkeeping.
- [ ] **Step 4: The brief's tips (spec 4.7).** The list the implementer brief draws from gains: write scripts with the Write tool and run them by path; send a filtered `dotnet test`'s results to a folder of its own so the scoreboard's TRX stays whole; `MSYS_NO_PATHCONV=1` for an argument starting with `/` in Git Bash; wait on a background check with `tail -f <log> | grep -m1 "^exit="` under `timeout`, repeated, the check's command appending `exit=<code>` to its log.
- [ ] **Step 5: The stage's end (spec 1.8).** "The checks run once more at the stage's end" in stages 7 and 8 points at the same-tree sentence. Stage 8 gets the stage folder (no steward brief) and the estimate.
- [ ] **Step 6: Validate and commit.** `claude plugin validate ./plugins/pell`. Commit: `design-intake: stages 7 and 8 from the real-SOW trial`.

### Task 7: Version and docs

**Files:**
- Modify: `plugins/pell/.claude-plugin/plugin.json` (0.27.0 to 0.28.0), `plugins/pell/README.md`, `README.md`, `docs/specs/2026-05-27-pell-skills-architecture.md`, `docs/specs/2026-11-15-repo-standup-design.md`, `docs/specs/2026-11-09-design-intake-design.md`, and `CLAUDE.md` only where a convention it states changed

- [ ] **Step 1:** Bump to 0.28.0.
- [ ] **Step 2:** The READMEs' repo-standup and design-intake text, where it states behavior this branch changed (the guard's rules, workers' models, the stage folder, sizing). Re-read both skills' frontmatter `description`; change it only if routing changed.
- [ ] **Step 3:** The architecture spec's repo-standup section and §9 Tests (the new test file). A dated status note at the end of each dated design spec: "Changed by `2026-11-24-repo-standup-trial-fixes-design.md` (0.28.0): ..." in one or two lines, without rewriting the spec.
- [ ] **Step 4:** `CLAUDE.md`'s agent convention says frontmatter `inherit` is the default; add one sentence that repo-standup and design intake name each worker's model per dispatch, only if no such sentence exists.
- [ ] **Step 5:** `claude plugin validate ./plugins/pell` and `node --test "tests/**/*.test.mjs"` pass; `git diff main | grep -i -E -f <the banned-words file>` and `git log main.. --format=%B | grep -i -E -f <the same file>` print nothing.
- [ ] **Step 6: Commit**: `Bump pell to 0.28.0 and document the trial fixes`.
