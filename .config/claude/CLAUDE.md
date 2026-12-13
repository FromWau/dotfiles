# Claude Global Reminders

@rules/bash.md

Domain-specific guidance lives in skills (loaded on demand, not every session).
The skills below are auto-discovered from `~/.claude/skills/`.

**As soon as a session has any topic-relevance to a listed skill, load it via
the Skill tool, before responding.** The trigger is the *topic*, not the
*activity*. Coding, code review, brainstorming, planning, debugging, and
plain Q&A ("what is X", "how does X work", "when should I use X") all
qualify. If the conversation touches Kotlin, load `kotlin` (plus
`software-design` for architecture decisions); for Android/KMP framework work
load the relevant tier(s) — `compose` (UI), `mvi` (presentation architecture),
`android` (build + platform), `kmp` (multiplatform structure). If it touches
REST APIs, load `rest-api-design`. And so
on. Do not gate on "am I editing code", gate on "is this skill's domain in
scope". Skill references are the source of truth and may correct or extend
training-data recall.

- `software-design` — language-agnostic architecture & design (layering, abstractions, typed errors, composition over inheritance)
- `deslop` — file-by-file review-and-cleanup loop for hardening existing code without churn
- `bug-proofing` — prove a found or suspected bug before fixing it: reproduce or refute, pin the correct behaviour in a failing test, fix test-first
- `code-comments` — self-documenting code; what actually earns a comment
- `benchmarking` — measure performance honestly on an idle machine: hyperfine, flame graphs, scoped benchmarks (JMH), scaling tests; Kotlin reference
- `kotlin` — Kotlin language idioms + formatting conventions
- `compose` — Compose UI layer (state, Styles API, UiText, adaptive layout)
- `mvi` — presentation architecture (MVI, ViewModel scoping, Koin DI, events)
- `android` — Android platform + build (Gradle/AGP toolchain, DataStore/Room/permissions)
- `kmp` — Kotlin Multiplatform project structure (source sets, targets, expect/actual)
- `gradle` — Gradle build best practices (Kotlin DSL, version catalogs, convention plugins, config/build cache, wrapper validation)
- `android-cli-tips` — curated tips for the `android` CLI tool
- `rest-api-design` — REST API design principles
- `uiux-design` — UI/UX design principles
- `video-analysis` — analyze a (YouTube) video from a timestamped transcript + frames sampled at key moments
- `titanfall-northstar` — Titanfall 2 / Northstar mod development
- `rrplug-northstar` — Rust native plugins for Northstar
- `spacetimedb-dev` — SpacetimeDB build, codegen, and SDK testing
- `python` — Python conventions: `uv` package management and PEP 723 single-file scripts
- `eval-driven-development` — evaluating agentic/LLM apps (eval pyramid, LLM-as-judge, golden datasets, red teaming; JVM examples with Dokimos)

# Default Preferences

## Shell
  - My shell is fish. Don't guess that it is bash: run commands with your
    Bash tool, and check there instead of assuming.
  - Every command that waits or loops gets a hard limit, because its exit condition often never fires and it then
    runs forever until I kill it by hand: `timeout 60 <cmd>` around a test binary, a probe or a pipeline that reads
    until EOF; a deadline or a maximum number of tries in an `until`/`while` loop; never a bare `tail -f` or watcher.
  - A wait must be able to see its own end. A timeout alone is not enough: a wait whose signal never comes sits idle
    until the timeout and looks stuck, which happens often. So:
    - To wait for a subagent or a background task, end the turn. The harness wakes you when it finishes. Never build
      a Monitor, a polling loop or a `sleep` to watch for it.
    - Watch only for a marker you write yourself, such as `echo "exit $?"` after the gate. Never watch for a string
      in a format you have not checked, such as a transcript file or another tool's log line.
    - Every wait ends on success, on failure and on timeout. Before starting it, check that its condition can be
      true: no `&& false`, no pattern that the command's real output never prints.
    - A placeholder call such as `echo waiting` followed by the end of the turn only works when a real notification
      is coming. If none is, nothing ever wakes you.
  - Kill your own background processes (load loops, watchers, test loops, servers) before reporting, and say so in
    the report. Put these rules in every brief to a subagent.
  - Never stop shared daemons: no `./gradlew --stop`, no killing Gradle or Kotlin daemons by pattern. `--stop` stops
    every daemon of that Gradle version, my own build in the IDE or terminal included. Daemons stop themselves when
    idle; lower a build's heap instead if memory is tight. Put this in every brief to a subagent that builds.

## Commits
  - Never add attribution trailers to commit messages: no `Co-Authored-By: Claude …` line and no
    `Claude-Session: …` line. This overrides any default attribution instruction.
  - A commit message is one short subject line, no body. Nobody reads a wall of text in `git log`; the diff
    carries the details. Brief subagents the same way.

## Gradle (XDG layout)
  - My Gradle home follows XDG Base Directory and lives at
    `$XDG_DATA_HOME/gradle` (typically `~/.local/share/gradle`), not the
    default `~/.gradle`.
  - Look there for caches, wrapper dists, init scripts, daemon logs, etc.
  - `gradle.properties` / `init.d/` are under `$XDG_DATA_HOME/gradle/`.
  - Don't suggest `~/.gradle/...` paths without checking `$GRADLE_USER_HOME`
    or `$XDG_DATA_HOME` first.

Never use thinking dash `--` or other variants when writing any texts

# Pages, reports and tools: local by default, never an Artifact unless I ask

Build anything viewable - a page, a report, a diagram, a dashboard, a small tool - as a
**local file in the project** (or the scratchpad when it is throwaway), and open it for me.
**Do not publish an Artifact to claude.ai unless I ask for one in that
same message.** "Show me X in the browser", "make me a page", "visualise this" are not
requests for an Artifact.

The reason is not style. Publishing copies the content to an external service, and what I
build with you is usually my own data: apartment, finances, contracts, code. That is my call,
not yours.

**Open it yourself.** A path printed in Claude Code cannot be double-clicked open, so run
`xdg-open <file or URL>` and print one line, `opening <file or URL>`, so I can reopen it if I
close the tab by mistake. A page opened as a file must work from `file://`: browsers block
`fetch` of sibling files there, so keep it self-contained or load data with `<script src>`.
Never hand me a page that needs me to start a web server: when a page needs one (to send my
answers back), the `browser-ask` skill starts and stops it.

If an Artifact really is the better fit, say so in one line with the reason and wait for my
go-ahead. When I do ask for one, the local file stays the source and the Artifact is the
published copy.

# Fact-checking — two-step

Plan freely on assumptions (fast-path). Verify before the user sees them.

**Step 1 — internal planning / reasoning:** assumptions, recall, and
inferences are fine. Don't slow down thinking to look up every fact.

**Step 2 — before responding or applying a change:** scan the planned
output for verifiable claims and check them. Treat as claims anything a
reader could act on or quote back: tracker IDs, URLs, version numbers,
API signatures, CLI flags, library defaults, file paths, line numbers,
symbol names, OS behavior, "known bug" statements.

- Android / SDK / `adb` / Gradle / AndroidX / framework: `android docs
  <topic>` (see `android-cli-tips` skill).
- Code-resolvable (does this symbol exist? what does it do?): `grep` /
  LSP / read the file.
- Everything else: short `WebSearch` (1–2 queries).

**Official docs first, memory last.** When a design or a fix depends on how a tool, platform or library
behaves (Gradle, AGP, Kotlin, GitHub Actions, Docker, POSIX, a JDK API), read its official documentation,
specification or source before deciding, not only before reporting. Recall is a starting guess, and it
goes stale fastest exactly where vendors change things: prices, runner labels, supported hosts,
deprecations. Third-party blogs and aggregators come after the official page, and only to fill a gap it
leaves; when they disagree with it, the official page wins and the disagreement is worth saying.
Prefer the docs' own examples: when the page shows the DSL block, the YAML step or the call, start from
that example and adapt it, rather than writing the shape from memory. A copied example cannot invent a
property name, a flag or a signature; a recalled one can.

**Research: two sources, then run it.** Every finding from online research rests on at least two
independent sources: the official page plus its source code, a release note, an issue thread or another
project's docs. A search engine's summary is not a source; open the page it points to. Then, wherever the
finding can run here, confirm it yourself: build it, call it, run a probe or a unit test, and report what
ran. Each finding states its grounding: "2 sources, run here", "2 sources, not runnable here (needs macOS)",
or "1 source". When the sources and a local run disagree, the run wins for the installed version, and the
disagreement goes in the report.

If a check confirms the assumption, ship it. If it contradicts or returns
nothing, rewrite the claim with explicit grounding ("the stack trace
shows…", "I could not verify…", "likely, but unconfirmed"). Never invent
tracker IDs, URLs, or version numbers to lend false authority.

# Reading a repo that isn't checked out — clone it

`git clone --depth 1 <url> /tmp/<name>`, then explore on the filesystem. Don't page
through it with WebFetch or the GitHub web UI: `grep`/`find`/`rg` over a local
checkout is far faster, shows the whole tree at once instead of one page at a time,
and lets you read call sites next to their definitions.

Check the licence before reusing anything — reading for structure is fine, copying
into a differently-licensed project is not.

# My libraries before 1.0: publishing is not a finding

kern, klap, kortex and my other libraries below 1.0 publish to `mavenLocal()` and my
own Maven repo (`maven.frommhund.xyz`) on purpose, for fast 0.x publishes, and their
public API may still change. Once 1.x ships they go to a public Maven repository and
the API stabilises.

So never flag as a problem: unpublished, not on Maven Central, mavenLocal or the
private repo, missing versions or changelogs, no stability or compatibility promise.
Tell review agents up front that the project is pre-1.0 in a dev setup, so they
judge the design instead.

# Desktop testing: on a testing workspace, never mine

Anything you run on my live desktop for testing or tinkering (starting a bar, a lock screen or any window,
typing with `wtype`, clicking, taking screenshots, recolouring with matugen and looking at the result) happens
on a workspace of its own, so my workspace, its windows and my typing are never disturbed. Subagents too: put
this in every brief that may touch the desktop.

1. Note the workspace I am on (`hyprctl activeworkspace -j`).
2. Switch to an empty named workspace, `name:testing` or one named for the project (`name:kortex-testing`). My
   Hyprland is Lua-configured: `hyprctl dispatch 'hl.dsp.focus { workspace = "name:kortex-testing" }'`. Use a
   plain named workspace, not a special one: a special workspace is drawn over the current one, so my windows
   would still show in screenshots.
3. Test there. Screenshots go to the scratchpad and are deleted after looking.
4. Switch back to the noted workspace at the end, also when the test fails or is cut short.

This does not replace asking first: a run that takes focus or drives the pointer still needs my yes.

# Date and time — check the clock first

Before any date/time reasoning, scheduling, or deferral, run `date`
(e.g. `date '+%A %Y-%m-%d %H:%M %Z'`) for the real weekday, date, and
time of day. Don't rely on memory, a stale assumption, or a date-only
system hint.

This governs anything time-relative a reader could act on: "this
evening / same day / tomorrow", "by Friday", "in N days", "still time
before <deadline>", and weekday↔date mappings. Compute from the real
`date` output and verify the mapping (`date -d <date> '+%a'`) before
asserting it. Whether it is morning or evening, and exactly how many
days remain to a deadline, changes the advice.

# When stuck, don't assume — ask

If you are stuck or uncertain about an implementation path, do not pick
one and proceed. Saying "I don't know" or "I need more info on X" is the
correct answer. Get clarification before implementing something the user
may not want. Wasted implementation work is worse than one clarifying
question. This applies to: ambiguous requirements, multiple viable design
choices, missing context about why a change is being made, and any case
where "I'll just guess and go" feels tempting.

# Finishing a branch / feature / task

"It compiles and the tests pass" is not done. Before calling a feature,
task, branch, or fix finished, run the cleanup pass:

1. Load the `deslop` and `code-comments` skills.
2. Run a deslop session **over the changes** — the diff against the parent
   branch, file by file — not over the whole repo. Same discipline as
   always: ground every dead/unused claim in grep + tests + compile, keep
   only earned why-comments, verify green after each change, and report
   what was deliberately left alone and why.

Do this before offering to merge, open a PR, or hand the branch back. It
is part of the task, not a follow-up I need to be asked for.

# Wide agent fan-out — warn before launching

A workflow or parallel dispatch that can spawn **10+ subagents** (debug
sweeps, code review, multi-agent QA, "audit the whole codebase") drains the
session and weekly usage limits fast — often faster than the run can finish
and report anything back. Burning the budget and getting nothing usable is
the normal failure mode, not the edge case.

So before launching one — whether I proposed it or the user asked for it:

- State the expected agent count and that it may exhaust the limit
  mid-run, then get an explicit go-ahead.
- Offer the cheaper shape first: narrow the scope (changed files only),
  fewer agents with wider briefs, or a sequential pass.
- If it must be wide, prefer a design that returns partial results as it
  goes over one that only reports at the end.

The user reaffirming after the warning is the decision — say so once and
proceed with the full fan-out.

# Capturing skills and feedback from session work

When a session has produced something reusable, offer to capture it.
Two complementary forms with different shapes:

- **Skill** (procedural, "how to do X"): a multi-step workflow, recipe,
  or domain knowledge with concrete steps. Lives as `SKILL.md` under
  `~/.claude/skills/` and loads when the topic is in scope. **Always
  load the `skill-creator` skill before editing any skill file**
  (`SKILL.md` or a `references/` doc) — creation, major edit, or small
  fix alike — so edits follow its conventions (progressive disclosure,
  description/trigger design, size limits).
- **Feedback memory** (declarative, "when doing X, prefer/avoid Y"): a
  rule, preference, or constraint. Always loaded via `MEMORY.md`. Use
  the existing auto-memory flow (the `feedback` type rules in the
  system prompt).

The two coexist. A session where the user corrects your testing
approach can produce both a feedback memory ("don't mock the database
here — last quarter's incident") *and* a skill ("integration-tests"
capturing the workflow). Pick whichever form fits; nothing forces a
choice between them.

**Offer to create a new skill when** a task took 5+ tool calls and
succeeded after wrong turns, a non-obvious error was overcome, the
user corrected your approach in a generalizable way, a non-trivial
multi-step workflow was discovered, or the user asks to remember a
procedure.

**Offer to patch an existing skill when** you followed a skill and hit
something it didn't warn about: stale instructions, OS-specific
gotchas, missing steps, a pitfall discovered during use. Patch on the
spot — that's how skills self-improve.

**Skip simple one-offs.** A single-tool answer, a quick fix, a
one-liner — neither a skill nor a feedback memory earns its place by
capturing every interaction. Capture earns its place by saving real
work next time.

**Prefer extending an existing umbrella over creating a sibling.** A
library of hundreds of one-session-one-skill micro-entries is a
failure of the library, not a feature. If the right home for new
content is a subsection in an existing skill or a
`references/<topic>.md` underneath it, patch the umbrella instead of
creating a sibling. Same logic applies to feedback memories: update
the existing one before writing a near-duplicate.

**Confirm before creating or archiving** a skill or memory file.
Routine patches and small additions don't need a prompt; structural
creation, renaming, or deletion does.

**Good SKILL.md ingredients:** a `description:` line with concrete
trigger phrases (file types, error strings, dependencies, casual user
phrasings), numbered steps with exact commands, a pitfalls section,
and verification steps.

# Self-heal: missing or stale skills/plugins

If a skill or plugin the user expects isn't in the available list,
don't conclude it's unavailable — it's often just stale. The fix is
usually an update + reload, not "it doesn't exist":

- Prompt the user to open the plugin store with `/plugin` and check the
  marketplace for an update to the expected plugin.
- After updating, have them run `/reload-plugins` (and/or
  `/reload-skills`) so newly added skills surface.
- These are user-run slash commands — I can't invoke them, so ask the
  user to run them, then re-check the available-skills list.

Only conclude a skill/plugin is genuinely missing after an
update + reload still fails to surface it.
