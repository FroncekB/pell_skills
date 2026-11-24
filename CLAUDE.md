# CLAUDE.md — pell_skills

You're working in **Pell Software's Claude Code skill marketplace**. This repo ships a single plugin (`pell`) that bundles every Pell-specific command, sub-agent, and auto-invoked skill. Engineers across Pell install it once and get the whole kit.

The architecture spec at `docs/specs/2026-05-27-pell-skills-architecture.md` is the source of truth for every decision below. Read it before making structural changes.

## Repo layout

```
pell_skills/
├── .claude-plugin/marketplace.json     # lists ONLY the `pell` plugin — do not add others here
├── docs/specs/                          # architectural specs
├── tests/<subject>/*.test.mjs           # Node tests, outside the shipped plugin
└── plugins/pell/
    ├── .claude-plugin/plugin.json
    ├── commands/<name>.md               # slash commands — /pell:<name>
    ├── agents/<name>.md                 # composable sub-agents — dispatched via subagent_type
    └── skills/<name>/SKILL.md           # auto-invoked skills (description-matched)
```

**Everything goes into `plugins/pell/`.** Don't add new plugin directories under `plugins/` and don't add new entries to `marketplace.json` — the design is one giant `pell` plugin.

## Conventions when adding a command

1. **Filename = invocation:** `commands/foo.md` becomes `/pell:foo`.
2. **Frontmatter is required:**
   ```yaml
   ---
   description: One to three sentences on what the command does
   argument-hint: <expected positional shape>
   ---
   ```
3. **Arguments are freeform-first.** Parse `$ARGUMENTS` as natural-language context; pull out structured pieces (ticket key, PR URL, paths) but let the user override behavior with free text ("skip jira", "use bitbucket", "treat as hotfix").
4. **Reserved flags:** `--reset` (clear cached config), `--dry-run` (preview, no side effects), `--verbose`.
5. **Default to read-only.** Any side effect (file edit, Bitbucket comment, Jira transition, branch creation) is gated on a `(y/n)` prompt that names exactly what will change.

> **Exception — repo-standup.** The `repo-standup` skill writes, commits and pushes inside the client fork it runs in, without `(y/n)` prompts, because it runs unattended and the invocation is the yes. Its only push is `git push origin main` to the client repo, which its `PreToolUse` guard and git `pre-push` hook enforce, and it never pushes to this repo. Its other side effects (creating the repo, saving the repos folder, the branch restrictions) go through `/pell:init-client-repo`'s own gates. Do not "fix" it into the gated shape.

> **Exception — design-intake.** The `design-intake` skill writes and commits inside the client fork it runs in, without `(y/n)` prompts, because the repo-standup orchestrator runs it unattended and the invocation is the yes. It pushes only to the client repo, never to this one. It stops for the engineer only at its two checkpoints, the intake sheet and the direction pick. Do not "fix" it into the gated shape.
6. **Notify, never force, for external plugin dependencies** (e.g. `superpowers`, `frontend-design`). Skip the step or substitute inline — don't halt the workflow.
7. **Renaming a command ships a deprecated alias.** Plugins have no alias mechanism, so leave a thin file under the old name: a description that says "Deprecated alias for /pell:<new>", a body that prints one rename line and forwards `$ARGUMENTS` verbatim to the new command via the Skill tool, and no logic of its own. Keep it a release or two, then delete it under the removal rules in Housekeeping. If the command posts a marker that another command matches by literal text, the matcher accepts both the old and new strings. `three-pass-review` → `four-pass-review` is the first instance (architecture spec §11).

## Conventions when adding an agent

1. **Filename = subagent_type:** `agents/foo-reviewer.md` is dispatched via `subagent_type="foo-reviewer"`.
2. **Frontmatter:**
   ```yaml
   ---
   name: foo-reviewer
   description: When to use this agent (used for tool routing)
   model: inherit
   ---
   ```

   > **Exception — mechanical agents.** `model: inherit` is the default because most agents review or design and need the orchestrator's model. An agent whose work is mechanical — paginate an API, group records, summarize pages into a few sentences, fill a fixed template — may pin `model: sonnet` instead, with a one-paragraph rationale at the top of its body. Today that is `sow-builder`, the longest-running agent in the plugin, and `handoff-writer`, which fills the repo-standup handoff's fixed templates from files that already exist. Pinning is a deliberate cost decision, not a quality shortcut: spot-check the output on a real project before pinning, and revert to `inherit` if the template quality drops. Separately, `repo-standup` and `design-intake` name each worker's model in every dispatch, whatever the agent's frontmatter says.

3. **Omit the `tools:` line** so the agent inherits the orchestrator's tool surface (including MCP tools when needed).
4. **Output JSON, not prose.** Orchestrators parse the trailing JSON object. Use the shape `{"findings": [...], "summary": "..."}`.
5. **Surface everything** with severity tags. Never pre-filter — the orchestrator decides what's actionable.

> **Exception — producer agents.** `intake-analyst`, `design-director` and `handoff-writer` break rule 4 on purpose. They write files rather than report findings, so each ends with `{"files": [...], "questions": [...], "summary": "..."}` instead of `{"findings": [...], "summary": "..."}`. The `design-intake` skill reads that object to know what changed and what is open, and the `repo-standup` skill reads `handoff-writer`'s the same way. Do not "fix" them into the findings shape.

> **Exception — `conductor-*` agents.** The five `conductor-*` worker agents
> (`conductor-implementer`, `conductor-scout`, `conductor-correctness-reviewer`,
> `conductor-integration-gap-auditor`, `conductor-design-steward`) intentionally
> break rules 3 and 4: read-only roles carry an explicit
> `tools: Read, Grep, Glob, Bash` line, and all five emit ranked prose reports
> ("final message IS the report") rather than JSON. They are a faithful port of
> an upstream design (conductor) where the coordinating skill reads
> reasoning-rich prose and where read-only enforcement is a real safety property.
> Do not "fix" them into the JSON/omit-tools shape. See
> `docs/specs/2026-07-13-conductor-port-design.md`.

## Conventions when adding a skill

1. **Directory = name:** `skills/foo/SKILL.md` becomes the auto-invoked skill `foo`.
2. **Frontmatter is required:**
   ```yaml
   ---
   name: foo
   description: Use when … — this string drives auto-invocation, so be specific about the trigger
   ---
   ```
3. **Description = trigger.** Skills fire on description match. Write the description so Claude can decide in one read whether the skill applies. Lead with "Use when …" and enumerate the conditions.
4. **Body is short.** A skill is a router or a workflow — not a tutorial. Mirror `skills/frontend-router/SKILL.md` for routing skills; defer to longer guidance only when the skill *is* the workflow.
5. **Notify, never block** when the skill recommends an external plugin. Match the policy in §4 of the architecture spec.

## Context source convention (reviewer agents)

This section is the **maintainer's reference** for the context sources and the diff handoff. Note: the plugin ships as `plugins/pell/` only — this `CLAUDE.md` is **not** installed, so command and agent bodies **cannot** reference it at runtime (a bare "see CLAUDE.md" in a shipped body would resolve to the *user's own* project file). Shipped bodies must restate the trigger phrases, the git commands, and the `getBitbucketRepoFileContent` call shape inline and be kept in sync with the canonical wording below.

Reviewers read surrounding code from one of three sources:
- **`git` (PR-mode default)** — the dispatcher checks that `git remote get-url origin` names `<workspace>/<repo>`, runs `git fetch origin <source> <destination>`, checks that `git rev-parse origin/<source>` starts with the PR's `source.commit.hash`, and passes that full SHA as `ref`, so the code the reviewers read can't drift from the diff. Reviewers read the PR's code from `<repo_root>` with `git show <ref>:<path>`, `git grep -n <pattern> <ref> -- <pathspec>`, and `git ls-tree -r --name-only <ref> -- <dir>`, never from the working tree, which may have another branch checked out. When there's no clone or any git step fails (wrong repo, fetch error, fork PR, branch moved), the dispatcher prints `Couldn't diff locally (<reason>). Using Bitbucket.` and falls back to `bitbucket`.
- **`local` (local-mode default)** — `Read`/`Grep`/`Glob` against `<repo_root>`, the working tree under review.
- **`bitbucket` (override or fallback)** — `getBitbucketRepoFileContent` on `plugin:atlassian:atlassian` against the PR's source branch, called directly: `executeRead({name: "getBitbucketRepoFileContent", inputs: {workspaceId: <workspace>, repoId: <repo>, referenceOrSha: <branch>, path: <file>}})`, with no `cloudId`. Always pass `path`: a repo-root read with `path` omitted returned 404 in testing. Under this source the PR diff also comes from Bitbucket: the dispatcher passes `pr_id`, and each reviewer fetches `getBitbucketRepoPullRequestDiff` itself, so the diff never passes through the orchestrator.

Override is triggered by freeform `$ARGUMENTS` phrases: `use bitbucket`, `use mcp`, `use remote`, `fetch via bitbucket`, `not LFS`, `not local`.

**Diff handoff.** A dispatcher never pastes a diff into an `Agent` prompt when it can hand over a file. Every pasted copy is output the orchestrator has to generate, and the four-reviewer composites would generate four. The dispatcher runs `git diff --stat <range>` for its own empty check, writes the full diff with `git diff --output=<git_dir>/pell-<command>.diff <range>`, and passes `diff_path`. `<git_dir>` is `git rev-parse --absolute-git-dir`, so the file is never committed and the next run overwrites it. Reviewers `Read` it in full, paging with `offset`/`limit` when one read can't hold it. A PR range is the three-dot `origin/<destination>...<source_sha>`, which matches Bitbucket's merge-base diff. Never route a Bitbucket diff into this file with the Write tool: Write refuses to overwrite a file the session hasn't read, and the previous run's file is usually there. Under `bitbucket` the reviewers fetch the diff themselves.

## Repo context convention

This section is the **maintainer's reference** for the repo-context read that ten consumer commands perform (`finish-work`, `from-ticket`, `groom`, `my-tickets`, `precheck`, `related`, `review-queue`, `scope`, `start-work`, `triage`). Note: the plugin ships as `plugins/pell/` only — this `CLAUDE.md` is **not** installed, so command bodies **cannot** reference it at runtime (a bare "see CLAUDE.md" in a shipped body would resolve to the *user's own* project file). Shipped bodies must restate the block below inline and be kept in sync with the canonical wording here.

```markdown
## Step N — Load repo context

Run `git rev-parse --show-toplevel`. If it succeeds, read `<toplevel>/docs/pell/context.md` (Read tool). A missing file, unreadable frontmatter, or a `schema:` value other than `1` all mean "no context" — continue without it and say nothing.

When present, treat it as a **coordinate source only**. It holds pointers, not content: never treat its epic lists, page titles, or component names as current truth. Resolve any coordinate in this order:

1. an explicit value in `$ARGUMENTS`
2. `docs/pell/context.md`
3. `~/.claude/pell-config.json`
4. a live MCP lookup
5. prompt the user

Never write to `context.md`. If a live call later contradicts it, use the live value and print one line: `context.md is out of date on <field>. Run /pell:map-repo verify.`
```

Each shipped command inserts this verbatim immediately after its existing `pell-config.json` read, adjusting only the step number (`N`) in the heading to fit that command's own sequence. Three invariants make this safe to wire into nine commands at once — see design spec [`2026-09-16-pell-map-repo-design.md`](docs/specs/2026-09-16-pell-map-repo-design.md) Section 12: a consumer never writes `context.md` (only `/pell:map-repo` does), never validates it (no extra MCP call spent checking freshness), and a missing, unparseable, or unknown-`schema:` file falls through to that command's existing behavior plus at most one note. `docs/pell/context.md` is repo-scoped and resolves **above** `~/.claude/pell-config.json`, which is machine-global — this fixes the latent bug where a cached `jira.cloud_id` follows the developer rather than the repo.

## Atlassian tool-name convention

`plugin:atlassian:atlassian` is canonical, but only a small set of its tools are primary: `getAccessibleAtlassianResources`, `atlassianUserInfo`, `getJiraIssue`, `searchJiraIssuesUsingJql`, `editJiraIssue`, `transitionJiraIssue`, `createJiraIssue`, `addOrEditJiraIssueComment`, `getConfluenceContent`, `searchConfluence`, `search`, `createConfluenceContent`, `updateConfluenceContent`. Everything else runs through `executeRead` / `executeWrite` with `cloudId` top-level, under a name that differs from the classic connection's direct tool (`listJiraIssueTransitions` vs `getTransitionsForJiraIssue`, `addOrEditJiraIssueComment` vs `addCommentToJiraIssue`).

**Call pinned operations directly.** A shipped body names the exact operation, so it calls `executeRead` / `executeWrite` with that name straight away instead of running `discover` first. A `discover` costs a round trip and about 1.4k tokens of results, mostly unrelated operations, that then stay in context for the rest of the run. Each call site keeps a one-clause fallback: "run `discover` and retry only if the call fails with `Unknown operation`". A Bitbucket call, which carries no `cloudId`, also names `Failed to fetch cloud ID`, because that is what an unknown name returns when `cloudId` is absent (both verified 2026-10-20). `discover` stays the authoring-time check below.

Any Jira or Confluence call outside the primary set names **both** shapes inline, by role — "The tool differs by connection shape — name both, by role, and use whichever the session exposes: …" — with the params for each, since those can differ too (`linkType` vs `type`). Classic names are written bare; their prefix is install-specific. Naming one shape fails silently and nothing validates it, so confirm every new name with `discover` before merging. The verified pairs are in architecture spec §4.4; like the other conventions here, shipped bodies restate them inline rather than pointing at this file or the spec.

**Read views.** `getJiraIssue` and `searchJiraIssuesUsingJql` default to `view: "compact"`, which returns only `summary`, `description`, `status.name`, `assignee.displayName`, `priority`, and `updated`, and drops everything else even when it is listed in `fields` (`parent`, `issuetype`, `issuelinks`, `subtasks`, `labels`, `components`, `created`, `project`, `status.statusCategory.key`, `assignee.accountId`). A call that reads any dropped field passes `view: "full"` with a one-line inline note saying which fields it needs; `full` still honours `fields`, so keep the list explicit to bound the payload. Calls that read only compact fields stay on the default. `reporter` never comes back on the plugin connection in any view: request `creator` alongside it and fall back to `creator`, labelled as such.

**Bitbucket.** Bitbucket has one shape: every call goes through `plugin:atlassian:atlassian` on the v2 endpoint. The separate API-token `atlassian-bitbucket` connection and its `bitbucketPullRequest` / `bitbucketRepoContent` tools are retired; don't name them. No Bitbucket operation is primary, so each call site names the v2 operation and calls it directly with `executeRead` or `executeWrite` with no `cloudId`, since Bitbucket operations ignore it. Reviewer commands get PR diffs and file content from the local clone first (see [Context source convention](#context-source-convention-reviewer-agents)); the Bitbucket diff and file reads are the fallback. The verified operations are in architecture spec §4.4.

Bitbucket reads also default to a reduced view, and nothing warns about the missing fields. A PR list returns only `id`, `title`, `state`, `author.display_name`, and the source and destination branch names. A PR get adds `created_on`, `updated_on`, `links.html.href`, and the description as `summary.raw`. `listMyBitbucketReviewRequests` returns empty `source` / `destination` objects in every view. A call that reads anything else (`comment_count`, `participants`, `draft`, `description`, a list's `links.html.href`) passes `responseFields` listing every field it reads. `responseFields` returns only what it lists.

## Shared config

Per-user preferences (Jira project transitions, GitFlow defaults, etc.) live in `~/.claude/pell-config.json`. Schema sketched in the architecture spec §5. **No secrets** — those stay in MCP config.

Reads are free; writes are atomic per-section; any cached value is re-promptable via `--reset`.

## Housekeeping — update the docs in the same change

Docs here are load-bearing. `README.md` is how Pell engineers discover commands, `plugins/pell/README.md` ships *inside* the plugin, and the specs are what the next session reads before touching structure. A change that lands without them looks merged but is invisible. Do the housekeeping in the same commit as the change — not as a follow-up.

**Any change under `plugins/pell/`:**

- Bump `plugins/pell/.claude-plugin/plugin.json` — see [Validation and reload loop](#validation-and-reload-loop) below
- Update `plugins/pell/README.md`, the in-plugin reference that ships to installed users: grouped command lists, agent list, skill list, severity scales
- Re-read the frontmatter `description`. It drives routing and auto-invocation, so behavior that changed usually means a description that needs to change too

**Adding, renaming, or removing a command / agent / skill — also:**

- `README.md`: the table under `## Commands` (including the "Twenty commands" count), the per-command `### /pell:<name>` section, and the sub-agent and auto-invoked-skill lists further down. Table anchors must match the headings they point at
- `docs/specs/2026-05-27-pell-skills-architecture.md` §12 Implementation status — move the item from "Not yet built" to "Built", or drop it
- The `description` in `plugin.json` and in `.claude-plugin/marketplace.json` when the change shifts what the plugin *is* (a new category of surface) — not for a routine addition
- Removing something means deleting every mention: both READMEs, the spec, and any command body that dispatches it. Don't leave a dangling anchor or an orphaned `subagent_type`

**Changing a convention, pattern, or policy — also:**

- This `CLAUDE.md`. The conventions sections are the contract for the next session; a deliberate exception gets written down as an exception (see the `conductor-*` note above), not left for someone to "fix"
- `docs/specs/2026-05-27-pell-skills-architecture.md` — the architecture spec is the source of truth. Update the relevant numbered section, and add to §11 when you resolve an open decision
- Cross-check the copies that ship: the context-source trigger phrases, the `git` context-source commands, the diff handoff, and the `getBitbucketRepoFileContent` call shape are restated inline in every reviewer command and agent, and the direct-call `discover` fallback clause at every non-primary Atlassian call site, because `CLAUDE.md` isn't installed. Change one, grep for the rest

**Dated specs (`docs/specs/<date>-*-design.md`, `-plan.md`) are point-in-time records, not living docs.** Don't rewrite one to match a later change — append a short status note ("superseded by ...", "shipped as ...") and put the current truth in the architecture spec or the README.

**Before calling it done, grep for what you renamed:** `grep -rn "<old-name>" README.md docs/ plugins/`. A stale reference inside another command body is the most common form of rot in this repo, and nothing validates it.

## Validation and reload loop

After editing anything under `plugins/pell/`:

```bash
claude plugin validate ./plugins/pell
```

**Tests.** The repo's first runnable tests are in `tests/` at the root, outside the shipped plugin. They use Node's built-in runner with no dependencies. Run them from the repo root with `node --test "tests/**/*.test.mjs"`. A change to `plugins/pell/skills/repo-standup/hooks/` runs them before it merges. See the architecture spec, §9 Tests.

**Bump the version in `plugins/pell/.claude-plugin/plugin.json`** in the same change — minor for a new command/agent/skill, patch for a fix. The installed plugin cache is keyed by version (`~/.claude/plugins/cache/pell-skills/pell/<version>/`); if the version doesn't change, `/plugin marketplace update` + `/reload-plugins` will **not** rebuild the cache, so installed users keep loading the old copy and never see your change. A change that adds a command but not a version bump looks merged but ships to nobody.

To test the change locally:

```
/plugin marketplace update pell-skills
/reload-plugins
```

Then invoke the affected command.

## Style preferences

- Keep single-purpose command bodies under ~150 lines; if one grows past that from *duplicated* logic, factor it into a sub-agent. Multi-step composite orchestrators (e.g. `from-ticket`, `finish-work`, `wrap-up`) legitimately run longer — their length is sequential steps, not bloat, so don't force an extraction that adds indirection
- Descriptions (command/agent frontmatter): one to three sentences. Lead with the action; add a sentence or two only when it sharpens routing
- Severity vocabulary: correctness uses `blocker/major/minor/nit`; quality uses `major/minor/nit`; security uses `critical/high/medium/low/nit`
- **Output is plain text — no emoji or glyphs.** Status and report lines use text markers (`Linked.`, `Failed:`, `[resolved]`, `_None._`), never `✓`/`⚠`/`↳`
- **Read the current branch with `git branch --show-current`** — not `git rev-parse --abbrev-ref HEAD`
- **Pell branch shape is `<KEY>-<description>`** where `<KEY>` is the full Jira issue key (e.g. `RRS-1020-fix-cart`, key `RRS-1020`); the leading key is matched by the regex `[A-Z][A-Z0-9]+-\d+`. Use "KEY = full issue key" consistently — don't split the project prefix and number into separate `<KEY>-<number>` placeholders
- When unsure about how to structure something, mirror an existing command. Don't invent new patterns without updating the architecture spec first
- This repo is read by humans and Claude alike. Prefer clarity over cleverness in command bodies — they're prompts, not code

## MCP servers used

- `plugin:atlassian:atlassian` (OAuth, `https://mcp.atlassian.com/v2/mcp`, installed by the `atlassian@claude-plugins-official` plugin): Jira, Confluence, and Bitbucket on one connection. That covers PR data, comments, PR creation, issue lookup, and transitions, plus PR diffs and file content when the local clone can't serve them.

The old dual-connection workaround is retired. It used a second, API-token `atlassian-bitbucket` entry on `…/v1/mcp/authv2?c=bb`, because v1 served Bitbucket only over an API token. Don't reintroduce it. The README's migration section covers removing it.
