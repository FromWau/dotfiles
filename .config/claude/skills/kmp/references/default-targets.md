# Default targets and opt-in targets

Which Kotlin Multiplatform targets a project builds and publishes, and how the others stay wired but off. Worked
example: kern (`build-logic/src/main/kotlin/kern-module.gradle.kts` and `KernTargets.kt`).

## The rule: build only what you can test and someone uses

Enable a target by default only if its tests run on the machines the project actually has (a developer's Linux box,
its CI), and someone uses it. A target that only compiles is a release nobody has run: its platform code drifts, every new `expect`
needs an `actual` written blind, and a consumer is the first to find its bugs. Publishing nothing for a platform is
better than publishing something untested for it.

On an x86-64 Linux machine that means:

| Target | Runs its tests here | Default |
|---|---|---|
| `jvm()` | yes | on |
| Android library (`androidLibrary` / AGP KMP plugin) | yes, as JVM unit tests | on |
| `linuxX64()` | yes | on |
| `linuxArm64()` | under qemu-user (see below), but not reliably: qemu imitates threads, signals and memory ordering, exactly where ARM64 differs from x86 | off until real ARM64 hardware or CI |
| `js { nodejs() }`, `wasmJs { nodejs() }`, `wasmWasi { nodejs() }` | yes, on Node.js; browser test tasks off | off until a project is for the web |
| `mingwX64()` | only under wine, which cannot show links, delete semantics, ACLs | off |
| `macosArm64()`, `iosArm64()`, `iosSimulatorArm64()`, tvOS, watchOS | no, needs a Mac | off |
| `androidNativeArm64/X64/Arm32/X86()` | no, needs an emulator image per ABI | off |

Web is off for a different reason: its tests do run here, but the owner writes no web applications, so nobody uses
it and every `expect` would need a web `actual` for no user. Turn it on in the project that is for the web. "Web"
here is not only the browser: Node.js runs JS command-line tools and WASI exists for command-line programs, so a CLI
library is for the web too and takes JS, wasmJs and wasmWasi on Node.js, without the browser.

The off targets keep their source sets and code. They are not deleted, just not built, tested or published, until a
project opts in, ideally together with a machine that runs their tests.

## Modules with no platform code: every target

The rule above is about platform code, the `actual`s nobody can run. A module with none, only `commonMain` (a result
type, string matching, a text helper), gets every target whose *compiler backend* runs its tests here:

- **Kotlin/Native** is one compiler and runtime for every native target, so pure code tested on linuxX64 behaves alike
  on linuxArm64, mingw, macOS, iOS, tvOS, watchOS and androidNative. The CPU only shows in concurrent code (memory
  ordering), which a pure module rarely has.
- **JS and Wasm** do differ (`1.0.toString()` is `"1"` on JS, `Long` is emulated, another regex engine), so they need
  their own run, which Node.js gives.
- **JVM** covers the JVM and Android.

So such a module costs nothing per target and lets an iOS app or a web tool use it. Its test dependencies must be
pure too (a `-test` module over a platform module cannot be wider than that module). kern does it with one helper:

```kotlin
/** Every target, for a module with no platform code of its own. */
@OptIn(ExperimentalWasmDsl::class)
fun KotlinMultiplatformExtension.everyTarget() {
    linuxArm64(); mingwX64(); macosArm64(); iosArm64(); iosSimulatorArm64()
    tvosArm64(); tvosSimulatorArm64(); watchosArm64(); watchosSimulatorArm64(); watchosDeviceArm64()
    androidNativeArm64(); androidNativeX64(); androidNativeArm32(); androidNativeX86()
    js { browser { testTask { enabled = false } }; nodejs() }
    wasmJs { browser { testTask { enabled = false } }; nodejs() }
    wasmWasi { nodejs() }
}
```

Build every target, but run tests only on the backends listed above: a pure module's linuxArm64 is built and
published, never tested under qemu (linuxX64's tests are its Kotlin/Native tests), so kern registers its qemu test task
only where `kern.linuxArm64Target` is opted in.

Declaring a target twice is harmless, so this sits fine beside the convention's opt-in switches. A small split that is
the same on every target of a backend (kern's result has 30 lines of JVM versus non-JVM) still counts as pure.

## The table is a ceiling, not a checklist: start from what the library is for

Testability decides which targets *may* be on; the library's purpose decides which ones it *has*. Ask first where
its users' programs run, and drop every target where it cannot do its job, however testable. Sort each target into
one of three groups:

- **Supported, on:** the library runs there and its tests run here.
- **Available, off:** the library would work there, but its tests cannot run here (mingw, Apple, linuxArm64) or
  nobody here uses it (web). The code and wiring stay, behind the switch.
- **Not supported:** the platform has nothing the library needs. No target, no source set and no switch: a switch
  would invite an opt-in into a platform the library makes no sense on.

Worked example, a command-line framework (klap): a CLI needs argv, stdout and a shell, and an Android app has none of
them. So Android and the androidNative targets are not supported, however testable (a CLI binary run through `adb
shell` is not a use the library serves). Web is supported on Node.js (WASI exists to run command-line programs, and
Node.js is where JS CLIs run; Clikt ships the same three), so JS, wasmJs and wasmWasi are on with `nodejs()` and no
browser, once every dependency publishes them; linuxArm64 waits for real ARM64 hardware. The result: jvm, linuxX64
and web on Node.js on; linuxArm64, mingw and Apple available but off; Android and the browser none. A module whose
dependency has no web code yet (klap-io on kern `fs`) stays off web until it does.

A target the library would answer wrongly on is not supported either, even inside an opted-in group. Worked example,
kern `permissions`: on the desktops an app may use what its user may, so one shared actual answers `Granted.Fully`
for JVM, Linux, Windows and macOS; iOS asks the user, so that actual would lie there. The module leaves iOS out of the
Apple group with its own `gradle.properties` switch (`kern.iosTargets=false`, read by the convention where it adds the
Apple targets), keeping macOS. A per-module switch in the module's `gradle.properties` is the configuration-cache safe
shape: the convention creates targets while `plugins {}` applies, before the module's build script could set a flag. A
module with no Windows or no Apple code opts out the same way, with `kern.mingwSupported=false` or
`kern.appleSupported=false`: names of its own, because a module setting the group's switch itself
(`kern.mingwTarget=false`) is overridden by a `-P` that switches the group on for the whole build.

A target is also only as available as the library's dependencies: a module cannot build linuxArm64 or web until
every dependency publishes it. Pure dependencies (see above) publish every target, so only platform modules can be
the gap. Check their published variants (`<artifact>-linuxarm64`, `-wasm-wasi`) before
promising a target, and file the dependency's gap rather than dropping the target from the plan.

## Wiring: one switch per group, read in one place

Read the switches once in the convention plugin, default `false`, and make them visible to the per-module target
helpers. `KotlinMultiplatformExtension` has no public `project`, so store them on the extension itself:

```kotlin
// build-logic/src/main/kotlin/<prefix>-module.gradle.kts
fun optedIn(property: String): Boolean = findProperty(property)?.toString()?.toBooleanStrict() ?: false

val optIn = OptInTargets(
    apple = optedIn("<prefix>.appleTargets"),
    mingw = optedIn("<prefix>.mingwTarget"),
    androidNative = optedIn("<prefix>.androidNativeTargets"),
    linuxArm64 = optedIn("<prefix>.linuxArm64Target"),
    web = optedIn("<prefix>.webTargets"),
)

kotlin {
    (this as ExtensionAware).extensions.add(OptInTargets::class.java, "optInTargets", optIn)
    jvm()
    linuxX64()
    if (optIn.mingw) mingwX64()
    if (optIn.apple) {
        macosArm64()
        iosArm64()
        iosSimulatorArm64()
    }
}
```

```kotlin
// build-logic/src/main/kotlin/Targets.kt
class OptInTargets(
    val apple: Boolean,
    val mingw: Boolean,
    val androidNative: Boolean,
    val linuxArm64: Boolean,
    val web: Boolean,
)

val KotlinMultiplatformExtension.optInTargets: OptInTargets
    get() = (this as ExtensionAware).extensions.getByType(OptInTargets::class.java)

/** Extra targets for a module that runs everywhere; the off groups only where opted in. */
@OptIn(ExperimentalWasmDsl::class)
fun KotlinMultiplatformExtension.allTargets() {
    if (optInTargets.linuxArm64) linuxArm64()
    if (optInTargets.web) {
        js { browser { testTask { enabled = false } }; nodejs() }
        wasmJs { browser { testTask { enabled = false } }; nodejs() }
        wasmWasi { nodejs() }
    }
    if (optInTargets.androidNative) {
        androidNativeArm64(); androidNativeX64(); androidNativeArm32(); androidNativeX86()
    }
    if (optInTargets.apple) {
        tvosArm64(); tvosSimulatorArm64(); watchosArm64(); watchosSimulatorArm64(); watchosDeviceArm64()
    }
}
```

Opting in is then one line, for the whole build in the root `gradle.properties` or for one module in its own:

```properties
<prefix>.appleTargets=true
```

A module whose code cannot build for a group even when opted in (C code that needs a Mac, say) sets the switch
`false` in its own `gradle.properties`; that keeps meaning something once the default is off.

## Wiring source sets of targets that may be off

A module's build script that links an intermediate set to a platform set must not name the platform set directly:

```kotlin
appleMain.get().dependsOn(posixMain)   // creates appleMain even with no Apple target
```

The accessor creates the source set, and with no target behind it Gradle warns "Unused Kotlin Source Sets ...
appleMain was configured but not added to any Kotlin compilation". Configure it only once a target creates it:

```kotlin
// Targets.kt
fun NamedDomainObjectContainer<KotlinSourceSet>.whenPresent(
    name: String,
    configure: KotlinSourceSet.() -> Unit,
) = matching { it.name == name }.configureEach(configure)

// a module's sourceSets { } block
whenPresent("appleMain") { dependsOn(posixMain) }
whenPresent("androidNativeMain") { dependsOn(posixMain) }
listOf("webMain", "wasmWasiMain").forEach { whenPresent(it) { dependsOn(nonJvmMain) } }
listOf("mingwMain", "macosMain").forEach { whenPresent(it) { dependsOn(desktopMain) } }
```

Check both states configure cleanly: `./gradlew help --no-configuration-cache` with the defaults and with every
switch on (`-P<prefix>.appleTargets=true -P<prefix>.mingwTarget=true ...`), grepping for "Unused Kotlin Source
Sets". Compiling the off targets on Linux (`compileKotlinMacosArm64`, `compileKotlinMingwX64`) still works for a klib
when opted in, which catches a broken `actual` early even without running it.

## Running linuxArm64 tests on an x86-64 host

Wire this even while linuxArm64 is off, so opting in runs its tests rather than only compiling it. Do not treat a green
qemu run as proof: in kern, 13 of 16 suites passed under qemu, but three exec tests (fork under a signal burst, and two
that drain a child's large output in the background) failed every time, and qemu cannot say whether real ARM64 hardware
would. Turn the target on by default only with a real ARM64 runner.

Kotlin/Native creates no `linuxArm64Test` task on an x86-64 host; it only links the test binary
(`linkDebugTestLinuxArm64`). Install `qemu-user` and its binfmt rules (Arch: `pacman -S qemu-user qemu-user-binfmt`),
which make the kernel run any ARM64 binary through `qemu-aarch64`. Then the test can be an ordinary
`KotlinNativeHostTest`, which a plain `qemu-aarch64 test.kexe` command cannot replace:

- the module's existing `tasks.withType<KotlinNativeTest>()` settings, such as test environment variables, apply to
  it unchanged, and it writes the usual JUnit XML and HTML reports;
- a test that starts a child built from the test sources (another ARM64 binary) works, since the kernel runs that
  child through qemu too.

The binaries link dynamically against the glibc Kotlin/Native ships, so `QEMU_LD_PREFIX` points qemu at that sysroot
(`$KONAN_DATA_DIR/dependencies`, default `~/.konan/dependencies`,
`aarch64-unknown-linux-gnu-gcc-*/aarch64-unknown-linux-gnu/sysroot`); children inherit it.

```kotlin
val konanHome = providers.environmentVariable("KONAN_DATA_DIR").orNull?.let(::File)
    ?: File(System.getProperty("user.home"), ".konan")
kotlin.targets.withType<KotlinNativeTarget>()
    .matching { it.konanTarget == KonanTarget.LINUX_ARM64 }
    .configureEach {
        val binary = binaries.getTest(NativeBuildType.DEBUG)
        val run = tasks.register<KotlinNativeHostTest>("linuxArm64Test") {
            group = LifecycleBasePlugin.VERIFICATION_GROUP
            targetName = "linuxArm64"
            executable(binary.linkTaskProvider.map { binary.outputFile })
            onlyIf("the module has tests") { binary.outputFile.exists() }
            val toolchain = File(konanHome, "dependencies")
                .listFiles { file -> file.name.startsWith("aarch64-unknown-linux-gnu-gcc") }
                ?.singleOrNull()
            if (toolchain != null) {
                environment("QEMU_LD_PREFIX", File(toolchain, "aarch64-unknown-linux-gnu/sysroot").path)
            }
            binaryResultsDirectory.set(layout.buildDirectory.dir("test-results/linuxArm64Test/binary"))
            reports.junitXml.outputLocation.set(layout.buildDirectory.dir("test-results/linuxArm64Test"))
            reports.html.outputLocation.set(layout.buildDirectory.dir("reports/tests/linuxArm64Test"))
        }
        tasks.named("allTests") { dependsOn(run) }
        tasks.named("check") { dependsOn(run) }
    }
```

A module without test sources links no binary (`NO-SOURCE`), so the task skips there, as `linuxX64Test` does. On a
machine without the binfmt rules the run fails with an exec format error, rather than skipping: a skipped test run
reads as a passing one.

## Pitfalls

- **A target's own DSL block creates it.** `js { outputModuleName = ... }` in a module adds the JS target even when
  the switch is off; wrap it: `if (optInTargets.web) { js { ... } }`.
- **Web counts as tested** only through the Node.js test tasks (`jsNodeTest`, `wasmJsNodeTest`, `wasmWasiNodeTest`).
  Browser test tasks need a browser installed; turn them off rather than leave them failing or skipped.
- **Docs drift with the targets.** Generate a module's target list from its compile tasks (`compileKotlin<Target>`,
  plus `compileAndroidMain`) when updating READMEs, instead of copying the convention plugin by eye.
- **Platform notes for off targets** can stay in module docs if one note at the top says the code is kept but not
  built or published; rewriting every passage loses the knowledge for whoever opts in later.
