# Pell Skills

**A Claude Code toolkit built around how Pell Software actually ships code.**

This is an internal marketplace for skills, commands, and agents that codify the workflows Pell engineers use every day — reviewing pull requests, working tickets through GitFlow, keeping code consistent with our conventions. Install once, get the whole kit.

## Why this exists

Three goals drive everything in this repo:

1. **Repeatability.** The same workflow should produce the same shape of work, whether it's done by a senior engineer, a new hire, or Claude itself. Skills encode the workflow so the steps don't get skipped.
2. **Reuse.** Reviewers, agents, and orchestration patterns are shared building blocks. Adding a new workflow rarely means writing new analysis logic — it usually means composing existing pieces in a new order.
3. **Tools that match how Pell works.** Bitbucket-aware PR review, Jira-aware ticket flows, GitFlow-aware branch parsing, .NET-aware convention discovery. Generic tools cover 80%; this kit covers the last 20% that matters day-to-day.

---

## Install

```
/plugin marketplace add FroncekB/pell_skills
/plugin install pell@pell-skills
/reload-plugins
```

That's it for the toolkit itself. Most commands also need the Atlassian MCP server — see the next section.

---

## Prerequisites

Most commands need the Atlassian MCP server connected to your Claude Code session. One OAuth connection on Atlassian's v2 endpoint covers Jira, Confluence, and Bitbucket.

| Server | Auth | Required for |
|-|-|-|
| `plugin:atlassian:atlassian` (`https://mcp.atlassian.com/v2/mcp`) | OAuth | Every Jira-ops command; any PR-mode review (`/pell:correctness-review`, `/pell:quality-review`, `/pell:security-review`, `/pell:test-review` against a PR); `/pell:four-pass-review`, `/pell:address-review`, `/pell:review-queue`, `/pell:finish-work`, `/pell:related`, `/pell:precheck`; `/pell:init-client-repo` (optional: without it, creating the repo becomes your step) |

### Setting up the Atlassian MCP

**1. Install the Atlassian plugin:**

```
/plugin install atlassian@claude-plugins-official
```

It connects to `https://mcp.atlassian.com/v2/mcp` and prompts for OAuth on first use. Sign in with your Pell Atlassian account. If the sign-in asks which Bitbucket workspace to allow, pick `pellsoftware`.

**2. Restart Claude Code**, then run `/mcp`. `plugin:atlassian:atlassian` should show as connected.

**3. Check Bitbucket access** by asking Claude to "list my Bitbucket workspaces". The answer should include `pellsoftware`.

You won't see any `bitbucket*` tools in `/mcp`. On v2, Bitbucket operations aren't primary tools: commands call them by name through `executeRead` / `executeWrite`.

**Troubleshooting:**
- *Bitbucket calls fail, or `pellsoftware` is missing* — v2 only serves Bitbucket workspaces linked to an Atlassian organization, and only those you allowed at sign-in. Clear the server's authentication from `/mcp` and sign in again.
- *Sign-in loops after the move from v1* — same fix: clear the server's authentication from `/mcp` and sign in again.

### Migrating from the two-connection setup

Toolkit versions before 0.21.0 needed a second, API-token connection named `atlassian-bitbucket` on `https://mcp.atlassian.com/v1/mcp/authv2?c=bb`, because v1 only served Bitbucket over an API token. v2 serves Bitbucket over the plugin's OAuth connection, and the toolkit no longer calls the old tools. To clean up:

1. Update the toolkit: `/plugin marketplace update pell-skills`, then `/reload-plugins`
2. Remove the old connection. The original setup command didn't pass a scope, so the entry is usually local (tied to the project you ran it in), but it may be user-wide. Check first:

   ```bash
   claude mcp get atlassian-bitbucket
   ```

   Then remove it with the scope that printed, `local` or `user`:

   ```bash
   claude mcp remove atlassian-bitbucket -s local
   ```

3. Revoke the Bitbucket API token you made for it at `id.atlassian.com/manage-profile/security/api-tokens`

---

## Commands

Twenty-two commands (plus one deprecated alias, `/pell:three-pass-review`), grouped by where they fall in a ticket's lifecycle — pick up work, review it, audit broadly, ship it. Driving a large build is now the [conductor subsystem](#conductor-subsystem) — a skill family, not a command.

| Stage | Commands |
|-|-|
| **Repo setup** | [`map-repo`](#pellmap-repo-refresh--verify--with-sow--skip-sow--project-key--url----dry-run----verbose) · [`init-client-repo`](#pellinit-client-repo-bitbucket-repo-link-name-display-name-logo-path-ref-framework-branch---dry-run---reset) · [`repo-standup`](#pellrepo-standup) (a skill, started by its slash name) |
| **Starting work** | [`my-tickets`](#pellmy-tickets) · [`triage`](#pelltriage-key) · [`related`](#pellrelated-key) · [`precheck`](#pellprecheck-key--idea) · [`scope`](#pellscope-key--project-key) · [`groom`](#pellgroom-epic-key--keys--project-key--jql) · [`start-work`](#pellstart-work-key) · [`from-ticket`](#pellfrom-ticket-jira-key-freeform-context) |
| **Reviewing code** | [`correctness-review`](#pellcorrectness-review) · [`quality-review`](#pellquality-review) · [`security-review`](#pellsecurity-review) · [`test-review`](#pelltest-review) · [`local-review`](#pelllocal-review) · [`four-pass-review`](#pellfour-pass-review-pr) · [`address-review`](#pelladdress-review-pr) · [`review-queue`](#pellreview-queue-repo-) |
| **Auditing a whole repo** | [`repo-review`](#pellrepo-review) · [`repo-security-review`](#pellrepo-security-review) |
| **Finishing up** | [`finish-work`](#pellfinish-work) · [`wrap-up`](#pellwrap-up-freeform-context) |

Everything is **read-only by default** — every side effect is gated on a `(y/n)` prompt that names exactly what will change. See [Design principles](#design-principles) for the full policy.

---

## Conductor subsystem

Driving a large build is a **skill family**, not a slash command — a faithful port of the [conductor](https://github.com/TomNeyland/SkillsForThings) plugin. Invoke `coordinate-agents` when a task is big enough to split across subagents you coordinate as the lead: you scope, delegate owned units, gate each worker's plan before it implements, review by blast radius, trace every seam, then integrate. The workers build; the wiring is yours.

| Skill | Use when |
|-|-|
| `coordinate-agents` | A task is large enough to split across subagents you coordinate as the lead. The entrypoint. |
| `autonomous-build` | You explicitly kick off a long autonomous product-building session by name. |
| `autonomous-build-purpose-layers` | Deciding what to build next in a long session — advance the arc, don't polish. |
| `autonomous-build-jealousy-ranking` | Ranking a backlog by who'd be jealous (tool vs toy); red-team, kill-and-replace. |
| `autonomous-build-session-pacing` | A multi-hour budget — pacemaker heartbeat, commit/push cadence, budget triage. |
| `autonomous-build-commit-essays` | Writing commit messages as the product's design narrative. |
| `fan-and-critic` | A long session with little per-change feedback — two standing, opposed reviewers. |

**Worker agents** (dispatched by `coordinate-agents`; prose reports, not JSON): `conductor-implementer` (build one unit end-to-end in an isolated worktree), `conductor-scout` (read-only investigation), `conductor-correctness-reviewer` + `conductor-integration-gap-auditor` (dual-pair review — is it correct, is it connected), and `conductor-design-steward` (UI/verbal cohesion; it also has a screenshot mode that reviews a `screens-output/` run from the Pell Web App Framework's `npm run screens`, used by `design-intake`). The shared way-to-think is `plugins/pell/skills/coordinate-agents/references/playbook.md`.

---

## Repo setup

### `/pell:map-repo [refresh | verify | with sow | skip sow | PROJECT-KEY | <url> | --dry-run | --verbose]`

Walk this repo's Jira, Confluence, Drive, and Bitbucket coordinates once and write them to a committed `docs/pell/context.md`, so every later command and every later session stops re-deriving which Jira project the repo belongs to, what its transitions are actually called, which Confluence space holds the architecture doc, and where requirements live in Drive. The file holds coordinates, not content — it says where the sources of truth live and is never itself one.

**Usage:**

```
/pell:map-repo                                  # full walk, writes docs/pell/context.md
/pell:map-repo refresh                          # rebuild even though a current file exists
/pell:map-repo verify                           # cheap drift re-check only, no full walk
/pell:map-repo with sow                         # build the SOW for every discovered project, no per-project prompt
/pell:map-repo skip sow                         # suppress the SOW offer entirely
/pell:map-repo RRS https://.../wiki/spaces/...  # seed a Jira project key or a Confluence/Drive/Bitbucket URL
/pell:map-repo --dry-run                        # render everything, write nothing
```

**Behavior:**

1. Dispatches the `repo-mapper` agent to walk git history plus Jira, Confluence, Drive, and Bitbucket
2. Renders the proven coordinates first, then interviews `low_confidence` and `gaps` items one at a time — never batched
3. Writes `docs/pell/context.md` on confirmation: repository, Atlassian site, one section per discovered Jira project, Confluence, Drive, and `## Gaps`
4. Per discovered Jira project, offers to build `docs/pell/sow-<KEY>.md` at setup time — the same expensive walk `/pell:scope` otherwise does lazily, mid-task — skipping any project whose SOW is already current
5. Offers to add a `<!-- pell:context-pointer -->` block to the repo's own `CLAUDE.md` so future sessions load `docs/pell/context.md` automatically
6. Under `verify`, skips the walk entirely and re-checks only cheap, falsifiable facts (Bitbucket slug/base branch, transition names, Confluence page ids, Drive folder ids, SOW age) against what's recorded, offering to rewrite only the drifted lines

**Output:** a rendered coordinate summary (Repository / Atlassian / Jira / Confluence / Drive / Gaps), followed by one line per file actually written this run.

**Side-effects:** read-only against Jira, Confluence, Drive, and Bitbucket — every write is local and its own `(y/n)` gate (`context.md`, each `sow-<KEY>.md`, and the `CLAUDE.md` pointer block are gated separately). Never commits.

---

### `/pell:init-client-repo <bitbucket repo link> [name "<display name>"] [logo <path>] [ref <framework branch>] [--dry-run] [--reset]`

Turn a client's Bitbucket repo link into that repo holding the Pell Web App Framework under the client's name: forked by the framework's own tool from a fresh clone, running locally with the client's name on the sign-in page, checked, committed on `main`, branched to `staging`, and pushed. It then blocks force pushes and deletion on the new repo's `main` and `staging` through Bitbucket branch restrictions, and tells you what to set by hand when it can't.

**Usage:**

```
/pell:init-client-repo https://bitbucket.org/pellsoftware/acme-field-ops
/pell:init-client-repo https://bitbucket.org/pellsoftware/acme-field-ops name "Acme & Field Ops" logo ./acme.svg
/pell:init-client-repo <link> ref react          # fork a different framework branch (default: react)
/pell:init-client-repo <link> --dry-run          # check the names, print the plan, change nothing
/pell:init-client-repo --reset                   # clear the saved repos folder
```

**Behavior:**

1. Checks that git, dotnet, npm and curl are present and that ports 7143 and 5173 are free; on macOS and Linux it stops unless `PELLFW_TEST_SQL` is set, since there is no LocalDB
2. Finds the folder your client repos live in (saved as `init_client_repo.repos_folder` in `~/.claude/pell-config.json` after a `(y/n)`), and checks the repo exists on Bitbucket with `git ls-remote`
3. If the repo is missing, offers to create it, private, through the Atlassian connector when it offers a create-repository operation; otherwise asks you to create it and say "done"
4. Clones the framework's `react` branch (or `ref`) fresh, stopping if that ref is older than the fork tool, asks the fork tool for the client's name forms, and asks for a logo
5. Shows the plan and asks once: the names, the folder, the logo, and the steps that follow
6. On `y`: clones the client repo, runs the fork tool into it, starts the app, checks the sign-in page shows the client's name, then stops it
7. Runs the build, the unit tests, lint, typecheck and `npm test`, the integration tests, the generator check and a leftover-name check, stopping before any commit if one fails; on Windows it then rewrites the active theme's screenshot baselines (`npm run screens -- --active --update-all`) so they show the client's name, elsewhere it adds a line to `docs/project/status.md`
8. Commits on `main`, creates `staging`, and pushes both together with `git push --atomic`, never forced
9. Blocks force pushes and deletion on `main` and `staging` with Bitbucket branch restrictions, when the connector offers the operation, otherwise prints the settings to apply by hand

**Output:** the plan, then a report with the time to running and in total, the fork tool's time, the repo link, the folder, the pushed branches and next steps (turning on Bitbucket Pipelines and setting the CI's SQL password variable, `/pell:map-repo`, the intake sheet).

**Side-effects:** read-only until the plan prompt, except two writes with their own `(y/n)`: saving the repos folder, and creating the Bitbucket repo. After the plan `y` it clones, runs local servers and checks, commits, and pushes `main` and `staging` to the client repo, which is the one standing yes. The database: with `PELLFW_TEST_SQL` set, it writes the fork's user secrets and creates the databases `<Code>` and `<Code>_Test_Fork` on that server; without it, it uses LocalDB (Windows only). It also adds a line to `docs/project/run-log.md`, and the fork's first Vite start exports the ASP.NET dev certificate for the app, as any app made from the template does. If a step fails, it stops before the commit and leaves the folder for you. `--dry-run` writes nothing beyond a temporary framework clone it deletes. Needs the Atlassian connector only to create a missing repo.

---

### `/pell:repo-standup`

Build a client project from the Pell Web App Framework end to end, with two stops for the engineer. It is a skill, started by its slash name rather than a command file. The first run takes the same arguments as `/pell:init-client-repo` (the Bitbucket repo link, then optionally a name, a logo, SOW files, a site URL or brand files). Every later session takes the same prompt, `/pell:repo-standup`, opened in the fork's folder with **auto mode on**.

**Usage:**

```
/pell:repo-standup https://bitbucket.org/pellsoftware/acme-field-ops    # first run: fork the repo, then build
/pell:repo-standup                                                       # every later session, in the fork's folder
```

**What it does:**

1. Runs `/pell:init-client-repo` (its own `(y/n)` gates and Bitbucket branch restrictions apply), then sets up the push guard in the fork and asks for an optional stop date
2. Runs design intake (stages 1 to 8) and stops at its two checkpoints, the intake sheet and the direction pick
3. Builds every requirement one unit at a time: implement, check, review, merge with `git merge --ff-only`. The scoreboard decides what is done, from test results and files, never a worker's claim
4. Hardens the result with integration-gap audits and a security pass
5. Writes the handoff for the Pell engineer who will own the project

**The push guard.** Setup installs a `PreToolUse` hook and a git `pre-push` hook in the fork. The only push either allows is `git push origin main`, to the client repo, which the guard reads from the pinned `.claude/repo-standup/client-repo` file that setup writes from `client.yaml`'s `repository.bitbucket`, never forced, never another branch or remote. The `PreToolUse` hook judges the `command` of any tool that carries one (Bash, PowerShell, Monitor, a terminal MCP) and every path a tool names. Once setup is done it denies reads and writes of `.git/`, `.claude/repo-standup/`, `.claude/settings.json` and `.claude/settings.local.json`, your `~/.claude/settings.json` and `~/.claude/settings.local.json`, and your git config files (`~/.gitconfig`, `~/.config/git/config`), so a run cannot loosen it. Because a session loads the guard only from the folder it starts in, open each later session in the fork's folder. The guard stays in the fork after the handoff, and its `pre-push` hook refuses your own pushes to any branch but `main`: to take the repo over, delete `.git/hooks/pre-push`, `.claude/settings.local.json` and `.claude/repo-standup/` by hand, and `/pell:repo-standup` reinstalls them if the run resumes. The Bitbucket branch restrictions that `/pell:init-client-repo` sets stop only force pushes and deletion on `main` and `staging`. Nothing here is complete enforcement: the local hooks bound an agent's mistakes, not a hostile session.

**The checkout.** The run refuses to start in a linked worktree and asks for the fork's own folder. Every worker dispatch names its model, never above Opus. When you pause mid-unit, the workers stop, the unit branch is left with a part-way commit, and no handoff is written; the next session resumes from that commit.

**Checkpoints.** The run waits only on the engineer, only at design intake's two checkpoints, and never on the client. Every question it raises carries a guess, and the build goes on with it. Notifications go out through `PushNotification` at checkpoints, phase ends, stops and alerts (turn on mobile push in `/config`); when none can send, the same message appears in chat.

**The handoff.** Written in phase 9 and at every other stop but the guard check's and the engineer's pause, under `docs/project/`, by the `handoff-writer` agent: `handoff.md` (one page), `scoreboard.md`, `open-questions.md` ready to send, `known-gaps.md`, a `demo/<persona>.md` for each persona who signs in and has at least one Verified workflow, `decisions.md` and `cost-report.md`. Everything is internal. A run is never closed: `State: done` means only that nothing could move, and the next session resumes if an answer or an edit has made a unit movable.

**Side-effects:** writes, commits and pushes in the fork without `(y/n)` prompts, because the invocation is the yes and `git push origin main` is a standing yes, enforced by the guard. Every other side effect goes through `/pell:init-client-repo`'s gates. Staging deploy is skipped until the Azure module exists.

**Tests:** the guard has Node tests in `tests/repo-standup/`, outside the shipped plugin. Run `node --test "tests/**/*.test.mjs"` from the repo root after any change to `plugins/pell/skills/repo-standup/hooks/`. `guard-trial.test.mjs` covers the ordinary commands the guard must allow, and `pre-push.test.mjs` the hook's lookup of its files.

---

## Starting work

### `/pell:my-tickets`

List the open Jira tickets assigned to you. Optional freeform filters by project key or status. After rendering, offers to chain straight into `/pell:start-work` for any ticket you pick.

**Usage:**

```
/pell:my-tickets                                # all open assigned to you
/pell:my-tickets RRS                            # filter to project RRS
/pell:my-tickets in progress                    # filter by status
/pell:my-tickets blocked
/pell:my-tickets RRS in progress                # combine project + status
```

**Output:** numbered list grouped by status (In Progress → In Review → To Do → others), each line showing key, type, priority, summary, and relative updated time. Reply with a number to start work on that ticket — invokes `/pell:start-work <KEY>` directly. Reply `n` to skip.

**Side-effects:** read-only against Jira (no transitions, no assignments). The transparent `cloud_id` cache write to `pell-config.json` is the only file change.

### `/pell:triage <KEY>`

List the **unclaimed** Jira tickets in a project (the work nobody owns yet), grouped by priority. Per-ticket prompt to claim it (assign to you), start work on it, view its full description, or skip. Read-only unless you say `y` per ticket — sister of `/pell:my-tickets`, but for the team pool instead of your queue.

**Usage:**

```
/pell:triage RRS                                # unclaimed RRS tickets, grouped by priority
/pell:triage RRS high                           # filter to High/Highest priority
/pell:triage RRS today                          # only tickets created in last 24h
/pell:triage RRS all                            # include already-assigned (the full backlog)
/pell:triage RRS assign to me                   # pre-authorize the claim prompt
```

**Per-ticket actions:** `c` = claim, `s` = claim + start-work, `v` = view full description, `n` = next, `q` = quit. Claiming requires `y` confirmation unless `assign to me` was pre-authorized.

**Side-effects:** assignment writes only on per-ticket `y`. Never transitions or modifies any other field.

### `/pell:related [KEY]`

Show the connection graph for a Jira ticket — linked issues (blocks, is blocked by, relates to, duplicates), parent/subtasks, external links (PR URLs, docs), and any Bitbucket PRs in the current repo whose title or branch references the key. Auto-detects the key from the current branch if you don't pass one. Strictly read-only.

**Usage:**

```
/pell:related RRS-1020                          # explicit key
/pell:related                                   # auto-detect from current branch
/pell:related RRS-1020 skip bitbucket           # Jira-only context
/pell:related RRS-1020 open only                # filter Bitbucket PRs to OPEN state
```

**Output:** sectioned report — ticket header, parent/subtasks, linked issues (with their statuses), external links, Bitbucket PRs, and a one-line connection-density summary. Useful before starting work, or as quick context when reviewing a PR.

**Side-effects:** none. No writes, no transitions, no comments.

### `/pell:precheck [KEY | idea]`

Before you commit effort to a ticket, check whether the work already exists — as a similar Jira ticket (open or Done), as code already in the repo, as an in-flight PR/branch, or as a recently-merged commit. Accepts an existing ticket key (grooming a backlog item) or free text (an idea you're about to file). Renders a verdict — **LIKELY DUPLICATE / POSSIBLY ADDRESSED / APPEARS NOVEL** — with the supporting evidence. Read-only by default.

**Usage:**

```
/pell:precheck RRS-1041                       # check an existing ticket against everything
/pell:precheck add CSV export to admin        # check a proposed idea before filing it
/pell:precheck RRS-1041 workspace             # widen Jira search beyond the ticket's project
/pell:precheck add CSV export skip bitbucket  # drop the in-flight-PR signal
/pell:precheck RRS-1041 open only             # exclude Done tickets from Jira matches
```

**Output:** sectioned report — verdict, similar Jira tickets (tagged `likely-dupe` / `related`), repo implementation hits, in-flight PRs/branches, and recently-merged commits.

**Side-effects:** none by default. Only on the existing-key path, when a `likely-dupe` is found, it offers (each `(y/n)`-gated): a "duplicates" issue link from the ticket to the older one, and a comment noting the suspected duplicate. Never resolves, closes, transitions, or edits fields.

### `/pell:scope [KEY | PROJECT-KEY]`

Before anyone starts a ticket, see where it fits in the whole project and whether it has enough information to begin. `scope` builds a synthesized **Statement of Work** for the Jira project — every epic's scope statement, deliverables, dependencies, and gaps, folding in any Confluence scope documents it finds — and caches it in the repo at `docs/pell/sow-<PROJECT>.md` so every developer and every Claude session shares one picture. Given a ticket, it places the ticket in that picture and runs a Definition-of-Ready rubric: description, acceptance criteria, epic fit, unlinked dependencies, sibling overlap, open questions. Verdict is **Ready / Ready with questions / Not ready**.

**Usage:**

```
/pell:scope RRS-1020                          # place the ticket, run the readiness check
/pell:scope RRS-1020 skip comment             # never offer the Jira comment
/pell:scope RRS                               # project picture only — epic table, gaps, drift
/pell:scope RRS refresh                       # rebuild the SOW cache now
/pell:scope RRS sow https://.../wiki/...      # pin a Confluence page or Drive doc as an authoritative scope source
/pell:scope RRS-1020 --dry-run                # no cache write, no comment offer
/pell:scope                                   # ticket key from the current branch
```

**Output:** "Where it fits" (home epic, scope statement, sibling status counts, cross-epic dependencies, scope docs), then findings by severity (`blocker / major / minor / nit`) and a verdict. A drift line reports how many tickets changed since the cache was built; after 14 days the command offers a rebuild rather than running one unasked.

**Side-effects:** building the SOW (`(y/n)`-gated before the expensive Jira walk starts; the command first searches Confluence and Google Drive for an existing SOW and offers to use it), writing the SOW cache file (`(y/n)`-gated; never committed for you) and, when the verdict isn't `Ready`, a comment on the ticket phrased as numbered questions to the reporter (`(y/n)`-gated, full text shown first). Never transitions, edits fields, or links issues. `/pell:from-ticket` runs this check automatically with the comment suppressed; pass `skip scope` to bypass.

### `/pell:groom [EPIC-KEY | KEYS | PROJECT-KEY | jql]`

Before a sprint starts, check a batch of tickets against the code they will touch. `groom` resolves a ticket set — an epic's open children, the active or next sprint, a JQL query or key list, or the backlog — maps the code those tickets reach (entry points, rules, state, consumers), then audits each ticket for **requirement gaps** (a case the code has that the ticket skips), **code conflicts** (the ticket asks for something existing code contradicts), **blast radius** (reports, integrations, jobs, and shared components the change ripples into), and **collisions** with other tickets in the batch. It also reviews as a technical architect — **better approaches**, such as extending an existing service instead of building a new module — and as a business analyst — **missed business requirements** such as roles, notifications, audit history, refunds, or existing customers. Code findings cite `file:line`; business gaps quote the ticket text they follow from. Verdict per ticket is **Ready / Ready with questions / Not ready**.

**Usage:**

```
/pell:groom RRS-500                           # an epic's open children
/pell:groom RRS sprint                        # the active sprint (or: next sprint)
/pell:groom RRS                               # the backlog, top 25 by rank ("all" lifts the cap)
/pell:groom jql "project = RRS AND labels = checkout"
/pell:groom RRS-12 RRS-20                     # specific tickets
/pell:groom RRS-500 --dry-run                 # full report, never offers to post
/pell:groom                                   # menu of the four ticket sets
```

**Output:** a summary table (verdict and finding counts per ticket, collisions), then per ticket: findings by severity (`blocker / major / minor / nit`) with `file:line` evidence, and a draft comment split into plain-language **Questions** for the reporter, a **Suggested approach** for the team, and **Code notes** for whoever picks it up. Anything already raised on the ticket's comment thread is not repeated — including every question, suggested approach, code note, and overlap an earlier `groom` comment posted — so a re-run adds only what is new.

**Side-effects:** after the full report renders, Jira comments (`Post to which? (all / 1,4,7 / none)`) and `relates to` links between collided tickets that aren't already linked (`Link which? (all / 1,2 / none)`). Every comment carries a line saying Claude generated it, directly above the `Posted from /pell:groom.` marker that ends it. Runs of more than five tickets are `(y/n)`-gated before any agent starts, with the agent count stated. Never transitions, edits fields, or creates other link types, and writes no file beyond caching the Jira cloud id in `~/.claude/pell-config.json`, as `/pell:scope` does. Reads the local checkout — run it from the target repo; findings reflect the checked-out branch. For description and acceptance-criteria readiness, use `/pell:scope`.

### `/pell:start-work <KEY>`

Fetch a Jira ticket, create a properly-named local branch (`<KEY>-<sentence-case-description>`), and optionally assign / transition the ticket. Read-only against Jira by default — side-effects only fire when you pre-authorize inline or answer `y` to a named per-action prompt.

**Usage:**

```
/pell:start-work RRS-1020
/pell:start-work RRS-1020 call it Fixing-cart-bug          # override the derived description
/pell:start-work RRS-1020 assign to me                     # pre-authorize assignment
/pell:start-work RRS-1020 yeah move it to in-progress      # pre-authorize transition
/pell:start-work RRS-1020 assign to me and move to in-progress
/pell:start-work RRS-1020 don't touch jira                 # branch only, no Jira side-effects
/pell:start-work RRS-1020 --reset                          # re-prompt cached transition for this project
```

**Behavior:**

1. Parses `<KEY>` and any inline pre-authorizations from `$ARGUMENTS`
2. Fetches the ticket via the Atlassian Jira MCP (cloud_id cached transparently on first use)
3. Pre-flight: aborts if not in a git repo or the working tree is dirty; offers to switch to an existing branch for the same key
4. Derives a sentence-case-with-hyphens description from the Jira summary; asks you to accept, override, or cancel
5. `git checkout -b <KEY>-<description>` from your current branch (no base switching)
6. Optionally assigns and transitions the ticket — each as its own `y/n` prompt with the specific status name, or pre-authorized inline
7. Reports what changed

**Side-effects:** branch creation requires confirmation; Jira changes are strictly opt-in. Never commits, pushes, or opens a PR.

### `/pell:from-ticket <JIRA-KEY> [freeform context]`

Composes the full pre-implementation workflow in one command: fetches the Jira ticket and its connections, runs the `/pell:scope` readiness check, creates a branch via `/pell:start-work`, then hands off to `superpowers:brainstorming` → `superpowers:writing-plans` for the design spec and implementation plan.

```
/pell:from-ticket RRS-1020
/pell:from-ticket RRS-1020 assign to me, move it to In Progress
/pell:from-ticket RRS-1020 skip start-work, design only
/pell:from-ticket RRS-1020 plan only         # resume from existing spec
/pell:from-ticket RRS-1020 skip scope        # bypass the readiness check
/pell:from-ticket RRS-1020 --reset           # delete artifacts and start over
```

**Side effects:** delegated to the dispatched stages. `from-ticket` itself does not mutate Jira, commit, push, or open PRs. `--reset` deletes prior `docs/superpowers/specs/<KEY>-*.md` and `plans/<KEY>-*.md` files after one consolidated confirmation.

**When `superpowers` is missing:** falls back to a lightweight inline substitute (3 questions, writes a starter spec) so the user still leaves the command with a useful artifact. Install `superpowers@claude-plugins-official` for the full design + plan workflow.

---

## Reviewing code

The single-dimension reviewers (`correctness`, `quality`, `security`, `test`) share one usage shape and run against either local changes or a Bitbucket PR. The composites (`local-review`, `four-pass-review`) run all four at once. Expect four reviewer subagents per composite run, each at the orchestrator's model; pass `skip tests` to drop the test-coverage pass and run three.

In PR mode, every reviewer works from your local clone. The command runs `git fetch origin <source> <destination>`, diffs `origin/<destination>...origin/<source>`, and the reviewers read the PR's code at its head commit with `git show` / `git grep`. Your checked-out branch doesn't matter, and `git fetch` touches no local branch or working-tree file. If the clone isn't the PR's repo, the PR is from a fork, or there's no clone, the command says so in one line and uses Bitbucket instead. The diff goes to the reviewers as a file inside `.git` rather than pasted into each prompt; under `use bitbucket`, each reviewer fetches it from Bitbucket itself.

### `/pell:correctness-review`

Single-dimension review for correctness only. Surfaces logic errors, off-by-one bugs, broken invariants, missing error handling at real boundaries, race conditions, regressions, and CLAUDE.md violations.

**Usage:**

```
/pell:correctness-review                                         # reviews `git diff HEAD`
/pell:correctness-review --staged                                # reviews staged changes only
/pell:correctness-review src/api/handlers/                       # reviews changes under a path
/pell:correctness-review vrs_default#42                          # reviews Bitbucket PR
/pell:correctness-review https://bitbucket.org/.../pull-requests/42
/pell:correctness-review 42 use bitbucket                        # PR mode, diff and context from Bitbucket
```

**Output:** markdown report grouped by severity (`blocker` / `major` / `minor` / `nit`). Read-only — never modifies your code, the PR, or Jira.

### `/pell:quality-review`

Single-dimension review for code quality. Looks at readability, naming, duplication, dead code, premature abstraction, and especially adherence to repo conventions (CLAUDE.md, `.editorconfig`, `.csharpierrc`, surrounding code patterns).

**Usage:** same shape as `/pell:correctness-review`.

**Output:** markdown report grouped by severity (`major` / `minor` / `nit`). Read-only.

### `/pell:security-review`

Single-dimension review for security. Looks for injection (SQL, command, XSS, template), authn/authz gaps, secret leakage, unsafe deserialization, missing input validation at trust boundaries, crypto misuse, CSRF/CORS misconfig, OWASP top-10 patterns, and PII handling.

**Usage:** same shape as `/pell:correctness-review`.

**Output:** markdown report grouped by severity (`critical` / `high` / `medium` / `low` / `nit`). Read-only.

### `/pell:test-review`

Single-dimension review for test adequacy. Judges the *tests*, not the production code: untested new behavior, tests that can't fail (assertion-free, tautological, or asserting only on mocks — the mock/prod-divergence trap), happy-path-only coverage, wrong-layer tests, and flaky patterns. Does not demand tests for behavior-free changes (renames, formatting, config).

**Usage:** same shape as `/pell:correctness-review`.

**Output:** markdown report grouped by severity (`major` / `minor` / `nit` — no blocker tier; a missing test isn't a production blocker). Read-only.

### `/pell:local-review`

Composite — runs the correctness, quality, security, and test-coverage reviewers against local uncommitted changes (add `skip tests` to drop the test-coverage pass). Each reviewer reads `CLAUDE.md` and convention files to ground findings in the repo's actual style. Offers to apply suggested fixes in-place.

**Usage:**

```
/pell:local-review                          # all uncommitted (staged + unstaged) — the default
/pell:local-review --staged                 # staged only
/pell:local-review --uncommitted            # unstaged only
/pell:local-review --range main..HEAD       # changes between two refs
/pell:local-review src/components/          # restrict to a path
/pell:local-review skip tests               # drop the test-coverage pass
/pell:local-review focus on the new auth module
```

**Behavior:**

1. Resolves the diff scope from `$ARGUMENTS`
2. Dispatches the reviewer agents in parallel — correctness, quality, security, and test-coverage (opt out via `skip tests`) — each discovers CLAUDE.md and conventions on its own
3. Renders a unified report grouped by dimension and severity
4. Asks which severity threshold to apply as fixes: same selection menu as `/pell:four-pass-review`

**Output:** markdown report + optional in-place file edits. Never commits.

### `/pell:four-pass-review <PR>`

Composite — runs the correctness, quality, security, and test-coverage reviewers in parallel against a Bitbucket PR with linked Jira context (add `skip tests` to drop the test-coverage pass). Aggregates findings into a unified report. Offers a run-marker comment on the PR — one general comment naming the passes that ran and the per-dimension counts, no verdict — then offers to post each finding as an inline comment.

`/pell:three-pass-review` still works as a deprecated alias: it prints a rename notice and forwards its arguments to this command. It will be removed in a future release.

**Usage:**

```
/pell:four-pass-review vrs_default#42
/pell:four-pass-review https://bitbucket.org/pellsoftware/vrs_default/pull-requests/42
/pell:four-pass-review 42                                       # if cwd is the target repo's checkout
/pell:four-pass-review 42 skip jira                             # don't prompt for Jira if no key found
/pell:four-pass-review 42 skip tests                            # drop the test-coverage pass
/pell:four-pass-review 42 use bitbucket                         # diff and context from Bitbucket instead of your local clone
/pell:four-pass-review 42 skip marker                           # don't offer the run-marker comment
/pell:four-pass-review 42 --dry-run                             # render everything, post nothing
```

**Behavior:**

1. Resolves the PR identifier
2. Fetches PR data from Bitbucket, then the PR's branches into your local clone, and diffs them there (falls back to Bitbucket's diff when the clone can't serve it)
3. Searches PR title, source branch (GitFlow-aware), and description for a Jira key. Prompts the user if none found
4. Fetches the linked Jira ticket
5. Detects WIP/draft PRs and asks for confirmation before proceeding
6. Dispatches the reviewer agents in parallel — correctness, quality, security, and test-coverage (opt out via `skip tests`)
7. Renders a unified report grouped by dimension and severity
8. Offers a run-marker comment on the PR, default yes — passes run plus per-dimension counts, no verdict and no finding text. `skip marker` suppresses the offer; `post marker` posts without asking
9. Asks which severity threshold (if any) to post as inline comments: `blockers-only`, `major+`, `minor+` (default), `all`, `select`, or `no`

**Output:** markdown report + optional run-marker comment + optional Bitbucket inline comments.

### `/pell:address-review <PR>`

The receiving end of `/pell:four-pass-review`. Pulls the review comments back off one of your Bitbucket PRs so you can triage and respond to each. Lists inline + general comments grouped by file, then walks each through apply-a-fix / reply / skip — reusing `/pell:local-review`'s fix-application discipline. Never commits, never pushes, never resolves threads.

**Usage:**

```
/pell:address-review 1042
/pell:address-review vrs_default#1042
/pell:address-review https://bitbucket.org/pellsoftware/vrs_default/pull-requests/1042
/pell:address-review 1042 unresolved             # only open threads
/pell:address-review 1042 since last push        # only comments newer than your last push
/pell:address-review 1042 from Dana              # only a given reviewer's comments
/pell:address-review 1042 --dry-run              # just list the comments, no triage
/pell:address-review 1042 use bitbucket          # fetch surrounding code via MCP for fixes
```

**Behavior:**

1. Resolves the PR identifier + context source
2. Fetches PR metadata + all comment pages from Bitbucket
3. Drops deleted/draft comments and `/pell:four-pass-review` run markers; groups the rest by file (inline) plus a General bucket. Default scope is **all comments**, narrowable client-side (`unresolved`, `since last push`, `from <name>`)
4. Per-comment triage — you drive `fix` / `reply` / `skip` (or a bulk verb like `all fix`)
5. Applies only concrete, mechanical fixes to the working tree (never weakens tests, never guesses); drafts thread replies for confirmation before posting

**Output:** grouped comment list + optional working-tree edits + optional inline replies. A reply does **not** resolve the thread, and the command never resolves one; that stays a manual UI step.

**Side-effects:** fixes touch the working tree only (never commits/pushes — that's `/pell:finish-work`); replies post only on per-comment confirmation. Authorship isn't enforced.

### `/pell:review-queue [repo …]`

Find the open Bitbucket PRs where you're a requested reviewer, then jump straight into reviewing one — the reviewer-role mirror of `/pell:my-tickets` (list, then chain). Pass one or more repos to narrow the list to those; pass nothing to see the whole workspace. Read-only: picking a PR hands off to a review command.

**Usage:**

```
/pell:review-queue                          # the whole pellsoftware workspace
/pell:review-queue atlasviewapp             # just one repo
/pell:review-queue atlasviewapp rrs-web     # a couple of repos
/pell:review-queue unapproved               # hide PRs you've already approved
/pell:review-queue newest first             # flip the default oldest-first ordering
/pell:review-queue --reset                  # re-resolve your cached Atlassian account id
```

**Behavior:**

1. Lists every OPEN PR in the workspace where you're a reviewer in one paginated call (`listMyBitbucketReviewRequests`), then narrows to the repos you passed, if any
2. Applies `from <name>` and `unapproved` client-side; `unapproved` reads approval state from the same listing, using your account id from `atlassianUserInfo` (cached in `pell-config.json`)
3. Fetches each remaining PR's source and target branch (parallel batches), since the listing omits them
4. Renders a numbered list grouped by repo, oldest-waiting first; drafts marked `[draft]`
5. Reply with a number to chain into `/pell:four-pass-review` (or `<n> correctness|quality|security|test` for a lighter single-dimension pass)

**Output:** numbered PR list. **Side-effects:** read-only except the chained review you pick (plus the account-id cache write). Needs the Atlassian plugin connection.

---

## Auditing a whole repo

### `/pell:repo-review`

Whole-repo code-quality audit. Walks the codebase, dispatches `repo-quality-reviewer` sub-agents in parallel, and aggregates findings into one report. Looks for duplicated logic, dead code, convention drift, oversized files, tight coupling, and ignored warnings. Read-only — never modifies files.

**Usage:**

```
/pell:repo-review                                     # quick scan (~50 recent files)
/pell:repo-review --standard                          # broader scan (~250 files)
/pell:repo-review --full                              # walk the entire repo
/pell:repo-review src/api                             # restrict to a path
/pell:repo-review focus on the auth module            # freeform context biases agents
/pell:repo-review --full skip tests
```

**Behavior:**

1. Walks the repo (recency-weighted from `git log` in quick/standard, full `git ls-files` for `--full`), applies a deny-list for generated/vendor paths
2. Chunks files by language and dispatches up to ~12 parallel `repo-quality-reviewer` agents
3. Aggregates findings, dedupes by `(finding, fix)` text across chunks (so a pattern repeated in N files renders once with all locations)
4. Renders a markdown report grouped by severity (`major` / `minor` / `nit`)

**Side-effects:** none — read-only by design.

### `/pell:repo-security-review`

Whole-repo security audit. Same orchestration shape as `/pell:repo-review` but dispatches `repo-security-reviewer` agents. Each agent runs two passes per file: a regex scan for sensitive data (SSNs, credit cards, API keys, JWTs, private keys, driver's license patterns) followed by code-level vulnerability review (XSS, SQLi, path traversal, hardcoded credentials, crypto misuse, PII logging).

**Usage:** same shape as `/pell:repo-review` (path scope, `--quick`/`--standard`/`--full`, freeform).

**Output policy:** findings include the **literal matched value** for sensitive-data hits — this is a deliberate trade-off so you can verify a hit is real rather than a false positive. Treat the output as sensitive — don't paste it into chat or PR comments without consideration.

**Side-effects:** none — read-only.

---

## Finishing up

### `/pell:finish-work`

Close out a branch by opening a Bitbucket PR and (only on explicit consent) transitioning the linked Jira ticket and adding a PR-link comment. Read-only against Jira by default; PR creation is always confirmed even when other actions are pre-authorized.

**Usage:**

```
/pell:finish-work                                          # uses current branch, infers Jira key
/pell:finish-work RRS-1020                                 # explicit key (rare — usually inferred)
/pell:finish-work into develop                             # override base branch
/pell:finish-work title: "Fix cart quantity update"        # override PR title
/pell:finish-work push it and move to in review            # pre-authorize push + transition
/pell:finish-work don't touch jira                         # PR only, no Jira side-effects
/pell:finish-work skip the comment                         # PR + transition, no Jira comment
/pell:finish-work --reset                                  # re-prompt cached "in_review" transition
```

**Behavior:**

1. Parses args + inline pre-authorizations from `$ARGUMENTS`
2. Resolves the Jira key from `$ARGUMENTS` or the current branch name (`<KEY>-*` shape from `/pell:start-work`)
3. Fetches the ticket + resolves the base branch (`git symbolic-ref refs/remotes/origin/HEAD` → config → ask)
4. Pre-flight: offers to push if the branch has unpushed commits or no upstream; detects an already-open PR for the source branch and offers to skip create
5. Creates the Bitbucket PR after a confirmation that names the title, source, and target — **always** confirmed, even with pre-auth
6. Optionally transitions the ticket to the project's "in review" status (discovered + cached on first use per project, like `/pell:start-work`)
7. Optionally adds a comment to the ticket with the PR URL

**Side-effects:** PR creation always confirmed; push, Jira transition, and comment are opt-in (per-action `y` or inline pre-auth). Never merges, approves, or closes anything.

### `/pell:wrap-up [freeform context]`

Closes out a branch in one command: runs `/pell:local-review` on the working tree, offers to commit any review fixes (or pre-existing uncommitted work), then dispatches `/pell:finish-work` to push, open the PR, and transition Jira. Thin orchestrator — all side-effect prompts come from the dispatched stages, except the commit gate which `/pell:wrap-up` owns.

```
/pell:wrap-up
/pell:wrap-up apply minor+                              # auto-apply review fixes at minor+ severity
/pell:wrap-up skip review, push it                     # already reviewed; push + open PR
/pell:wrap-up apply major+, into develop, comment with PR link
/pell:wrap-up auto-commit, commit message: "fix per review"
```

**Side effects:** all delegated to the dispatched stages, with one exception: the commit gate between review and finish-work is gated on a y/n prompt (or pre-auth via `auto-commit`). `wrap-up` itself never mutates Jira, pushes, opens PRs, or modifies the working tree beyond the staged commit.

**Skip flags:** `skip review` / `already reviewed` / `no review` skips Stage A. `skip tests` is forwarded to Stage A and drops the test-coverage pass there.

---

## Auto-invoked skills

These are description-matched — Claude invokes them automatically when the task fits, no slash command needed.

### `frontend-router`

Fires at the start of UI/frontend work (new components, pages, redesigns, marketing surfaces). Routes the work to `/frontend-design:frontend-design` if the plugin is installed, otherwise notifies the user it would help and asks whether to install or proceed without it. Notify-don't-force per the architecture spec.

To install the recommended companion:

```
/plugin install frontend-design@claude-plugins-official
```

The skill is deliberately quiet about pure bug fixes, refactors, tests, and non-visual frontend work — it only triggers when the deliverable is something a human will look at.

### `init-client-repo`

Fires when you give a Bitbucket repository link for a new client project and ask to initialize, set up or start it from the Pell Web App Framework ("here's the repo for the next client"). Checks that is what you mean and invokes `/pell:init-client-repo` with your words. It never clones, creates or pushes anything itself, and stays quiet when a Bitbucket link is given for anything else, such as reviewing a PR or mapping an existing repo.

### `design-intake`

Fires inside a client fork of the Pell Web App Framework (a repo with `client.yaml` and `docs/project/`) when you say "start intake for this fork", "the intake sheet is approved", "I picked direction B", or "continue intake", or when the repo-standup orchestrator calls it. It turns the client's Scope of Work into numbered requirements, personas, generated entities with their links and roles, a client theme, a prototype on contract-first stubs, and tagged acceptance tests. Each run does the next stage that isn't blocked, then stops. It waits only at two checkpoints: the intake sheet (the engineer approves or corrects it) and the direction pick (the engineer chooses a look). Everything it writes is internal, for the Pell engineer who owns the project.

The skill writes and commits inside the fork without `(y/n)` prompts, because the orchestrator runs it unattended; it pushes only to the client repo. It never deletes a migration: each model change gets an additive one, and it asks you to regenerate `Initial` before the first deployment. It dispatches `intake-analyst` and `design-director` (below), plus `conductor-implementer` and `conductor-design-steward`. A run picks up from the files in the fork alone. Every call ends with one outcome line for the orchestrator (`design-intake: ran stage <n> <name>`, `waiting on <path>`, `done` or `stopped: <reason>`); a prototype or acceptance unit that fails its checks three times is parked with an open question, and the stage moves on.

Stages 7 and 8 keep their shared briefs and running figures in `docs/project/stage-<n>/`, and are sized before they start: you get the estimate, and the run goes on. A prototype unit takes at most three screens, every dispatch names its model, never above Opus, and a unit paused part way resumes on `main`'s tip.

### `repo-standup`

Fires when you say "start repo standup" or "continue the build", or run `/pell:repo-standup`. It works out where the run stands from the fork's files alone and carries on: design intake, then the build loop, hardening and the handoff. The full run, the push guard, the checkpoints and the handoff are described under [`/pell:repo-standup`](#pellrepo-standup). It dispatches `handoff-writer` (below), design intake's agents through the `design-intake` skill, and the `conductor-*` workers.

The skill writes, commits and pushes in the fork without `(y/n)` prompts; its only push is `git push origin main` to the client repo, which its guard enforces.

---

## Composable building blocks (sub-agents)

The reviewers are also exposed as composable agents — any current or future command in the `pell` plugin can dispatch them:

| Agent | `subagent_type` | Returns |
|-|-|-|
| Correctness reviewer | `correctness-reviewer` | JSON: `{findings: [{severity, file, line, finding, fix}], summary}` |
| Quality reviewer | `quality-reviewer` | Same shape |
| Security reviewer | `security-reviewer` | Same shape |
| Test-coverage reviewer | `test-reviewer` | Same shape |
| Repo quality reviewer | `repo-quality-reviewer` | Same shape, with optional `also_in` for cross-file findings within a chunk |
| Repo security reviewer | `repo-security-reviewer` | Same shape |
| Repo mapper | `repo-mapper` | `{coordinates, low_confidence, gaps, summary}` — not findings; produces the repo's Jira/Confluence/Drive/Bitbucket coordinates, not a review |
| Ticket code mapper | `ticket-code-mapper` | `{areas, unmapped, summary}` — not findings; maps the code a cluster of tickets touches, for `/pell:groom` |
| Ticket code auditor | `ticket-code-auditor` | `{findings: [{category, severity, title, evidence, question, code_note, suggestion, related_tickets, thread_status}], touched, thread_read, thread_overlaps, summary}` |
| Intake analyst | `intake-analyst` | `{files, questions, summary}` — not findings; writes the design-intake project pack (requirements, personas, entity specs, roles, intake sheet), carries the engineer's corrections into it, and declares the approved links |
| Design director | `design-director` | `{files, questions, summary}` — not findings; writes the brand capture and design brief, the direction themes, and the locked client theme for design-intake |
| Handoff writer | `handoff-writer` | `{files, questions, summary}` — not findings; pinned to `model: sonnet`; writes the repo-standup handoff (`handoff.md`, a demo script per persona, the prose in `cost-report.md`) from files that already exist and computes no number |

This is the foundation of the workflow composers: commands like `/pell:wrap-up` dispatch these without re-implementing review logic.

---

## Design principles

The full architecture spec lives at [`docs/specs/2026-05-27-pell-skills-architecture.md`](docs/specs/2026-05-27-pell-skills-architecture.md). Highlights:

- **Skills as building blocks.** Single-dimension reviewers are independent commands AND composable agents. Composites are thin orchestrators on top
- **Reviewers surface everything.** No pre-filtering. Findings come with severity; the consumer (a human, or an orchestrating composite) decides what's actionable
- **Read-only by default.** Every side effect — modifying files, posting comments, transitioning tickets, creating branches — is gated on a `(y/n)` prompt that names exactly what will change
- **Freeform context wins.** `$ARGUMENTS` is parsed as natural language. `/pell:four-pass-review 42 use bitbucket not LFS` works because the command reads intent, not flags
- **Notify, don't force, for external dependencies.** When a Pell skill wants to invoke `superpowers:brainstorming` or `frontend-design:frontend-design` and they're not installed, the user is told — never forced
- **Local clone by default for context.** Reviewers assume you're working in a clone of the target repo: the working tree in local mode, the PR's fetched branch in PR mode. The `use bitbucket` override flips to remote fetch when needed, and PR mode falls back to it on its own when the clone doesn't match the PR

---

## Contributing

**When to build a skill:** if you find yourself using the same workaround twice, hand-rolling a bespoke tool for a problem someone else might hit, or walking through the same manual workflow on every ticket — that's a skill waiting to be written. Skills are how Pell engineers' tribal knowledge becomes shared leverage. If it would have saved you five minutes the second time, it'll save the team hours over a quarter.

See [`CLAUDE.md`](CLAUDE.md) for conventions when adding a new command, agent, or skill. The TL;DR:

1. **Everything goes into `plugins/pell/`** — don't add new plugin directories or new marketplace entries
2. **Mirror an existing command** when adding one. If you find yourself inventing a new pattern, update the spec first
3. **Update the docs in the same commit** — this README (command table, per-command section, agent/skill lists), [`plugins/pell/README.md`](plugins/pell/README.md), and §12 of the architecture spec. See [Housekeeping](CLAUDE.md#housekeeping--update-the-docs-in-the-same-change) for the full checklist
4. **Bump the version** in `plugins/pell/.claude-plugin/plugin.json` — minor for a new command/agent/skill, patch for a fix. The plugin cache is keyed by version, so a change without a bump ships to nobody
5. **Validate before pushing:** `claude plugin validate ./plugins/pell`
6. **Test the reload loop:** `/plugin marketplace update pell-skills && /reload-plugins`, then invoke the new command and observe

Open a PR. The team uses these tools daily, so feedback is fast.

---

## Repo layout

```
pell_skills/
├── .claude-plugin/marketplace.json     # lists `pell` only
├── CLAUDE.md                            # instructions for any Claude session in this repo
├── docs/specs/                          # architectural specs
└── plugins/pell/                        # the one plugin
    ├── commands/                        # slash commands
    ├── agents/                          # composable sub-agents
    └── skills/                          # auto-invoked skills (description-matched)
```
