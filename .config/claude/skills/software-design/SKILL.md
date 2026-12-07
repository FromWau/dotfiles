---
name: software-design
description: Language-agnostic software design and architecture principles — single source of truth (resolve layered config/env/CLI inputs once into one computed value instead of re-deciding precedence everywhere), clean-architecture layering and dependency direction, when an abstraction earns its keep, use cases vs. repositories, model/mapper boundaries, composition over inheritance, and typed-error handling philosophy. Load this whenever a task involves a structure or architecture decision in ANY language — where a piece of code belongs, how to resolve config/flag/precedence into one source of truth, whether to introduce an interface/base class, how to slice layers or packages, how to model errors, how to shape data crossing a boundary, or whether to act on vs. suppress a linter/static-analysis finding. Applies during design, code review, refactoring, responding to a lint or complexity warning, and "where should this go?" questions, even when no framework is named. Also covers library/API design (`references/library-design.md`): extension points and escape hatches over feature bloat, small composable interfaces vs. fat classes, observability via typed event hooks not logging, design-for-testability (simulate the clock, inject a fake/faulty filesystem, run I/O in memory), graceful degradation, and free-when-unused structures — load it for any "how should I design this library/API/plugin system", "how do I make this testable", or "how do I add an extension point" question. Also covers the simple-and-predictable rule for tools and libraries: do exactly what was asked, add no guard rails, heuristics or special cases for odd inputs or unusual setups (the way `rm` keeps no list of protected files), still report every failure as a typed error, and document sharp edges instead of padding them; load it whenever deciding how a CLI, library or API should react to misuse, a weird environment, or a risky-looking input. For the Kotlin expression of these ideas load `kotlin`; for Android/KMP framework specifics load the relevant tier — `compose` (UI), `mvi` (MVI/ViewModel/Koin), `android` (Gradle/platform), `kmp` (multiplatform structure).
---

# Software Design

These are altitude-independent principles — they hold in Kotlin, Rust, Python, TypeScript, GDScript. Examples are written in Kotlin/Android because that is the primary codebase here, but the *reasoning* is what transfers; don't read the example's language as a constraint on where the rule applies.

Two companion skills sit below this one:
- **`kotlin`** — the Kotlin-language expression of these ideas (the `Result<D, E>` sealed idiom, mappers as extension functions, ranked domain types, coroutines).
- **the Android/KMP framework tiers** — `compose` (Compose UI), `mvi` (MVI/ViewModel/Koin), `android` (Gradle/platform APIs), `kmp` (multiplatform structure).

## When to read references

- **`references/library-design.md`** — designing a library, framework, API, or plugin system that others depend on. Covers extensibility as escape hatches (keep the core small; a good extension point can become your own internal architecture), small composable interfaces vs. fat classes, observability via typed event hooks instead of logging, design-for-testability as a first-class driver (own your scheduling to simulate the clock, inject a fake/faulty filesystem, run I/O in memory), graceful degradation ("play hurt"), free-when-unused immutable structures, and the tail risk of dynamic resource optimization. Illustrated with OkHttp/Okio internals but the moves are language-agnostic. Read when building or reviewing a reusable API, adding an extension point, or making a subsystem testable.

## Single Source of Truth

Prefer this by default. Every piece of state or configuration has exactly one authoritative owner; everything else *derives* from it or *observes* it, never a second copy that can drift. Duplicated truth is where "works here, wrong over there" bugs come from.

- **Runtime state — one owner, everyone else observes.** In a synced app the local database is the source of truth: server data flows in through sync, the UI observes the local store, never the network directly.
- **Layered inputs — resolve once, then freeze.** When a value can arrive from several sources with a precedence — e.g. `CLI args > environment > config file > defaults` — compute the winner **once**, at startup, into a single immutable resolved object the whole session reads. The precedence rule then lives in exactly one place. Don't scatter the check across call sites: if twenty of them each re-ask "in args? no, env? no, config?…", that decision logic is duplicated twenty times and they *will* disagree the day someone edits one. Resolve → freeze → read the computed value everywhere.

## Layering & Dependency Direction

- **Separate the layers by responsibility**:
  - **Domain** — what the concepts *are*: models, repository interfaces, error types. The core of the app.
  - **Data** — how they're fetched/stored: repository implementations, DAOs, network clients, mappers.
  - **Presentation** — how they're shown/driven: view-state, user intents, the object that orchestrates them (e.g. a ViewModel).
- **Dependency direction points inward**: Data → Domain ← Presentation. The domain is the innermost layer and **depends on nothing** — not on data, not on presentation, not on any framework or platform SDK. A change in the data or presentation layer must never force a change in the domain. If you find the domain importing a database or UI type, the arrow is backwards.

## Package by Layer, Not a `util` Dustbin

- **Never create a top-level `util` package** alongside your layers — it becomes an undefined extra layer with no access rules, and everything slowly leaks into it. Every helper belongs to exactly one layer:
  - display/date/string formatting for the UI → `presentation/util`
  - a generic `Result` wrapper, domain-level helpers → `domain/util`
  - HTTP status parsing, API error mapping → `data/util`
- Create `util` sub-packages *within* each layer, not as a feature-level sibling. The layer a helper lives in is a claim about what it's allowed to depend on — a floating `util` package makes no such claim, so it becomes a magnet for coupling.

## Abstractions — Only When You Have Two Implementations

- Introduce an interface/abstraction **only if you have, or concretely plan to have, at least two implementations**. Valid reasons:
  1. swapping the underlying library (one HTTP client vs. another),
  2. test doubles (a fake implementation for unit tests).
- **Over-abstraction is a real cost**, not a neutral "clean" default. Clicking through five files to understand what a single button does is a failure mode. An interface with one implementation adds indirection and buys nothing.
- Don't abstract mappers or use cases just because it *feels* tidy. If there will only ever be one implementation, the interface is noise.
- If you don't write tests and don't plan to, there is almost never a reason for an abstraction beyond a repository interface (which exists to hide the data source from the domain).

## Linters Are Nudges, Not Verdicts

Static-analysis findings (a lint, a complexity/`too-many-methods` checker, a style rule) are heuristics: a signal that something *might* be a smell or *could* read better. They are not correctness rules and not orders — treat each as a question to answer, not a command to obey.

- **The honest test before "fixing" one:** *would I make this change if the tool weren't complaining?* If no, you are silencing the tool, not improving the code — and a silencing change usually costs more than the finding it hides.
- **Don't let a fix break an invariant.** Flattening, extracting, or reordering to satisfy a rule can violate a single source of truth, cross a typed-error boundary, or split single-owner state that must stay together. A green check never beats correctness.
- **Don't add a needless abstraction to score points.** A delegate, wrapper, or layer introduced only to drop under a threshold is exactly the over-abstraction the rule above warns against: the reader now hops through indirection that exists to please a tool, not to model anything.
- **Inconsistency is the tell.** If you change one unit to get it under a threshold but leave its identical sibling alone, the change is threshold-driven, not design-driven. Either it is a real improvement worth doing everywhere the shape occurs, or it is not worth doing at all.
- **Some findings are false positives for legitimate shapes.** A `too-many-methods` warning on a class whose surface is dictated by a wide interface it must implement (an RPC facade, a driver/adapter over a broad API) flags a count that is externally imposed, not accidental complexity — the class still has one responsibility. Accept it honestly: suppress or baseline it with a one-line rationale, applied consistently across the siblings that share the shape, rather than contorting the code to trick the counter. An honest suppression reads better than a clever dodge.

## Use Cases — Higher-Level Business Logic Only

- A use case captures **something the user is consciously doing** — registering, saving a note, making a purchase, exporting data. It earns its place when it **combines multiple sources** (local store + remote API + scheduler) or **orchestrates meaningful side effects** (save + fire analytics + schedule a retry).
- **Not every isolated function is business logic.** A `DeleteDigitUseCase` that just calls `pin.dropLast(1)` is a utility masquerading as a use case. Drop it.
- **Use cases vs. repositories is either/or.** A rich repository that already orchestrates + a use case that just forwards to it = pointless overhead. Pick one home for the orchestration and delete the empty layer.
- **Scale the decision to project size.** Even done right, many use cases end up as empty forwarders (`GetNotesUseCase` just calls the repo). For small/medium projects, lean toward *no* use cases — keep orchestration in the repository or the presentation orchestrator. The pattern pays off in **larger** projects, where bundling steps behind one call (`LogoutUseCase` = clear session + clear cart + revoke token) saves re-deriving what an operation entails every time.
- **One use case = one public operation.** Multiple public entry points means multiple use cases.
- Formatting/display logic is presentation, not business logic — it belongs in UI mappers, never in a use case.

## Models & Mappers — One Shape Per Boundary

Give each boundary the data shape that boundary wants, and map between them:

- **Domain model** — what the concept *is* in your app. Rich, convenient types. Lives in the domain layer.
- **Storage entity** — optimized for the database: primitive/serializable fields. Data layer.
- **Transport DTO** — matches the wire format (JSON fields, etc.). Data layer.
- **UI model** — pre-formatted for display (`"1.34 km"`, `"05:45"`). Presentation layer. **Optional** — only when the UI needs heavily transformed values; simple screens use the domain model directly.
- **Keep entities/DTOs separate even when the fields currently match the domain model.** Their field names are implicitly coupled to a schema you don't control (the DB migration, the server's JSON) — coupling that to your domain model means a wire rename ripples into your core.
- **Where each mapper lives follows the dependency arrow**: data↔domain mappers in the **data** layer; domain→UI mappers in the **presentation** layer. **Never put a mapper in the domain layer** — it would drag data/presentation types inward and break the direction rule. (The *language-level* form of a mapper — e.g. an extension function in a separate file — is a `kotlin`-skill concern.)

## No Base Classes — Compose, Don't Inherit

- **Don't create `Base*` classes** (`BaseViewModel`, `BaseController`, `BaseService`). They violate single responsibility, hide coupling behind a supertype, and accumulate one-off workarounds until every subclass drags along things it doesn't use.
- **Inheritance is not a code-sharing tool.** That's not what it's for. To share behavior:
  - inject a collaborator (pass an `AnalyticsTracker` in the constructor instead of calling `trackScreenView()` from a base `init` block),
  - share utilities via free/extension functions or small focused classes,
  - use **delegation** when you genuinely need polymorphic behavior without a class hierarchy.
- If inheritance is truly needed to *enforce* an architecture, name it for what it enforces (e.g. `MviViewModel`, never `BaseViewModel`) and keep it minimal — no bundled utilities, no shared side effects.

## Error Handling — Type Your Errors, Decide Strings at the Edge

The philosophy is transferable; the concrete `Result<D, E>` type is a `kotlin` concern and the string-resource (`UiText`) wrapper is a `compose` concern.

- **Don't throw exceptions for expected failures** (no network, validation failed, disk full). Those are ordinary outcomes — model them as data with a typed error, and make the caller handle them explicitly. Reserve exceptions for genuinely exceptional/programmer-error cases.
- **Never pass human-readable error strings out of the data or domain layer.** Return a **typed error** (an enum/sealed set). Which string — and which language — the user sees is a *presentation* decision; deciding it deep in the stack hard-codes UI policy into your core and makes localization impossible.
- **Map failures to typed errors at the boundary where they occur** (e.g. HTTP status → error enum in the data layer). Then map typed error → display string in the presentation layer, at the last moment.
- A root error type with per-domain refinements keeps `when` handling exhaustive: adding a new failure becomes a compile error at every call site that must react to it, instead of a silent fall-through.
- **Do not carry the reason as a string.** No `errorType`/`code` string on an error, no free-text `detail` saying why, no one case lumping several reasons, no fallback wording derived from the error: each lets callers match on text and hides an unhandled case, which defeats the typed error. One case per reason a caller can tell apart; a string may only echo the caller's own input. These slip in often and cost a manual cleanup later (Kotlin form in `kotlin`).
- **Never read the cause out of an exception's message.** No `message.contains("denied")`, no regex over `toString()` to pick the typed case: the text is not a contract, and it changes with the runtime version, the C library (glibc and musl word the same errno differently), the platform and the locale, so the mapping breaks silently on exactly the systems nobody tested. Take the cause from something typed: the error code of the OS call you made yourself (errno, a Windows error code), the exception's class, or a second lookup that answers in types. Where no typed source exists, map to an explicit `Other` and keep the raw code rather than guessing from words. Comparing a message is fine only in a test, and then against what the running system itself says.

## Simple, Predictable Tools: No Guard Rails Against Misuse

A tool should do exactly what it says, the same way every time. `rm` deletes what you name; it keeps no list of
"important" files to protect you from yourself, and that predictability is why people trust it. Build CLIs,
libraries and APIs the same way.

- **Apply the same rule to every input.** When a caller passes something odd or runs on a strange setup (a
  symlink loop, a directory another user pre-created, an unusual path), let the tool's ordinary rule decide the
  outcome. Don't add special cases, heuristics, confirmation gates or defensive policies for it. Each guard is
  one more rule callers have to learn, and behaviour that depends on hidden judgement stops being predictable.
  A caller who built a weird setup owns its consequences.
- **Still report what happened.** No guard rails does not mean silent: when the OS or the input makes an
  operation fail, return the typed error as usual (see Error Handling above). The line runs between reporting a
  failure, which a tool always does, and second-guessing a request, which it doesn't.
- **Document sharp edges instead of padding them.** When a plain rule has a surprising consequence on an unusual
  setup (writes follow symlinks; a shared `/tmp` is shared), say so in the docs or a Known limits section and
  leave the behaviour alone. The caller can then decide, for example by passing a different root.
- **Keep the tool's own promises.** Invariants the tool needs to stay correct in ordinary use are not guard
  rails: a write that stays atomic, or a `mkdir -p` that still succeeds when another process creates the folder
  first, protects the tool's contract. Handling a setup the caller built is a guard and stays out, such as
  detecting a symlink loop in a walk: the walk follows links, and the loop is the caller's. The test for any
  proposed check: does it keep a promise the tool makes in normal use, or does it second-guess what the caller
  asked for? Only the first belongs.
- **A ceiling the caller cannot raise is a guard rail wearing implementation clothes.** The obvious guards are
  dynamic: a confirmation, a heuristic, a special case for odd input. The easy one to miss is a constant. A
  4 MiB read cap or a fixed nesting depth is a number you chose, and a caller with a legitimately larger file
  has nowhere to go and no way to ask. Defaults are fine and usually kind; a ceiling with no override is policy
  the caller never agreed to, and it hides as implementation detail rather than reading as interface. Ask of
  every refusal: *can the caller override this?* Make the answer yes unless the next bullet applies.
- **The one refusal a caller may not override is where the failure would not be a value.** Text nested deeper
  than the parser's stack does not produce an error you can hand back: on a native target it is a SIGSEGV, no
  output, nothing to catch. A limit there exists so the failure *can* be a typed error at all, which is keeping
  the tool's promise rather than second-guessing the request. Keep that set small, name each member, and say at
  the point of refusal why it is not a dial.
- **Watch for the same instinct in how you report.** Listing a caller's deliberate, explicitly named
  destructive option, a `force` flag doing exactly what `force` says, as a "sharp edge" or a "remaining
  concern" is second-guessing in prose instead of in code. If they had to name the door to open it, the door
  working is not a finding.
