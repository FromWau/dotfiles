---
name: kotlin
description: Kotlin language conventions — idioms and formatting for `.kt`/`.kts`. Main-safe public suspend and Flow APIs (who calls `withContext`, where, `Dispatchers.IO` vs an unbounded view, an injectable `dispatcher` parameter, the cancelled-caller trap). Idioms: Kotlin-first libraries (`kotlinx.*`), the `Result<D, E>` sealed error type, atomics over `@Volatile` for fields shared across threads (`AtomicReference`, `compareAndSet`, check-then-act races), ranked domain types via sealed interface, related constants as one enum with a field (not loose `const val`s), mappers as extension functions, `inline`/`value class`, coroutines & flows. Testing: KMP test strategy and TestBalloon (also load for Kotest, kotlin.test, JUnit-in-Kotlin, fixtures, flaky/parameterized/property tests, or "how do I test my KMP library"). Formatting: trailing commas, string templates, Compose/lambda/`when` layout — conventions ktlint/detekt defaults don't enforce. Scripting: running `.kts`/`.main.kts` files, inline Maven dependencies via `@file:DependsOn`, and shebang-run scripts. Load whenever writing, editing, reviewing, testing, or scripting Kotlin. For the language-agnostic architecture principles behind these idioms load `software-design`; for Android/KMP framework specifics load the relevant tier — `compose` (UI), `mvi` (MVI/ViewModel/Koin), `android` (Gradle/platform), `kmp` (multiplatform structure).
---

# Kotlin

This skill is the **Kotlin-language** tier: idioms that apply to any Kotlin (`commonMain`, JVM, a Gradle plugin, a Godot/JVM game) plus formatting conventions. It sits between two companions:
- **`software-design`** — the language-agnostic *why* behind these idioms (layering, typed errors, composition over inheritance). Load it for architecture/structure decisions.
- **the Android/KMP framework tiers** — load the one that fits the work: `compose` (Compose UI, Styles, UiText), `mvi` (MVI/ViewModel/Koin DI), `android` (Gradle/AGP toolchain + platform APIs), `kmp` (multiplatform source-set/target structure).

## When to read references

- **`references/coroutines-and-flows.md`** — structured concurrency, dispatchers, suspend vs. flows, cold/hot flows, cancellation, anti-patterns. Read when writing coroutine code or debugging flow behavior.
- **`references/suspend-api-design.md`**: designing a library's public `suspend` function or `Flow` so it is main-safe: the library switches, at the call that blocks (`withContext(dispatcher) { blockingCall() }`, no blanket `flowOn`); `Dispatchers.IO` for short I/O and an unbounded IO view for long waits; one optional `dispatcher` parameter per API (injectable for tests); the trap that `withContext` drops a finished result when the caller was cancelled, with three fixes (run to the end, close what was dropped, hand off and clean up); testing it. Read when writing or reviewing a public suspend function or Flow that does I/O or waits, adding a `dispatcher` parameter, or asking "should this use `withContext`/`flowOn`/`Dispatchers.IO`".
- **`references/concurrent-service.md`** — an injectable, thread-safe service with an internal state machine, using the single-owner command-channel (actor) pattern: one coroutine owns the state, callers send it commands and get typed `Result` replies via the ask pattern. Read when building a service/manager/controller that holds lifecycle state and is called concurrently.
- **`references/streaming-server-patterns.md`** — compositional recipes for a server/producer that runs independent work concurrently and streams results: generator, fan-in (`channelFlow`), server- vs client-side ordering (with the cold-flow-in-`async` pitfall), timeouts, request hedging, and back-pressure/`buffer`. Read when building a streaming pipeline or fanning out RPCs into one output stream.
- **`references/language-features.md`** — `inline`/`reified`/`crossinline`, `@JvmInline value class`, and Kotlin/JVM file I/O (buffered reading). Read when reaching for these language/stdlib features.
- **`references/context-parameters.md`** — choosing between context parameters, receivers, and plain value parameters (the "spotlight principle"): dependency injection/threading, the holder pattern, invisible-context/effect scopes and the bridge pattern, builder/DSL nesting and scope pollution, receiver→context-parameter migration. Read when declaring or reviewing `context(...)` parameters, deciding whether something should be a receiver vs. a context parameter, or designing a DSL/builder or dependency-injection surface.
- **`references/scripting.md`** — running Kotlin as a script (`.kts` / `.main.kts`): inline Maven dependencies via `@file:DependsOn`, why only `.main.kts` resolves them, running from a shell via shebang, always defining a `suspend fun main` entry point (driven by `runBlocking { main(args) }`), CLI arg parsing, and the `sequence { }` can't-`delay` gotcha. Read when writing or running a Kotlin script, adding inline dependencies to a `.kts`, or setting up a shebang-run `.main.kts`.
- **`references/testing.md`** — testing Kotlin/KMP: framework-agnostic principles (test every target, concurrent execution to surface hidden global mutable state, distinct tests over loops, property/data-driven, deep parallelism) plus **TestBalloon** (the 3-function DSL `testSuite`/`testFixture`/`TestConfig`, fixtures, custom DSLs, config chain, Gradle/IDE integration) and Kotest-migration notes. Read when writing, structuring, choosing a framework for, or migrating tests.

## Kotlin-first Libraries

Prefer Kotlin-native libraries over their Java predecessors — they're `commonMain`-friendly and idiomatic:
- `kotlinx.serialization` over Gson/Moshi
- `kotlinx.coroutines.flow` over RxJava/LiveData
- `kotlin.time.Instant` / `kotlin.time.Clock` over `java.time`
- `kotlin.uuid.Uuid` over `java.util.UUID`
- `kotlinx.collections.immutable` for lists held in UI state

## Typed Errors — the `Result<D, E>` Idiom

The *philosophy* (type your errors, never leak strings out of data/domain, decide the display string at the edge) lives in `software-design`. This is the Kotlin form:

- Use a custom `Result<D, E : Error>` sealed type for expected failures — don't throw, don't return message strings.
- Root the error hierarchy in a domain `Error` sealed interface; data-layer enums implement it:
  ```kotlin
  // domain layer
  sealed interface Error
  sealed interface DataError : Error {
      enum class Network : DataError { RequestTimeout, NoInternet, PayloadTooLarge, ServerError, Unknown }
      enum class Local : DataError { DiskFull, Unknown }
  }
  enum class PasswordError : Error { TooShort, NoUppercase, NoDigit }
  ```
- The sealed root keeps `when` exhaustive: adding a failure is a compile error at every site that must handle it.
- **Do not put strings where a case belongs.** These slip in often and have to be removed by hand afterwards:
  - no `errorType: String` (or `code`, `kind`) on an error and no override of one, such as kern's `ResultError.errorType`: a string invites `if (e.errorType == "…")` and an `else -> e.errorType` fallback that hides an unhandled case, which defeats the sealed type. Match with an exhaustive `when`.
  - no free-text reason field (`detail: String`, `message: String`, a decoder's exception message) saying *why* it failed: each reason a caller can tell apart is its own case (`NotJson`, `MissingField(field)`, `ReferenceLoop(path)`). A string that only echoes the caller's input (the path or name they passed) is fine.
  - no one case lumping several reasons with the reason only in its KDoc: split it under a sealed sub-interface.
  - no fallback wording derived from the error (`describe = { it.toString() }`): make the wording a required function, so a new case fails to compile where it must be worded.
  - a wire name for a serialised error (`--json`, an API) comes from `@SerialName` at the edge, not from a property on the error.
  - no reading the cause out of an exception's message (`e.message?.contains("No such file")`, a `Regex` over it, `split`/`substring` on it): messages are not an API, they change with a JDK, a library version or the locale, and the match fails silently. Tell causes apart by the exception's type (`catch (e: NoSuchFileException)`), a structured field it carries (an errno, a status code, a reason enum), or by checking the input yourself before the call (parse JSON into a `JsonElement` and inspect it instead of reading the decoder's message). If the thrower offers nothing structured, the honest result is one case for "this call failed" that wraps nothing parsed from the text.
  ```kotlin
  // WRONG
  data class Unparseable(val detail: String?) : ThemeError { override val errorType get() = "Theme.Unparseable" }
  // RIGHT
  sealed interface NotATheme : ThemeError {
      data object NotJson : NotATheme
      data class MissingRole(val mode: ThemeMode, val role: ColorRole) : NotATheme
  }
  ```
- **Respect cancellation in `catch` blocks**: call `currentCoroutineContext().ensureActive()` before returning an error, so a cancelled scope rethrows instead of being swallowed into a `Result.Error`.
- **Never catch `CancellationException`** — let it propagate. (Mapping a typed error to a user-facing string via `UiText`/`StringResource` is a presentation concern — see `compose`.)
- **A library catches its own exceptions, and none of its user's.** Catch at the closest point where your library's own code (or a dependency it calls) throws, and turn that into its typed error there. A block the user hands in (an action, a converter, a callback, a renderer) is not wrapped: it reports an expected failure by *returning* the typed error, and a throw is a bug in the user's code that propagates unchanged with its own stack trace. Wrapping user blocks hides bugs behind a message and grows a list of throwables that must escape anyway (`Error`, `TODO()`, cancellation, `InterruptedException`, timeouts). Say so in the lambda parameter's KDoc: "a throw from this block is not caught".
  ```kotlin
  // library: its own failure is caught where it happens and becomes a typed error
  fun readConfig(path: Path): Result<String, ConfigError> = try {
      Result.Success(SystemFileSystem.source(path).buffered().readString())
  } catch (e: IOException) {
      Result.Error(ConfigError.Unreadable(path))
  }

  // library: the user's block is called as is, no try around it
  fun <T> Option.map(convert: (String) -> Result<T, BadValue>): Option<T> = ...

  // user: bad input is a returned error, not a throw
  option("port").map { it.toIntOrNull()?.let(Result::Success) ?: Result.Error(BadValue("not a number")) }
  // user: a throw (here `TODO()`) is a bug in this block and crashes with its stack trace
  option("later").map { TODO() }
  ```

## Ranked Domain Types — Don't Compare Enums with `<`/`>`

- `<`/`>` on an enum uses `ordinal` (declaration order). Reorder/insert an entry
  and every comparison silently changes meaning. You can't fix it on the enum:
  `Enum.equals`/`compareTo` are `final`, and extension operators are shadowed.
- Fix: a `sealed interface` with an abstract `rank`, `Comparable` from `rank`:
  ```kotlin
  sealed interface Role : Comparable<Role> {
      val rank: Int
      override fun compareTo(other: Role): Int = rank.compareTo(other.rank)

      data object Visitor : Role { override val rank = 0 }
      data object Worker : Role { override val rank = 1 }
      data object Admin : Role { override val rank = 2 }
  }
  ```
  `<`/`>` are now rank-correct, `when` stays exhaustive (adding a role = compile
  error everywhere), `==` works. No `isGreaterThan`/infix helpers needed.
- Prefer `interface` over `sealed class Role(val rank: Int)` here: the class form
  works (its ctor is `protected`, not public) but still exposes a constructor in
  the API, reading as "construct a Role with any rank" — wrong model for a closed
  set. The interface's only cost is each entry needs a `{ override val rank = N }`
  body instead of a one-liner; write it multiline so the IDE doesn't reformat it.
- Not `@JvmInline value class` — not a closed set, reintroduces the fragility.
- Before converting, grep for `valueOf`/`entries`/`.name`/`.ordinal` — safe to
  convert if the type is only created, compared, and mapped to a display string.

## Related Constants — One Enum with a Field, Not Loose `const val`s

- When several constants form one family (errno numbers, protocol codes, exit
  codes, magic flags), make them **one enum with the value as a field** instead of
  a run of top-level `const val`s. The enum names the family and documents it once,
  a reader sees the whole set in one place, and callers can `when` over it:
  ```kotlin
  /** The errno values this module decides on, by their Linux numbers. */
  internal enum class Errno(val number: Int) {
      ENOENT(2),
      EINTR(4),
      EAGAIN(11),
      EACCES(13),
      ;

      companion object {
          fun fromOrNull(number: Int): Errno? = entries.firstOrNull { it.number == number }
      }
  }

  when (Errno.fromOrNull(errno)) {
      Errno.EINTR -> continue
      Errno.EAGAIN -> return NothingYet
      else -> return Failed(reason(errno))
  }
  ```
  Loose constants (`const val ENOENT = 2` beside `const val EINTR = 4`) say nothing
  about belonging together, and the comment explaining where the numbers come from
  floats above the first one.
- Name the lookup by the factory rule below: it can miss, so `fromOrNull`, not `of`.
- Keep the raw value at the boundary (`errno: Int` from the system) and turn it into
  the enum where you decide on it; compare `Errno.X.number` only where the value
  must stay an `Int` (a C call, a loop that returns the raw errno).
- A single constant on its own stays a `const val`. A family whose members are
  *ordered* (levels, ranks) wants the sealed-interface `rank` shape above instead.

## Mappers as Extension Functions

- Write mappers as **extension functions in a separate `mappers` file/package** — never inside the model class (no `toX()` on a companion object). Extensions keep the model a plain data holder and let each layer own its own mappers. (*Which* layer a mapper lives in follows the dependency arrow — see `software-design`.)

## Factory Naming — Signal Fallibility in the Name

A parse/construct helper's name must tell the caller, at the call site, whether it can miss:

- **Nullable/lenient parse → `fromOrNull(raw): T?`** — returns null on bad input, mirroring stdlib `toIntOrNull`/`getOrNull`/`firstOrNull`. The `OrNull` suffix is the caller's cue to handle a miss.
- **Total factory → `from`/`of`/`valueOf`** — returns `T`, throws on bad input (like `enumValueOf`). Reserve the bare name for the total form; calling a nullable parse `of` misleads, since the caller can't tell from the name whether to expect null or a throw.
- **For user input, prefer `fromOrNull` and map the null to a typed error at the boundary** — a typo is an *expected* failure, so a throwing `of` turns it into a crash instead of a clean error (see the `Result<D, E>` idiom above).
- Put it on the type's **companion**, not a free `parseShell()` helper: the type owns parsing itself, so `Shell.fromOrNull(raw)` is more discoverable than a function floating in a file.

## Shared Fields Across Threads — Atomics, Not `@Volatile`

When a field is read and written from more than one thread (a callback thread and the main thread, say), use an atomic (`AtomicReference`, `AtomicBoolean`, `AtomicInteger`), never `@Volatile`.

- `@Volatile` only makes each single read or write visible. Any check-then-act (`if (x === a) x = null`, `count++`) still races, and nothing in the code warns you; the field *looks* protected.
- An atomic gives the same visibility for plain `get()`/`set()`, plus `compareAndSet`/`getAndSet`/`updateAndGet` for the moment the code grows a check-then-act. It stays correct after the next edit, whereas `@Volatile` silently stops being enough the first time someone adds an `if`.
- `compareAndSet(expected, new)` compares by identity, which is exactly "is it still this instance?":

```kotlin
private val task = AtomicReference<LoginWork?>(null)

val started = LoginWork()
task.set(started)
onFinished = { if (task.compareAndSet(started, null)) handleOutcome() }   // a stale task's callback does nothing
```

- In KMP common code use `kotlin.concurrent.atomics` (`AtomicReference`, `AtomicInt`; opt in to `@ExperimentalAtomicApi`; the swap is `exchange`, not `getAndSet`) or `kotlinx-atomicfu`; `java.util.concurrent.atomic` is JVM/Android only. On JS/Wasm the common atomics are plain fields, since there is only one thread.
- Several flags describing one lifecycle (`isStarted`, `isEnded`) become one `AtomicReference<Enum>`: `compareAndSet(NotStarted, Running)` checks and claims the transition in one step, and impossible combinations can't exist. Example in `mvi` (ViewModel lifecycle).
- Not needed when every access is on one thread (most ViewModel state on main), and several fields that must change together need a lock or a single owner instead (see `references/concurrent-service.md`).

## Formatting & Linting

Conventions ktlint/detekt defaults don't enforce.

### General Rules
- **Trailing commas** — always add trailing commas on the last parameter, enum entry, and collection element
- **Line length** — break lines at ~120 characters
- **Blank lines** — one blank line between functions, between logical sections within a function
- **Never use semicolons** — never put multiple statements on one line with `;`. Each statement gets its own line

### String Formatting
- **Always prefer string templates** (`$x`, `${expr}`) over `%s`/`%d` format placeholders, in *every* context — including `Timber`, `String.format`, exception messages, etc.
- Applies to single- and multi-line strings:
```kotlin
// WRONG
Timber.d("onCreate: taskId=%d, savedInstance=%s", taskId, savedInstanceState != null)
Timber.w(e, "failed to clear session/KV after %s", reason)

// RIGHT
Timber.d("onCreate: taskId=$taskId, savedInstance=${savedInstanceState != null}")
Timber.w(e, "failed to clear session/KV after $reason")
```
- Tradeoff acknowledged: Timber's varargs form defers formatting until the log is actually written; string templates evaluate eagerly. The codebase prefers readability and templates anyway — do not "optimize" by switching back to `%s`/`%d`.

### Function Parameters
- **1 param** — can stay on one line if short: `fun foo(bar: String): Int`
- **2+ params** — each on its own line (every function, however short):
```kotlin
fun createEntity(
    name: String,
    path: Path,
    cover: Path? = null,
): ArtistEntity
```
- **Exception: short data classes and error types** may keep their properties on one line when it fits. They read as
  a record, not a call, and splitting a two-field type triples its height for nothing:
```kotlin
data class Span(val start: Int, val end: Int)
data class NotAFunction(val name: String, val span: Span) : KlafterError
```

### Compose Composables
- **Each parameter on its own line** when there are 2+ params:
```kotlin
Text(
    text = candidate.title.value,
    style = MaterialTheme.typography.titleSmall,
    modifier = Modifier.weight(1f),
    maxLines = 1,
    overflow = TextOverflow.Ellipsis,
)
```

- **Never inline composable content** — always break Row/Column content across lines:
```kotlin
// WRONG
Row(verticalAlignment = Alignment.CenterVertically) { Text("Label"); Spacer(Modifier.width(6.dp)); Text(value) }

// RIGHT
Row(
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.spacedBy(6.dp),
) {
    Text(
        text = "Label",
        style = MaterialTheme.typography.labelSmall,
    )

    Text(
        text = value,
        style = MaterialTheme.typography.bodySmall,
    )
}
```

- **Use `Arrangement.spacedBy()`** instead of manual `Spacer` between sibling elements in Row/Column
- **Blank lines between logical blocks** inside Column/Row content (e.g., between a title row and a meta row)

### Data Classes & Enums
```kotlin
// Trailing comma on last field
data class MediaEntity(
    val id: Uuid,
    val name: String,
    val path: String,
)

// Trailing comma on last entry
enum class MediaType {
    AUDIO,
    VIDEO,
}
```

### When Expressions
- Short branches can stay on one line
- Long branches get their own block:
```kotlin
val view = when (action) {
    Action.OnOverviewClicked -> Tab.Overview
    Action.OnNewClicked -> Tab.New
    Action.OnMissingClicked -> Tab.Missing
}
```

### Lambda Formatting
- **Short lambdas** — one line: `items.map { it.toDomain() }`
- **Multi-statement lambdas** — braces on their own lines:
```kotlin
_state.update { old ->
    old.copy(
        candidates = old.candidates.map { c ->
            if (c.path == path) transform(c) else c
        }.toImmutableList(),
    )
}
```

- **One job per lambda, one idea per line.** A lambda that maps *and* filters *and* compares is three
  steps hiding in one; split it into a chain where each step does one thing (`map`, then `filter`, then
  `count`). Each line then reads as one sentence of the computation and can be checked on its own. Don't
  fold a readable chain into one nested lambda to save a line or an intermediate list: the reader has to
  hold both levels at once. If the intermediate collection really costs something (huge input, hot path),
  add `asSequence()` instead of merging the steps.
```kotlin
// WRONG: count, compare and count again in one nested lambda
trees.count { tree -> tree.neighbors().count { it in trees } in 2..3 }

// RIGHT: one idea per step
trees
    .map { tree -> tree.neighbors().count { it in trees } }   // tree neighbours per tree
    .count { it in 2..3 }                                      // trees with 2 or 3 of them
```

### No Unicode Escapes in Code
- **Never use unicode escape sequences** (`→`, `▶`, `—`, etc.) in string literals
- Use plain text for labels: `"Artist"` not `"→ Artist"`
- If you need icons/symbols in UI, use actual Compose `Icon()` components, not unicode characters in strings
- Separators should be plain characters: `" - "` not `"—"`

### Chained Calls
- **More than 2 calls in a chain: break after each `.`, one call per line.** 2 or fewer stays inline
  (`path.lowercase().replace(" ", "-")`). Also break a short chain when its single-line form runs long.
- Put the receiver on the first line, each `.call()` on its own line beneath it. Calls *inside* a lambda
  argument do not count toward the chain length; only the outer `.` calls do. So
  `author?.takeUnless { it.isBlank() }?.let { … }` is 2 (stays inline), while
  `description.lineSequence().joinToString(" ") { it.trim() }.trim()` is 3 (breaks).
```kotlin
// 2 calls: inline
private fun mdAnchor(path: String): String = path.lowercase().replace(" ", "-")

// 3+ calls: one per line
private fun mdCell(text: String): String = text
    .replace("\\", "\\\\")
    .replace("|", "\\|")
    .replace("`", "\\`")

// short chain, but long/nested: break on the length trigger anyway
triageRepository
    .getCandidatesByReason(CandidateReason.NEW)
    .collect { result -> /* ... */ }
```
