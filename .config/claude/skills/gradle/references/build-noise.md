# Finding where build noise comes from

Each kind of line in `./gradlew` output, how to find what printed it, and where the fix goes. From cleaning a
Kotlin Multiplatform build (JVM, Linux/Windows native, JS, Wasm, Android) to a quiet full run.

## Stack traces from tests

Gradle captures a test's `System.out` and `System.err` into the report, so a trace in the console means the code
under test wrote past that capture: straight to file descriptor 2 (a terminal library, native `write(2, ...)`), or
from a thread or process Gradle does not wrap.

- **Find it:** count the traces and divide by the test tasks that ran (two JVM test tasks gave 18 traces = 9 per
  run). Read the frames: the first frame in your test code names the test. Check one test task at a time with
  `--rerun`. Only the JVM may leak; native and JS output is usually captured.
- **Fix:** when the output is intended (a library reporting loudly), give the code a seam for where the report goes
  and have the test capture and assert it: which message, in what order, with the stack trace. Don't silence it, and
  don't mute stderr globally for tests.

## JVM warnings (`WARNING: A restricted method ...`, `--enable-native-access`)

The flag has to reach the JVM that prints the warning, and a build has several.

- **Find it:** a fresh `Picked up _JAVA_OPTIONS` (or similar startup line) right before the warning marks a new JVM.
  The line just above tells which task started it.
- **Where each JVM's arguments go:**
  - Gradle daemon: `org.gradle.jvmargs` in `gradle.properties`.
  - Kotlin daemon: `kotlin.daemon.jvmargs`.
  - Kotlin/Native tools (`cinterop`, the compiler when it runs out of process): `kotlin.native.jvmArgs`. KGP starts
    them with its own `javaexec`, so `org.gradle.jvmargs` does not reach them.
  - Test JVMs: `tasks.withType<Test>().configureEach { jvmArgs(...) }` in the convention plugin, which covers extra
    test tasks too (one on an older JDK, one with a different system property).
- **Dead end seen:** putting the cinterop flag in `org.gradle.jvmargs`. The warnings stayed; check after each change
  that the line is actually gone (`:module:taskName --rerun`).
- Check an older JDK used for tests accepts the flag: `java --enable-native-access=ALL-UNNAMED -version`.

## Compiler warnings (`w:` lines)

Fix every one, it is your code. Typical: a nullable platform type that one platform annotates (Android's
`Thread.getUncaughtExceptionHandler()` is nullable, the JVM's is not), an unused return value under a strict
return-value checker (use the project's existing idiom, such as `val _ = ...`).

## Deprecations (`Deprecated Gradle features were used ...`)

- **Find it:** `./gradlew help --warning-mode all --no-configuration-cache -Dorg.gradle.deprecation.trace=true`
  prints a stack trace for each, and the frames name the plugin or script. The text itself sometimes names the
  plugin version that fixes it.
- **Fix:** your own scripts and `build-logic`: fix now. A plugin's: bump to a stable release that fixes it, or list
  it as third party with the version that will fix it. Don't move to an RC just for a deprecation.

## Text from a third-party tool

Grep the tool's sources for the exact text: `grep -rl 'alsoWithHtml' build/js/node_modules` found KGP's bundled mocha
reporter; for a Gradle plugin, read its sources jar from the Gradle cache. If no config of yours sets it, it can't
be fixed here: list it with its source.

## Gradle's own performance hints

"Daemon ... running out of JVM heap space": raise `-Xmx` in `org.gradle.jvmargs`, mainly when the Kotlin/Native
compiler runs in the daemon with parallel workers.

## Lines to leave

User environment (`Picked up _JAVA_OPTIONS`), features the build opts into on purpose (an incubating-feature
notice), and warnings a test causes deliberately (a test that points `java.io.tmpdir` at a missing folder). Name
each in the report so it reads as a decision.
