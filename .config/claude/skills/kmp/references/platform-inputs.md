# Platform-only inputs: platform code builds it, common code receives it

Some platform implementations need something only that platform has: an Android `Context`, a Ktor engine picked per
platform, an Activity. The rule: **the platform's own code (its DI module, its `main`) constructs the object with what
that platform needs, and common code only receives it**, as a constructor parameter typed by a common interface or
`expect class`. Only Android has the `Context` route; every other platform constructs it with what it has, often
nothing.

## The shape

```kotlin
// commonMain: declare the type, never construct it
public expect class SystemPermissions : Permissions        // no constructor in common

class CameraViewModel(private val permissions: Permissions) // common code takes it

// androidMain: the Context route
public actual class SystemPermissions(context: Context) : Permissions { ... }

// jvmNativeMain (every other target)
public actual class SystemPermissions() : Permissions { ... }

// the app's androidMain Koin module
single { SystemPermissions(androidContext()) } bind Permissions::class
// the app's jvmMain Koin module
single<Permissions> { SystemPermissions() }
```

An `expect class` may leave its constructor out of common, so each `actual` declares the constructor its platform
needs. `expect`/`actual` classes need the `-Xexpect-actual-classes` compiler flag.

## Where it is used

- kortex `HttpClientFactory.create(engine)` (`kortex/http/src/commonMain/.../HttpClientFactory.kt`) takes a
  `HttpClientEngine`; echo's Android Koin module builds the engine (`single<HttpClientEngine> { OkHttp.create() }`
  in `echo/core/src/androidMain/.../KoinModule.android.kt`) and hands it in.
- kern `dirs`: `public expect class BaseDirsFactory` with no common constructor; `BaseDirsFactory(context)` on
  Android, `BaseDirsFactory()` elsewhere (`dirs/src/commonMain/.../BaseDirsFactory.kt`).
- kern `permissions`: `SystemPermissions(context)` on Android, `SystemPermissions()` elsewhere (decided 2026-11-27).

## What not to do instead

- **A common no-argument accessor** (`Permissions.system()`, `X.current()`) that on Android needs an
  `init(context)` call first. The init is a hidden step; a forgotten one fails quietly at run time instead of at
  compile time. A no-argument convenience is fine only in a source set whose platforms need no input (a
  `jvmNativeMain` `BaseDirs.current()`), never in common.
- **Auto-initialisation** through a library `ContentProvider` or `androidx.startup`: magic the app cannot see, and a
  manifest entry in every consuming app.
- **Capturing the `Context` from the first Activity** (an `attach(activity)` that also sets the context): nothing works
  before the UI exists, so a WorkManager worker, a service or an early DI singleton gets a wrong answer. Keep an
  Activity hookup for what truly needs an Activity (showing a dialog), and take the `Context` at construction.

## One instance per app when it holds state

When the object holds process-wide state (a dialog queue, a connection pool), the app creates exactly one, as a DI
`single`, and the platform UI code (`Activity.onCreate`) gets that same instance from DI rather than building its own.
Say so in the KDoc: "create one per app".
