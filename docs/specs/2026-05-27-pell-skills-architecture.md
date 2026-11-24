# Pell Skills — Architecture Spec

**Status:** implemented — conventions stable; see §12 for build status. Remaining gaps tracked in [`2026-05-28-pell-toolkit-improvements-plan.md`](2026-05-28-pell-toolkit-improvements-plan.md).
**Author:** Brandon Froncek + Claude
**Date:** 2026-05-27

## Purpose

Establish the conventions shared across every Pell Software plugin so that individual plugin specs (Bucket 1 Jira ops, Bucket 2 house style, Bucket 3 feature composers) can focus on what's unique to them rather than re-debating common questions.

## 1. Plugin organization

**Decision: one giant plugin called `pell` that contains every Pell workflow.**

A single plugin under `plugins/pell/` houses all commands, skills, and agents. One install command, full kit. Tradeoffs:

- ✅ One install, full toolkit (`/plugin install pell@pell-skills`)
- ✅ All Pell workflows version together — easy to keep coherent
- ✅ No cross-plugin dependency dance — every internal reference is in-process
- ✅ Single namespace `/pell:*` is clean and discoverable
- ❌ Users can't easily install just a subset
- ❌ Plugin is large — but Claude Code only loads skill/command bodies on invoke, so cost is low at idle

## 2. Naming convention

**Decision: invocation is `/pell:<command>` — no command-name doubling.**

The plugin is named `pell`; each command file inside `commands/` is named after the action it performs. Examples:

| Command file | Invocation |
|-|-|
| `commands/start-work.md` | `/pell:start-work RRS-1020` |
| `commands/triage.md` | `/pell:triage` |
| `commands/finish-work.md` | `/pell:finish-work RRS-1020` |
| `commands/correctness-review.md` | `/pell:correctness-review <PR-or-local>` |
| `commands/quality-review.md` | `/pell:quality-review <PR-or-local>` |
| `commands/security-review.md` | `/pell:security-review <PR-or-local>` |
| `commands/four-pass-review.md` | `/pell:four-pass-review <PR>` |
| `commands/three-pass-review.md` | `/pell:three-pass-review <PR>` — deprecated alias, forwards to `four-pass-review` |
| `commands/local-review.md` | `/pell:local-review` |
| `commands/from-ticket.md` | `/pell:from-ticket RRS-1020` |
| `commands/wrap-up.md` | `/pell:wrap-up` |

Skills (auto-invoked) live in `skills/<name>/SKILL.md`. Agents (composable) live in `agents/<name>.md`.

## 3. Existing plugin migration

The current `three-pass-review` and `local-review` plugins get **merged into `pell`** rather than renamed independently. Concretely:

1. Their command bodies move to `plugins/pell/commands/three-pass-review.md` and `commands/local-review.md` (the PR composite has since been renamed `four-pass-review`; see §8 and §11)
2. Their agents move to `plugins/pell/agents/` (deduplicated — one unified version per dimension)
3. The standalone `plugins/three-pass-review/` and `plugins/local-review/` directories are deleted
4. The marketplace.json entries collapse into a single entry for `pell`

## 4. Internal references (formerly "cross-plugin dependencies")

Since everything lives in one plugin, references between commands/skills/agents are internal — no install-time dependency dance. Four patterns:

### 4.1 Dispatching an internal agent

A command can dispatch a sibling agent:

```
Agent(subagent_type="pell:correctness-reviewer", ...)
```

The `pell:` prefix is automatic because the agent lives in the same plugin.

### 4.2 Invoking another internal command

A command's body can instruct: "Now invoke `/pell:start-work` to handle the Jira side." Same plugin namespace, no install check needed.

### 4.3 External plugin dependencies (superpowers, frontend-design, etc.)

Some Pell skills will lean on third-party plugins:
- `pell:frontend-router` nudges Claude toward `/frontend-design:frontend-design`
- `pell:from-ticket` invokes `/superpowers:brainstorming` and `/superpowers:writing-plans`

**Policy: notify, don't block.** When a Pell command would invoke a missing external plugin, it tells the user and offers options — never halts or forces install:

> Heads up: this step works best with `<external-plugin>`, which isn't installed. You can install it with `/plugin install <external-plugin>@<their-marketplace>` for the full experience, or I can proceed without that step.

Possible continuations after the notice:
1. **Skip that step** and continue with the rest of the workflow (the default for non-critical companions)
2. **Substitute inline** — e.g. if `superpowers:brainstorming` isn't available, run a lightweight inline brainstorm directly
3. **Stop here if the user prefers** — they may want to install first and rerun

We do NOT use formal `plugin.json` dependency declarations. The notify-don't-block pattern keeps users in control.

### 4.4 Atlassian MCP tools — name both connection shapes

Two differently-shaped Atlassian MCP connections are in use. The repo standardizes on `plugin:atlassian:atlassian`, but developers also run a classic connection whose tool names differ. A prompt that names a tool the session doesn't expose fails **silently**: `claude plugin validate` passes, the step does nothing, and the output still looks plausible.

**Primary on `plugin:atlassian:atlassian`** — named directly, and `mcp__plugin_atlassian_atlassian__<name>` is safe to write: `getAccessibleAtlassianResources`, `atlassianUserInfo`, `getJiraIssue`, `searchJiraIssuesUsingJql`, `editJiraIssue`, `transitionJiraIssue`, `createJiraIssue`, `addOrEditJiraIssueComment`, `getConfluenceContent`, `searchConfluence`, `search`, `createConfluenceContent`, `updateConfluenceContent`.

**Everything else** runs through an execute-family tool (`executeRead`, `executeWrite`, `executeDestructive`) with `cloudId` as a **top-level** argument — a sibling of `name` and `inputs`, never nested inside `inputs`.

**Call pinned names directly.** Shipped bodies name the exact operation, so they call the execute tool with it straight away and skip `discover`. A `discover` returns about 5 KB (~1.4k tokens), most of it unrelated operations and primary-tool descriptions, which then stays in context for the rest of the run. The server accepts a known name without a prior `discover` (verified 2026-10-20 with `listMyBitbucketReviewRequests` and `listJiraIssueTransitions`). Each call site keeps a fallback clause: run `discover` and retry only if the call fails with `Unknown operation`. A Bitbucket call carries no `cloudId`, and an unknown name without one fails as `Failed to fetch cloud ID ... Invalid URL` instead, so Bitbucket call sites name both errors.

**Rule:** a call whose role is not in the primary list names both shapes inline, by role, and says to use whichever the session exposes. Classic tool prefixes are install-specific, so classic names are always written bare. Parameter names can differ as well as tool names — name them per shape. Verified pairs (live `discover` against the Pell site, 2026-09-23):

| Role | `plugin:atlassian:atlassian` | Classic connection, direct |
|-|-|-|
| Add a comment | `addOrEditJiraIssueComment` — primary; omit `commentId` | `addCommentToJiraIssue` |
| Read a comment thread | `listJiraIssueComments` — `executeRead` | `getJiraIssue` with `fields: ["comment"]` |
| Transitions for an issue | `listJiraIssueTransitions` — `executeRead` | `getTransitionsForJiraIssue` |
| Remote issue links | `listJiraIssueRemoteIssueLinks` — `executeRead` | `getJiraIssueRemoteIssueLinks` |
| Issue link types | `listJiraIssueLinkTypes` — `executeRead` | `getIssueLinkTypes` |
| Create an issue link | `createJiraIssueLink` — `executeWrite`, param `linkType` | `createIssueLink`, param `type` |
| Visible projects | `listJiraProjects` — `executeRead` | `getVisibleJiraProjects` |
| Project issue-type metadata | `listJiraProjectIssueTypesMetadata` — `executeRead` | `getJiraProjectIssueTypesMetadata` |
| Confluence spaces | `listConfluenceSpaces` — `executeRead` | `getConfluenceSpaces` |
| Fetch one Confluence page | `getConfluenceContent` — primary; `content_url` or `content_id`, and `detail: "full"` for the body (the default returns title and excerpt only) | `getConfluencePage` — `pageId` only, no URL |
| Search Confluence | `searchConfluence` — primary | `searchConfluenceUsingCql` |

Nothing validates tool names in prompt bodies. Before merging a new Atlassian call, confirm the name with `discover` on the plugin server and add the row here.

**Read views.** On `plugin:atlassian:atlassian`, `getJiraIssue` and `searchJiraIssuesUsingJql` default to `view: "compact"`. Compact returns `summary`, `description`, `status.name`, `assignee.displayName`, `priority`, and `updated`, and silently drops every other field even when it is listed in `fields` — `parent`, `issuetype`, `issuelinks`, `subtasks`, `labels`, `components`, `created`, `project`, `status.statusCategory.key`, `assignee.accountId`. `fieldsByKeys: true` does not help; `evidence` restores `parent` but not `project` or the category `key`. `view: "full"` returns every requested field and still honours `fields`, and a JQL page of 25 or 100 comes back whole.

**Rule:** a call that reads a field compact drops passes `view: "full"` with a one-line inline note naming the fields; calls that read only compact fields stay on the default, which is cheaper. `reporter` is the exception to both views: the plugin connection never returns it, even on issues matching JQL `reporter is not EMPTY`, but it does return `creator`. Request both and fall back to `creator`, labelled as the creator. Verified against RRS 2026-09-17 and 2026-09-23.

**Bitbucket — one shape, v2 only.** Atlassian's v2 endpoint (`https://mcp.atlassian.com/v2/mcp`) serves Bitbucket Cloud over the plugin's OAuth connection. That retired two things: the API-token `atlassian-bitbucket` connection on `…/v1/mcp/authv2?c=bb`, and the dual-connection workaround that kept it from collapsing onto the OAuth session. Bitbucket calls don't name two shapes, because no classic Bitbucket connection is left to fall back to. No Bitbucket operation is primary: each is called directly by name with an execute-family tool, and none takes `cloudId`. Reviewer commands use the PR-diff and file-content operations only as the fallback when the local clone can't serve them (§8.1). Verified operations (live `discover` and `executeRead` against the `pellsoftware` workspace, 2026-10-12):

| Role | Operation | Execute tool | Retired `atlassian-bitbucket` call |
|-|-|-|-|
| Get a PR | `getBitbucketRepoPullRequest` | `executeRead` | `bitbucketPullRequest` `action=get` |
| PR diff | `getBitbucketRepoPullRequestDiff` | `executeRead` | `bitbucketPullRequest` `action=diff` |
| List a PR's comments | `listBitbucketRepoPullRequestComments` | `executeRead` | `bitbucketPullRequest` `action=comments` |
| Post a PR comment: general, inline (`inlinePath` + `inlineToLine`), or reply (`parentCommentId`) | `addBitbucketRepoPullRequestComment` | `executeWrite` | `bitbucketPullRequest` `action=comment` |
| List a repo's PRs (`state`, BBQL `q`) | `listBitbucketRepoPullRequests` | `executeRead` | `bitbucketPullRequest` `action=list` |
| Open a PR | `createBitbucketRepoPullRequest` | `executeWrite` | `bitbucketPullRequest` `action=create` |
| Your review requests across a workspace | `listMyBitbucketReviewRequests` | `executeRead` | `bitbucketRepository` `action=list`, then `bitbucketPullRequest` `action=list` per repo |
| Read a file at a ref | `getBitbucketRepoFileContent` | `executeRead` | `bitbucketRepoContent` `action=files.get` |

**Bitbucket read views.** Bitbucket reads return a reduced default too. A PR list returns only `id`, `title`, `state`, `author.display_name`, and the source and destination branch names. A PR get adds `created_on`, `updated_on`, `links.html.href`, and the description as `summary.raw`. A comment list returns `id`, `content.raw`, `user.display_name`, `created_on`, and `pending`. `listMyBitbucketReviewRequests` returns empty `source` and `destination` objects whatever is requested, so `/pell:review-queue` fetches branches with a per-PR get. **Rule:** a Bitbucket call that reads any other field (`comment_count`, `participants`, `draft`, `description`, a list's `links.html.href`, a comment's `inline` / `parent` / `resolution` / `deleted`) passes `responseFields` listing every field it reads, because `responseFields` returns only what it lists. A file read always passes `path`; a repo-root read without one returned 404 in testing, on both the retired and the v2 connection.

## 5. Shared configuration

Several skills need to persist user-specific preferences (which Jira transition means "start work" for project RRS, which default branch base to use, etc.).

**Decision: a single shared file at `~/.claude/pell-config.json`.**

Schema sketch (refine as skills are built):

```json
{
  "version": 1,
  "jira": {
    "cloud_id": "dfe5fa82-885e-4fff-a83f-633a4db40961",
    "transitions": {
      "RRS": { "start": "In Progress", "done": "Done", "in_review": "In Review" },
      "FIEL": { "start": "Doing", "done": "Closed" }
    }
  },
  "bitbucket": {
    "workspace": "pellsoftware",
    "default_base_branch": "develop"
  },
  "init_client_repo": {
    "repos_folder": "C:/Users/<you>/Desktop/Pell_Repos"
  }
}
```

`init_client_repo.repos_folder` is the folder `/pell:init-client-repo` clones client repos into. That command writes it after a `(y/n)` and clears it with `--reset`.

> Note: branch names are flat (`<KEY>-<description>`, no GitFlow prefix) — confirmed during `/pell:start-work` design. See [`2026-05-27-pell-start-work-design.md`](2026-05-27-pell-start-work-design.md) §5.

### Conventions for using the file

- **Reads:** any skill can read the file freely
- **Writes:** a skill writes only the section it owns. Writes are atomic (read → modify → write back)
- **Missing values:** prompt the user, save the answer, proceed
- **`--reset` flag:** every skill that uses cached config should accept `--reset` in its arguments to re-prompt
- **No secrets:** API tokens stay in the MCP config; this file holds only preferences and identifiers

## 6. Slash command argument conventions

All Pell commands accept freeform context in `$ARGUMENTS`. Pattern:

```markdown
The user passed: `$ARGUMENTS`

Extract structured pieces (ticket key, paths, etc.) from the arguments.
The remaining text is freeform context — interpret it naturally and let it
override defaults. Examples:
- "skip the spec read" → omit that step
- "use main as base" → override the default base branch
- "this is urgent" → use hotfix conventions

When user instructions conflict with defaults, the user wins.
```

No rigid flag parsing. Engineers should be able to type what they mean.

## 7. Output and side-effect conventions

| Action | Default | Confirmation |
|-|-|-|
| Reading data (Jira, Bitbucket, files) | always allowed | none |
| Rendering a report | always | none |
| Writing to `~/.claude/pell-config.json` | yes after first prompt | one-time per project |
| Modifying local files | only via skill that explicitly says so (`pell-local-review`) | per-finding or batch confirmation |
| Posting Bitbucket comments | offered, never automatic | y/n prompt |
| Jira transitions / assignments | offered, never automatic | y/n prompt |
| Creating branches / worktrees | offered, never automatic | y/n prompt |
| Committing or pushing | never (out of scope for these skills) | n/a |
| Clone a new client repo, run local servers and checks, commit, and push a new repo's first branches (`/pell:init-client-repo`) | offered, never automatic | one plan prompt covers the clone, the local run, the checks, the commit and the push of `main` and `staging`; creating the repo is gated separately; the push rests on the plans' standing yes and is never forced |

Default: skills are **read-only unless explicitly told otherwise.** Side effects are gated on user confirmation, and the prompt names exactly what will change.

## 8. Reviewer composition pattern

**Decision: reviewers are independent primitives; composites orchestrate them. No reviewer logic duplicated inside composites.**

Each review dimension is a sibling in the one `pell` plugin, exposed as both a user-facing slash command **and** a composable sub-agent (per §1, everything lives in `pell` — there are no separate per-dimension plugins):

| Dimension | Slash command (user-invokable) | Agent (`subagent_type`) |
|-|-|-|
| Correctness | `/pell:correctness-review` | `correctness-reviewer` |
| Quality | `/pell:quality-review` | `quality-reviewer` |
| Security | `/pell:security-review` | `security-reviewer` |
| Test coverage | `/pell:test-review` | `test-reviewer` |

Composites (`/pell:four-pass-review`, `/pell:local-review`) do NOT reimplement review logic. They dispatch the agents above as parallel sub-agents and act on the aggregated findings. The same pattern extends to the repo-wide audits (`repo-quality-reviewer`, `repo-security-reviewer`).

### Reviewer responsibilities (uniform contract)

Every reviewer:

1. **Accepts mixed input scope** — a Bitbucket PR identifier, a local `git diff` invocation, a file path, or inline diff content. Auto-detects from `$ARGUMENTS`. If ambiguous, asks.
2. **Discovers context from the local clone by default** — the working tree in local mode, the PR's fetched source branch in PR mode. See §8.1 below.
3. **Surfaces everything** — including low-confidence observations and stylistic nits. Each finding gets a `severity` so the consumer can filter. **Do not pre-filter.** The consumer (human user or orchestrating composite) decides what's actionable.
4. **Outputs structured findings only** — a JSON array of `{severity, file, line, finding, fix}` plus a one-line `summary`. Does not decide what to do with them.
5. **Has no side effects** — never modifies files, never posts comments, never transitions tickets. Purely a reporter.

> **Exception — `conductor-*` agents.** The five conductor worker agents
> (`conductor-implementer`, `conductor-scout`, `conductor-correctness-reviewer`,
> `conductor-integration-gap-auditor`, `conductor-design-steward`) intentionally break
> rule 4: they emit ranked prose reports rather than JSON, because the coordinating skill
> reads reasoning-rich prose. The read-only ones also carry an explicit `tools:` line
> instead of inheriting the orchestrator's surface, so read-only is enforced rather than
> assumed. This is a faithful port, not drift — see
> [`2026-07-13-conductor-port-design.md`](2026-07-13-conductor-port-design.md).

### 8.1 Context source: the local clone by default, Bitbucket on request or as fallback

**Default assumption: the user is running the command from a local clone of the same repo being reviewed.** The clone does not have to be on the PR's branch.

The dispatcher sets one of three values for `context_source` in each reviewer's prompt:

| Source | When | Diff from | Surrounding code from |
|-|-|-|-|
| `local` | local mode | `git diff <scope>` | `Read` / `Grep` / `Glob` on the working tree at `<repo_root>` |
| `git` | PR mode, default | `git diff origin/<destination>...<source_sha>` after `git fetch origin <source> <destination>` | `git show <ref>:<path>`, `git grep -n <pattern> <ref>`, `git ls-tree -r --name-only <ref>` at `ref: <source_sha>` |
| `bitbucket` | PR mode, on request or as fallback | `getBitbucketRepoPullRequestDiff`, fetched by each reviewer from `pr_id` | `getBitbucketRepoFileContent` with `workspaceId`, `repoId`, `referenceOrSha=<source branch>`, `path` |

The `git` source reads the PR's own commit, never the working tree, so a reviewer on `main` reviewing someone else's PR sees the PR's code rather than whatever happens to be checked out. Before using it the dispatcher checks that `git remote get-url origin` names the PR's `<workspace>/<repo>`, then that `git rev-parse origin/<source>` starts with the PR's `source.commit.hash`. The hash check catches a fork PR whose branch isn't on `origin` and a branch that moved since the PR fetch, and the verified SHA becomes `ref`, so a later background fetch can't make the code drift from the diff. Any failure, including no clone at all, prints `Couldn't diff locally (<reason>). Using Bitbucket.` and drops to `bitbucket`. The three-dot range diffs against the merge base, which matches what Bitbucket shows on the PR. `git fetch` updates remote-tracking refs only; it touches no local branch and no working-tree file.

**Override:** if `$ARGUMENTS` contains freeform context like:
- `use bitbucket` / `use mcp` / `fetch via bitbucket` / `use remote`
- `not LFS` / `not local` (in context of context-fetch)

…the command uses `bitbucket` for both the diff and the surrounding code. The Bitbucket operations are called directly by name (§4.4).

**Diff handoff.** The diff goes to reviewers as a file, not as prompt text. The dispatcher writes it with `git diff --output=<git_dir>/pell-<command>.diff <range>` (`git rev-parse --absolute-git-dir`, so it's never committed and the next run overwrites it), reads only `git diff --stat` itself, and passes `diff_path`. A pasted diff is output the orchestrator generates once per reviewer; a 20k-token diff in `/pell:four-pass-review` used to cost about 80k output tokens before any reviewing started. Under `bitbucket` the dispatcher fetches no diff at all: each reviewer fetches it from `pr_id`, so it still never passes through the orchestrator.

### Severity scale (uniform across reviewers)

| Severity | Meaning | Composite default action |
|-|-|-|
| `blocker` / `critical` | Will fail in production; exploitable; loses data | Always surface; recommend posting/fixing |
| `major` / `high` | Wrong under realistic conditions | Surface by default |
| `minor` / `medium` | Edge cases, real but unlikely-to-hit issues | Surface; orchestrator may collapse if many |
| `nit` | Style, preference, minor improvements with no real cost to leaving | Surface in a collapsed/separate section; default off for posting |

Reviewers must use the appropriate severity word for their dimension (e.g. security uses `critical/high/medium`, quality uses `major/minor/nit`, correctness uses `blocker/major/minor/nit`).

### Composite responsibilities

Composites are thin orchestrators that:

1. Resolve the input scope (PR or local) and gather any context the reviewers can't (Jira ticket, GitFlow base branch, etc.)
2. Dispatch the reviewer agents in parallel with shared context — correctness, quality, security, and test coverage by default; `skip tests` (or `no tests` / `-tests`) drops `test-reviewer` from the run
3. Aggregate findings into a unified report, **grouped by severity** — render nits in a collapsed/separate section so they don't drown the signal
4. Decide on **side effects** based on the composite's purpose:
   - `/pell:four-pass-review` (PR context) → ask the user which severity threshold to post (e.g. "post blockers + major only? all? selected?"). Never post nits by default
   - `/pell:four-pass-review` also offers a run-marker comment — one general PR comment listing the passes run and per-dimension counts, no verdict — gated on a default-yes prompt. `skip marker` suppresses the offer; `--dry-run` suppresses the post
   - `/pell:local-review` (local context) → same selection model for fixes
5. Gate every side effect on user confirmation

### Why this matters

- **Reuse:** one reviewer prompt, many consumers
- **Composability:** future workflows (e.g. `pell-feature:wrap-up`) can pick which reviewers to run
- **Direct user access:** a user who just wants a quick security pass can run `/pell:security-review` without invoking the full four-pass machinery
- **Cleaner mental model:** reviewers report, orchestrators act

## 9. Repo layout

```
pell_skills/
├── .claude-plugin/marketplace.json          # lists `pell` (the main plugin)
├── docs/specs/                              # design docs (this file lives here)
├── README.md                                # canonical command reference
└── plugins/
    └── pell/                                # ONE plugin containing everything
        ├── .claude-plugin/plugin.json
        ├── README.md                        # thin index → defers to root README
        ├── commands/
        │   # Reviewer primitives (single-dimension, read-only)
        │   ├── correctness-review.md
        │   ├── quality-review.md
        │   ├── security-review.md
        │   ├── test-review.md
        │   # Review composites
        │   ├── four-pass-review.md          # PR + Jira context → run marker + optional inline comments
        │   ├── three-pass-review.md         # deprecated alias → forwards to four-pass-review
        │   ├── local-review.md              # working tree → optional in-place fixes
        │   # PR review ops
        │   ├── review-queue.md              # open PRs awaiting your review → chain into a review
        │   ├── address-review.md            # triage inbound PR comments on your own PR
        │   # Repo-wide audits
        │   ├── repo-review.md
        │   ├── repo-security-review.md
        │   # Bucket 1: Jira ops
        │   ├── my-tickets.md
        │   ├── triage.md
        │   ├── related.md
        │   ├── precheck.md                  # is this work already filed / in-flight / shipped?
        │   ├── scope.md                     # cached SOW synthesis + Definition-of-Ready check
        │   ├── start-work.md
        │   ├── finish-work.md
        │   # Bucket 3: composers
        │   ├── from-ticket.md
        │   └── wrap-up.md
        ├── skills/
        │   # Bucket 2: house-style guidance (auto-invoked)
        │   ├── frontend-router/SKILL.md     # nudges toward /frontend-design
        │   # Conductor subsystem (see 2026-07-13-conductor-port-design.md)
        │   ├── coordinate-agents/           # SKILL.md + references/ — the lead's playbook
        │   ├── fan-and-critic/SKILL.md      # outside eyes on each change in long sessions
        │   ├── autonomous-build/SKILL.md    # explicit-invocation-only session driver
        │   ├── autonomous-build-commit-essays/SKILL.md
        │   ├── autonomous-build-jealousy-ranking/SKILL.md
        │   ├── autonomous-build-purpose-layers/SKILL.md
        │   └── autonomous-build-session-pacing/SKILL.md
        │   # claude-md-init/ — planned, not yet built (see improvements plan §5)
        └── agents/
            # Diff-based reviewer agents (composable primitives)
            ├── correctness-reviewer.md
            ├── quality-reviewer.md
            ├── security-reviewer.md
            ├── test-reviewer.md
            # Repo-based reviewer agents
            ├── repo-quality-reviewer.md
            ├── repo-security-reviewer.md
            # Jira/scope agent
            ├── sow-builder.md               # per-epic SOW synthesis for /pell:scope
            # Conductor workers (prose reports + explicit `tools:` — see the exception in §8)
            ├── conductor-implementer.md
            ├── conductor-scout.md
            ├── conductor-correctness-reviewer.md
            ├── conductor-integration-gap-auditor.md
            └── conductor-design-steward.md
```

### Tests (outside the plugin)

The repo's first runnable tests cover the repo-standup push guard. The pattern:

- Tests live in `tests/` at the repo root, one folder per subject (`tests/repo-standup/`), and never under `plugins/pell/`, so they don't ship to installed users.
- They use Node's built-in runner, `node:test`, with no dependencies and no `package.json`.
- Run them from the repo root with `node --test "tests/**/*.test.mjs"`. A change to `plugins/pell/skills/repo-standup/hooks/` runs them before it merges. They are a developer check, not part of `claude plugin validate`.
- `tests/repo-standup/guard-trial.test.mjs` holds the guard's cases from the real-SOW trial (ordinary commands it must allow, and the gaps its review found), and `pre-push.test.mjs` also covers the hook finding its files from the fork's own checkout (0.28.0).
- A root `.gitattributes` pins the pre-push shim to LF, since a CRLF checkout on Windows would break its shebang.

### Optional companion: `pell-everything` meta-plugin

A second plugin in the marketplace can declare dependencies on third-party companions (`superpowers`, `frontend-design`) so installing `pell-everything` pulls in the full recommended environment. This is for "I want the whole Pell experience in one command" users. Build only after `pell` itself is stable.

## 10. Build order

1. **This architecture doc** — get sign-off on conventions
2. **Bootstrap the `pell` plugin and migrate existing work:**
   - Create `plugins/pell/` with empty subfolders
   - Move existing `three-pass-review` and `local-review` command bodies to `plugins/pell/commands/three-pass-review.md` and `plugins/pell/commands/local-review.md`
   - Unify the six existing reviewer agents into three: `plugins/pell/agents/{correctness,quality,security}-reviewer.md` (each handles both PR-mode Jira context and local-mode CLAUDE.md discovery)
   - Create the three reviewer-primitive commands: `commands/correctness-review.md`, `commands/quality-review.md`, `commands/security-review.md`
   - Rewrite the two composite commands to dispatch the unified agents
   - Update `marketplace.json` to list only `pell`
   - Delete the old `plugins/three-pass-review/` and `plugins/local-review/` directories
3. **Bucket 2: `pell:frontend-router` skill** — simplest new addition (one auto-invoked skill, no MCP, no config). Validates the skill-as-router pattern.
4. **Bucket 1: `pell:start-work` command** — most substantial new addition (exercises adaptive Jira transitions, shared config, freeform context). Validates the full MCP + config + Jira pattern.
5. **Bucket 1: `pell:related`, `pell:triage`, `pell:finish-work`** — replicate patterns from `start-work`.
6. **Bucket 2: `pell:claude-md-init`** — once Pell's house style is captured in writing.
7. **Bucket 3: `pell:from-ticket`, `pell:wrap-up`** — pure composers, easy once the others exist.
8. **Optional: `pell-everything` meta-plugin** — if installs across the team prove painful.

Each bucket gets its own follow-up spec under `docs/specs/`.

## 11. Resolved decisions log

All previously-open questions are now resolved:

- ✅ **Plugin organization** — one giant `pell` plugin (§1)
- ✅ **Naming** — `/pell:<command>`, no doubling (§2)
- ✅ **External dependency policy** — notify users, never force installs (§4.3)
- ✅ **WSL config path** — `~/.claude/pell-config.json` resolves to `/home/bnfroncek/.claude/pell-config.json` under WSL; consistent with existing Claude config. No workaround needed (§5)
- ✅ **Structured flags** — supported but supplementary. Reserved: `--reset` (clear cached config), `--dry-run` (preview side effects without applying), `--verbose`. Freeform `$ARGUMENTS` remains primary input (§6)
- ✅ **Reviewer output filtering** — reviewers surface everything including nits, with severity. Consumer triages (§8)
- ✅ **Direct-invoke output mode** — pretty markdown when invoked via slash command, raw JSON when dispatched via `Agent` tool. Reviewer detects mode and adapts (§8)
- ✅ **Meta-plugin** — `pell-everything` to be added after `pell` is stable (§9)
- ✅ **Agent model pinning** — `model: inherit` stays the default. A mechanical agent (paginate, group, summarize into a fixed template) may pin `model: sonnet` with a rationale paragraph in its body; `sow-builder` is the first and, so far, only instance (2026-09-17, GitHub issue #7). The expensive `sow-builder` walk is also `(y/n)`-gated in `/pell:scope` before dispatch, and `/pell:scope` searches Confluence and Google Drive for an existing SOW before synthesizing one (§7)
- ✅ **Test pass default-on and command-rename policy** — the test-coverage reviewer is a default member of both composites (`skip tests` / `no tests` / `-tests` opts out; the old `with tests` phrases are accepted as no-ops), so the PR composite is `/pell:four-pass-review`. A renamed command ships with a thin deprecated-alias file under the old name that prints a one-line notice and forwards `$ARGUMENTS` verbatim, kept for a release or two, then deleted. `address-review` matches both the old and the new run-marker strings so pre-rename markers on open PRs stay hidden (2026-09-22, GitHub issue #12) (§8)
- ✅ **Atlassian tool naming** — every Atlassian call outside the `plugin:atlassian:atlassian` primary set names both connection shapes inline, by role; the verified pairs live in §4.4. Twelve call sites named tools that do not exist on that server, including `getConfluencePage`, which silently emptied the Confluence half of every SOW, and `addCommentToJiraIssue`, whose plugin-server name is `addOrEditJiraIssueComment`. The cached-transition path in `start-work` and `finish-work` now always fetches live transitions, since the transition call needs a live `id` (2026-09-23, GitHub issue #14) (§4.4)
- ✅ **Atlassian read views** — every `getJiraIssue` / `searchJiraIssuesUsingJql` call that reads a field the default `compact` view drops passes `view: "full"` with an inline note. Compact had been silently stripping `parent`, `issuetype`, `issuelinks`, and `statusCategory.key`, so `/pell:related` rendered no relationships, `/pell:my-tickets` could not sort by category, and `/pell:start-work` had no issue type or assignee `accountId`. The "sometimes omits `reporter`" notes were wrong: the plugin connection never returns `reporter`, so bodies fall back to `creator` (2026-09-23, GitHub issues #15 and #16) (§4.4)
- ✅ **Bitbucket on the v2 connection** — every Bitbucket call runs on `plugin:atlassian:atlassian` against `https://mcp.atlassian.com/v2/mcp`; the API-token `atlassian-bitbucket` connection and the `?c=bb` dual-connection workaround are retired (2026-10-12, plugin 0.21.0). Bitbucket names one shape, not two, since nothing is left to fall back to. The operations and their read-view rule are in §4.4. `/pell:review-queue` moved from a per-repo scan (one repo listing plus one PR query per repo) to a single `listMyBitbucketReviewRequests` call, which also carries approval state, so `unapproved` no longer needs a per-PR get
- ✅ **Visual scratchpad removed** — the `/pell:visualize` command, the auto-invoked `visual-scratchpad` skill, and the `UserPromptSubmit` hook that surfaced its click events are gone (2026-10-12, plugin 0.22.0). The surface was no longer needed. With the hook gone, the plugin ships no `hooks/` directory. The design and plan stay in `docs/specs/` as history
- ✅ **Token cost of the review path and Atlassian calls** (2026-10-20, plugin 0.24.0). Three changes:
  - **Diff as a file.** Review dispatchers write the diff with `git diff --output` and pass `diff_path`, so the diff is no longer pasted into every reviewer prompt (§8.1).
  - **PR diffs and code from git.** In PR mode the diff and surrounding code come from the local clone at `origin/<source>` (the new `git` context source), with Bitbucket as the fallback. This also fixes a bug: under the old `local` default, PR-mode reviewers read whatever branch the user had checked out (§8.1).
  - **No `discover` before pinned operations.** Every non-primary Atlassian call names its operation and calls it directly, with `discover` only as the fallback on an unknown name (§4.4).

  A dedicated Bitbucket CLI was considered and rejected. Atlassian's `acli` has no Bitbucket support, `twg` and third-party CLIs each need their own login or API token, and a CLI would undo the single-OAuth consolidation in 0.21.0 to save little that `git` and `responseFields` don't already save
- ✅ **Design intake and its two exceptions** — the `design-intake` skill and its `intake-analyst` and `design-director` agents ship in plugin 0.25.0. The skill runs inside a client fork of the Pell Web App Framework, does the next stage that isn't blocked, and stops at two checkpoints, the intake sheet and the direction pick. Two deliberate exceptions to the conventions: (1) the skill breaks the read-only default (command rule 5). It writes and commits inside the fork without `(y/n)` prompts, because the repo-standup orchestrator runs it unattended and the invocation is the yes; it pushes only to the client repo. (2) The two producer agents break the JSON output contract (agent rule 4). They write files rather than report findings, so they end with `{"files": [...], "questions": [...], "summary": "..."}`. `conductor-design-steward` gained a `## Screenshot mode` section for reviewing a screenshot-harness run. Both exceptions are written into `CLAUDE.md` (§8). The interface with the repo-standup orchestrator: every call ends with one outcome line (`design-intake: ran stage <n> <name>`, `waiting on <path>`, `done` or `stopped: <reason>`); with `from repo-standup` in its arguments it sends only the two checkpoint notifications (from 0.28.0, also a long stage's estimate and, in stages 7 and 8, the question batch at each unit boundary); and stages 7 and 8 stay in the skill, parking a unit after three failed check rounds with an open question
- ✅ **Repo-standup's push guard** (plugin 0.27.0). The `repo-standup` skill runs unattended, so its push policy is enforced by code, not by its prompt. The design: one allowed push, `git push origin main` alone in its command, to the one repo named in a pinned `client-repo` file; a `PreToolUse` guard that judges the `command` of any tool that carries one and every path a tool names, and denies every other push, a push from any tool but Bash and PowerShell, every git global option but `-C`, and reads and writes of `.git/`, `.claude/repo-standup/`, the project's and the user's `.claude/settings.json` and `.claude/settings.local.json`, and the user's git config files; a git `pre-push` hook as the second layer; tamper protection, so the guard's files are copied at setup and are then unreadable and unwritable to the session, and stay in the fork until the engineer deletes them by hand; and Bitbucket branch restrictions, set by `/pell:init-client-repo`, which stop only force pushes and deletion on `main` and `staging`. No layer is complete enforcement: the guard bounds a mistake, not a hostile session. The design is in the section "The push guard" of [`2026-11-15-repo-standup-design.md`](2026-11-15-repo-standup-design.md). Its two convention exceptions are in `CLAUDE.md`: the skill writes, commits and pushes in its fork without `(y/n)`, and `handoff-writer` is a second `model: sonnet` agent and a producer agent. Tests: see §9, Tests. Plugin 0.28.0 changed the skill from the real-SOW trial's findings (`2026-11-24-repo-standup-trial-fixes-design.md`): a checkout check, setup and status commits, an engineer's pause that stops workers and resumes part way, a model named in every dispatch and capped at Opus, sizing of units, and a guard that allows ordinary commands that only mention `push`.

## 12. Implementation status

The conventions above are stable and the bulk of the roadmap shipped:

- **Built:** all four review primitives (`correctness`, `quality`, `security`, `test`) + both composites (`four-pass-review`, `local-review`, each running all four by default; `three-pass-review` survives as a deprecated alias); the PR review ops (`review-queue`, `address-review`); both repo-wide audits (`repo-review`, `repo-security-review`) with their `repo-*-reviewer` agents; Jira ops (`my-tickets`, `triage`, `related`, `precheck`, `scope` + its `sow-builder` agent, `groom` + its `ticket-code-mapper` and `ticket-code-auditor` agents, `start-work`, `finish-work`); composers (`from-ticket`, `wrap-up`); repo setup (`map-repo` + its `repo-mapper` agent, mapping a repo's Jira/Confluence/Drive/Bitbucket coordinates into `docs/pell/context.md`, consumed by ten commands); and the `frontend-router` skill. Also built: `init-client-repo`, the command that starts a client's Bitbucket repo from the Pell Web App Framework (clone, fork, run, check, commit, push `main` and `staging`), and the `init-client-repo` skill that routes a new client's repo link to it.
- **Repo standup:** the `repo-standup` skill (with its `references/`, push-guard `hooks/` and `rates.json`) and its `handoff-writer` agent, plus the `/pell:init-client-repo` branch restrictions and the Node tests in `tests/repo-standup/`. The skill breaks the read-only default and its agent breaks the JSON-findings contract and the `inherit` model default; the exceptions are in §11 and `CLAUDE.md`.
- **Design intake:** the `design-intake` skill (with its `references/`) and its `intake-analyst` and `design-director` agents, plus a `## Screenshot mode` section in `conductor-design-steward`. It runs inside a client fork of the Pell Web App Framework and stops at two checkpoints. It breaks the read-only default and, for the two agents, the JSON-findings contract; both exceptions are in §11 and `CLAUDE.md`.
- **Conductor subsystem:** the `coordinate-agents` lead skill, the `fan-and-critic` review-loop skill, the five `autonomous-build*` session skills, and the five `conductor-*` worker agents — a faithful port of Tom Neyland's `conductor`, folded into `pell` (see [`2026-07-13-conductor-port-design.md`](2026-07-13-conductor-port-design.md)). These agents deliberately deviate from §8's JSON-output contract; the exception is documented there.
- **Not yet built:** `claude-md-init` (§10.6), second-tier composers (e.g. standup, release-notes), and the optional `pell-everything` meta-plugin (§9).
- **Open work** is tracked in [`2026-05-28-pell-toolkit-improvements-plan.md`](2026-05-28-pell-toolkit-improvements-plan.md).
