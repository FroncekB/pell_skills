# pell

Pell Software's Claude Code toolkit. One plugin, many skills. Install once, get the whole kit.

> **Full command reference lives in the [marketplace root README](../../README.md).** This file is a thin index so it doesn't drift — usage examples, behavior, and setup are documented once, at the root.

## Commands

### Repo setup

| Command | What it does |
|-|-|
| `/pell:map-repo [refresh \| verify \| PROJECT-KEY]` | Map this repo's Jira, Confluence, Drive, and Bitbucket coordinates into a committed `docs/pell/context.md`; optionally build the project SOW at setup time. `verify` re-checks for drift. Read-only against every remote system. |
| `/pell:init-client-repo <bitbucket link> [name "<display>"] [logo <path>] [ref <branch>] [--dry-run] [--reset]` | Start a client's Bitbucket repo from the Pell Web App Framework: clone it, fork the framework into it under the client's name, run and check it locally, then commit on `main`, create `staging`, push both and block force pushes and deletion on them. Read-only until you confirm the plan; saving the repos folder and creating the repo are each gated separately. |

### Review primitives (single-dimension, read-only)

| Command | What it does |
|-|-|
| `/pell:correctness-review [<PR-or-local>]` | Logic errors, broken invariants, missing error handling, regressions. |
| `/pell:quality-review [<PR-or-local>]` | Readability, naming, duplication, convention adherence. |
| `/pell:security-review [<PR-or-local>]` | Injection, authn/authz, secrets, OWASP top-10. |
| `/pell:test-review [<PR-or-local>]` | Test adequacy — untested behavior, tests that can't fail, missing edge/error coverage. |

### Review composites (multi-dimension, optional side effects)

| Command | What it does |
|-|-|
| `/pell:four-pass-review <PR>` | All reviewers in parallel against a Bitbucket PR with Jira context; offers a run-marker comment, then inline PR comments. |
| `/pell:local-review` | All reviewers against local uncommitted changes; offers in-place fixes. |

Both composites run all four reviewers by default — correctness, quality, security, and test coverage — so expect four reviewer subagents per run. Pass `skip tests` to drop the test-coverage pass. `/pell:three-pass-review` remains as a deprecated alias that prints a rename notice and forwards to `/pell:four-pass-review`; it will be removed in a future release.

The receiving end of review:

| Command | What it does |
|-|-|
| `/pell:address-review <PR>` | Pull review comments back off your PR and triage each — apply mechanical fix in-place / reply on the thread / skip. Never commits, pushes, or resolves threads. |

Finding PRs to review:

| Command | What it does |
|-|-|
| `/pell:review-queue [repo …]` | List open PRs where you're a requested reviewer (one repo or the whole workspace), then chain into a review on the one you pick. Read-only. |

### Repo-wide audits (read-only)

| Command | What it does |
|-|-|
| `/pell:repo-review` | Whole-repo quality audit — duplication, dead code, convention drift, oversized files. |
| `/pell:repo-security-review` | Whole-repo security audit — sensitive-data scan + code-vuln review. |

### Jira ops

| Command | What it does |
|-|-|
| `/pell:my-tickets` | List open Jira tickets assigned to you; chain into start-work. |
| `/pell:triage <KEY>` | List unclaimed tickets in a project; claim / start / view per ticket. |
| `/pell:related [KEY]` | Show a ticket's connection graph (links, subtasks, PRs). Read-only. |
| `/pell:precheck [KEY \| idea]` | Check if work is already filed / built / in-flight — similar tickets, repo impl, open PRs, merged commits. Gated link/comment. Read-only by default. |
| `/pell:scope [KEY \| PROJECT]` | Place a ticket in a synthesized project SOW (cached at `docs/pell/sow-<PROJECT>.md`) and run a Definition-of-Ready check. Gated "questions for the reporter" comment. Read-only by default. |
| `/pell:groom [EPIC-KEY \| KEYS \| PROJECT-KEY \| jql]` | Audit a batch of tickets against the code as a technical architect and business analyst — requirement gaps, code conflicts, blast radius, cross-ticket collisions, better approaches, missed business requirements — with `file:line` or quoted-ticket evidence. Renders every draft, then posts comments split into questions, a suggested approach, and code notes (marked as Claude-generated) only to the tickets you pick, and offers `relates to` links between collided tickets. |
| `/pell:start-work <KEY>` | Fetch a ticket, create a branch, optionally assign / transition. |
| `/pell:finish-work` | Open a Bitbucket PR; optionally transition Jira + comment the PR link. |

### Workflow composers

| Command | What it does |
|-|-|
| `/pell:from-ticket <KEY>` | Ticket → branch → brainstorm → plan (via superpowers, with inline fallback). |
| `/pell:wrap-up` | local-review → commit gate → finish-work. |

## Auto-invoked skills (description-matched)

- `frontend-router` — routes UI work to `frontend-design` (notify-don't-force).
- `init-client-repo` — routes a Bitbucket repo link for a new client project to `/pell:init-client-repo`; never does the work itself.
- `repo-standup` — builds a client project from the Pell Web App Framework end to end: it forks the framework through `/pell:init-client-repo`, installs a push guard, runs design intake, builds every requirement one unit at a time, hardens the result and writes the handoff for the owning engineer. Every session takes the prompt `/pell:repo-standup` in the fork's folder with auto mode on. It writes, commits and pushes in the fork without `(y/n)` prompts, and its only push is `git push origin main` to the client repo, which the guard enforces. It waits only at design intake's two checkpoints. It checks first that the session runs in the fork's own checkout, not a linked worktree. Every worker dispatch names its model, never above Opus. An engineer's pause stops the workers and leaves the unit branch, and the next session resumes from the part-way commit. The guard no longer refuses ordinary commands that only mention `push`. Its Node tests are in `tests/repo-standup/`, outside the plugin.
- `design-intake` — runs inside a client fork of the Pell Web App Framework and does the next design-intake stage (sources, extract, generate, brief, directions, lock, prototype, acceptance), then stops. It waits only at two checkpoints: the intake sheet and the direction pick. It writes and commits in the fork without `(y/n)` prompts, because the orchestrator runs it unattended, and pushes only to the client repo. Stage 3 declares the approved links between entities in the specs, and adds migrations rather than regenerating `Initial`, which it leaves to the engineer before the first deployment. Each call checks that it runs in the fork's own checkout, keeps its work in a stage folder, names each worker's model, caps a prototype unit at three screens, and resumes a part-way unit on main's tip. Each call ends with one `design-intake: ...` outcome line, and a prototype or acceptance unit that fails its checks three times is parked with an open question.

## Agents (composable building blocks)

Diff-based reviewers (dispatched by the composites, reusable by any future command):

- `correctness-reviewer` · `quality-reviewer` · `security-reviewer` · `test-reviewer`

Repo-based reviewers (dispatched by the repo audits):

- `repo-quality-reviewer` · `repo-security-reviewer`

Project scoper (dispatched by `/pell:scope` when the SOW cache is missing or stale, and by `/pell:map-repo` at setup time; `(y/n)`-gated before dispatch because the walk is the most expensive thing the plugin does):

- `sow-builder` — returns `{sow_markdown, sources, stats, summary}` rather than findings; it produces a document, not a review. Pinned to `model: sonnet` — one of two agents (with `handoff-writer`) that do not inherit the orchestrator's model, because its work is mechanical.

Repo mapper (dispatched by `/pell:map-repo`):

- `repo-mapper` — returns `{coordinates, low_confidence, gaps, summary}` rather than findings; it produces the repo's Jira/Confluence/Drive/Bitbucket coordinates, not a review.

Ticket groomers (dispatched by `/pell:groom`):

- `ticket-code-mapper` — returns `{areas, unmapped, summary}` rather than findings; it maps the code a cluster of tickets touches, not a review.
- `ticket-code-auditor` — returns findings tagged `requirement-gap / code-conflict / blast-radius / collision / approach / business-gap` with `blocker / major / minor / nit` severity, each grounded in `file:line` evidence (business gaps may quote the ticket instead), plus a `thread_status` for questions already on the ticket.

Design intake producers (dispatched by the `design-intake` skill):

- `intake-analyst` — turns the converted SOW and documents into the project pack (cited requirements, glossary, personas, workflows, entity specs, default roles, the intake sheet), carries the engineer's corrections back into it, and declares the approved links in the specs. Returns `{files, questions, summary}` rather than findings, because it writes files.
- `design-director` — brand capture and design brief, two or three direction themes on the client's own screens, and the lock into the client theme. Returns `{files, questions, summary}` rather than findings, because it writes files.

Repo-standup handoff writer (dispatched by the `repo-standup` skill in phase 9, and at every other stop but the guard check's and the engineer's pause):

- `handoff-writer` — writes `handoff.md`, a demo script per persona and the prose around `cost-report.md`'s tables from files that already exist, and computes no number. Returns `{files, questions, summary}` rather than findings, because it writes files. Pinned to `model: sonnet`, the second agent that does not inherit the orchestrator's model, because its work is mechanical.

`conductor-design-steward` also has a screenshot mode, used by `design-intake`, that reviews a `screens-output/` run from the framework's screenshot harness.

The reviewers return structured JSON: `{findings: [{severity, file, line, finding, fix}], summary}`. The repo-based reviewers may add an optional `also_in` array on a finding to list other locations where the same issue recurs.

## Severity scales

Each dimension uses its own scale; reviewers surface everything (no pre-filtering) and the consumer triages.

| Dimension | Severities |
|-|-|
| Correctness | `blocker` / `major` / `minor` / `nit` |
| Quality | `major` / `minor` / `nit` |
| Security | `critical` / `high` / `medium` / `low` / `nit` |
| Test coverage | `major` / `minor` / `nit` |

## Prerequisites

**MCP server:**

- **Atlassian MCP v2** (`plugin:atlassian:atlassian`, OAuth, `https://mcp.atlassian.com/v2/mcp`) — one connection for Jira, Confluence, and Bitbucket. Every Jira-ops command, every PR-mode review, `four-pass-review`, `address-review`, `review-queue`, `finish-work`, `related`, and `precheck`.

Install it with `/plugin install atlassian@claude-plugins-official` and sign in once. The separate API-token `atlassian-bitbucket` connection is no longer used.

**A local clone of the repo under review** is the default for PR-mode reviews. The command fetches the PR's branches (`git fetch` updates remote-tracking refs only), diffs them, and the reviewers read the PR's code with `git show` / `git grep`, whatever branch you have checked out. Without a matching clone, or with `use bitbucket`, the diff and code come from Bitbucket instead. See the [marketplace root README](../../README.md) for setup and migration.

**Optional plugin dependencies** (notify-don't-force — the command/skill skips or substitutes inline when absent):

- **superpowers** — `/pell:from-ticket` dispatches `superpowers:brainstorming` → `writing-plans` for the design/plan stage. Without it, from-ticket runs a lightweight inline design pass instead.
- **frontend-design** — `frontend-router` routes UI work to it. Without it, the skill notifies and steps aside.
