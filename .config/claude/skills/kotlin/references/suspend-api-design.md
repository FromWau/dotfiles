# Designing a public suspend or Flow API: who switches threads, and where

A library's public `suspend` functions and `Flow`s should be safe to call from any thread, the main thread included.
Android's guidance says it plainly: "Suspend functions should be main-safe ... If a class is doing long-running
blocking operations in a coroutine, it's in charge of moving the execution off the main thread using `withContext`"
(`android docs fetch kb://android/kotlin/coroutines/coroutines-best-practices`). Room works this way: a `suspend` DAO
call moves itself to Room's executor. The caller cannot know which calls block, so the code that blocks moves itself.

These rules were decided for kern (todo item 51, 2026-11-28) and apply to any Kotlin library.

## The four rules

1. **The library switches, never the caller.** No "add `flowOn` yourself" in the docs. A caller that collects a flow on
   the main thread gets no blocking work on it.
2. **Switch at the call that blocks, not around the whole API.** Wrap each blocking call (stat, readlink, a file read
   or write, a lock-file attempt, opening a watch, starting a process, a socket syscall) in `withContext(dispatcher)`.
   Pure work (parsing, rendering, combining, `emit`) stays with the caller. A `suspend` function that is only I/O gets
   one `withContext` around its body. In a `Flow`, wrap the calls inside the builder; no blanket `flowOn`, which would
   also move the pure work and hide which calls block.

   ```kotlin
   fun Path.textChanges(maxBytes: Long, dispatcher: CoroutineDispatcher = longWaits): Flow<Result<String, FileError>> =
       flow {
           while (true) {
               waker.next(dispatcher)                              // the wait, on the dispatcher
               emit(withContext(dispatcher) { readText(maxBytes) }) // the read leaves the caller here; emit does not
           }
       }
   ```
3. **Two kinds of blocking work, two defaults.**
   - Short I/O (a stat, a small read or write): `Dispatchers.IO`.
   - A wait that may last (a `poll`/`epoll`/`inotify`/`kqueue` slice, a child process's next event): an unbounded view,
     `Dispatchers.IO.limitedParallelism(Int.MAX_VALUE)`, so long waits never take `Dispatchers.IO`'s 64 threads from the
     app's own short I/O. Keep the reason as a one-line comment on the view.
   - Work that must stay ordered (a log sink) keeps its own `limitedParallelism(1)` view.
   - Not `Dispatchers.Default`: its thread count is the CPU count, so a few slow reads hold up CPU work.
   - `Dispatchers.IO` lives in kotlinx-coroutines' `concurrentMain` (JVM and Native). A module that also builds JS or
     Wasm needs an `expect val` with `Dispatchers.Default` as the web `actual`.
4. **One optional `dispatcher` parameter per API that switches**, last before a trailing lambda, used for all of that
   API's blocking work (short and long). Its default follows rule 3: the unbounded view for an API that waits,
   `Dispatchers.IO` for one that only does short I/O. A class whose methods switch takes it in its constructor. KDoc:
   `@param dispatcher where the blocking work runs; defaults to ...`. This is Android's "inject dispatchers" advice,
   and it is how a test keeps virtual time: `api(..., dispatcher = StandardTestDispatcher(testScheduler))`.

## The trap: `withContext` drops a finished result when the caller was cancelled

`withContext` checks for cancellation when it resumes the caller. If the caller was cancelled while the block ran, the
block's result is thrown away, even when the block opened a lock, a watch, a socket or a process. Wrapping in
`NonCancellable` alone does not help across dispatchers. Pick one of three shapes, by what the call made:

| Shape | Contract | kern example |
|---|---|---|
| run to the end | `withContext(NonCancellable) { withContext(dispatcher) { block() } }`: the caller waits for the block, even cancelled, and gets the result to release | `fs-coroutines` `runToEnd` (lock attempts, opening and closing a watch) |
| stay cancellable, close what was dropped | cancellable `withContext`; if a `CancellationException` comes back after the block made something, close that something, then rethrow | `socket` `madeOn` (connect and listen, whose connect loop must stay cancellable) |
| hand off and clean up later | `async` on a scope of the library's own; a cancelled caller does not wait; if the work finishes after that, stop what it made | `exec-coroutines` `startOn` (a child that starts after `run` was cancelled is stopped) |

After a "run to the end" call hands back a lock, check `ensureActive()` before running the caller's block, so a
cancelled caller releases the lock instead of running the block for nobody.

## Testing the rule

- Pass a counting or single-thread dispatcher as `dispatcher` and assert the blocking call ran on it (kern's
  `test-support` `CountingDispatcher(inner)` counts dispatches and says whether a block is running on it).
- Pin each cancellation shape above with a test that cancels the caller while the block runs and asserts the lock,
  socket or child was released, closed or stopped.
- A test that used to run in virtual time because the call never left the caller now passes its test dispatcher, or
  `Dispatchers.Unconfined`. `Dispatchers.Unconfined` runs the blocking work, waits included, on the caller's thread:
  fine in a test, wrong as advice for a main thread.
- See it fail first: revert the body, keep the new parameter, watch the dispatcher test fail.

## Out of scope

Non-suspending public calls (`close()`, a `forget()` that writes, a check that reads a file once) cannot switch. Keep
them short, document that they run on the caller, and let the caller decide.
