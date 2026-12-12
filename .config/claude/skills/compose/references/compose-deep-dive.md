# Jetpack Compose Deep Dive

## State Retention

Choosing the right state API:
- `remember { }` — survives recomposition only. Use for transient UI state (animation values, scroll position)
- `retain { }` — survives recomposition + configuration changes. Does **not** require serialization. Use for non-serializable objects that must survive rotation (e.g. ExoPlayer instance, Bitmap). Does **not** survive process death
- `rememberSaveable { }` — survives recomposition + config changes + process death. **Requires** the value to be serializable/parcelable. Use for user input, form state, selected IDs
- **Default to ViewModel + `SavedStateHandle`** for real app state — better testability, architecture, and process death survival
- `retain` is acceptable for quick local UI state that doesn't need process death survival, or for library code that shouldn't couple to ViewModels

`RetainedEffect` vs `DisposableEffect`:
- `DisposableEffect` `onDispose` fires on **any** composition exit (including config changes)
- `RetainedEffect` `onRetire` fires only when leaving composition for reasons **other than** config changes — use for resources that should survive rotation but clean up on back navigation (e.g. ExoPlayer: init in body, `player.release()` in `onRetire`)

## UI State Modeling

Immutability, the rule for every `XState` (the value a ViewModel's `StateFlow` or a provider's `State<XState>` carries):
- `XState` is annotated `@Immutable`, directly or through a supertype (see below)
- every field is a primitive or `String`, an immutable collection (`ImmutableList`, `ImmutableMap`, `ImmutableSet` from `kotlinx.collections.immutable`), or a type that is itself `@Immutable` (a nested state class, a sealed sub-state)
- `val`s only: the annotation is a promise the compiler does not check

```kotlin
@Immutable
data class WorkspacesState(
    val list: ImmutableList<Workspace> = persistentListOf(),
    val focused: Int = 0,
)

@Immutable
data class Workspace(val id: Int, val name: String, val windows: Int)
```

What the marker buys now that **strong skipping** is on by default (Kotlin 2.0.20 and later; developer.android.com, "Strong skipping mode"):
- Every restartable composable is skippable, stable parameters or not. An **unstable** parameter is compared by instance (`===`), a **stable** one by `equals`. So a missing marker no longer means "never skips"; it means "skips only when the caller passes the same instance". A state class rebuilt with equal values on every emission then recomposes everything below it, which `@Immutable` prevents.
- Lambdas in a composable are remembered automatically, keyed on their captures, so a recreated lambda no longer forces a recomposition by itself.
- A class with `val`s of stable types in a module built with the Compose compiler is inferred stable already. A type from a module **without** the Compose compiler (a plain Kotlin library's `Result`, `java.time.Instant`) stays unstable unless listed in a stability configuration file (`composeCompiler { stabilityConfigurationFiles.add(…) }`; the singular `stabilityConfigurationFile` is deprecated in the Kotlin 2.4 Gradle plugin) or wrapped in a UI-side `@Immutable` class.
- The cost, and why the rule still holds: a stable state is compared with `equals`, so a *new* `ImmutableList` instance with equal content is compared element by element, where an unstable plain `List` would compare by reference (developer.android.com, "Fix stability issues", advises caution here). Both a data class's and a list's `equals` start with `this === other`, so keeping the **same instance across emissions when nothing changed** makes the comparison free: build a list once in the provider or ViewModel and reuse it, never rebuild it per emission or per frame, and above all not a large list behind a lazy layout (map it with `remember(source) { ... }`). (Decided by the user 2026-12-13: the rule stays, with this note.)

`@Immutable`/`@Stable` is inherited through supertypes, so annotate the sealed root once, not every leaf:
- The compiler's `stabilityOf` checks `hasStableMarkedDescendant()` (walks `superTypes`) *before* its "interface → Unknown" fallback. So a nested sealed sub-interface and every leaf under an annotated root count as stable — including a composable parameter typed as the sub-interface (`state: ScreenState.Loaded`) or a single leaf.
- Annotating a nested sub-interface or leaf too is redundant but harmless; do it only if it reads better at a parameter's declaration site.
- The marker is an unchecked promise: it skips field analysis, so a leaf holding a mutable type (a `List` that is really a `MutableList`, a `var`) is still reported stable and recomposition silently breaks. Keep every leaf to `val`s of immutable types.

Sealed Interface for Sub-States / Pages:
```kotlin
@Immutable
sealed interface Page {
    data class Summary(val items: ImmutableList<Item>) : Page
    data class Details(val item: Item) : Page
    data object Done : Page
}
```

Root UI State Pattern:
- The root state `data class` must be constructable with **no parameters** (all fields have defaults)
- Store each page/sub-state as a separate field so data is **retained** when navigating between pages — the ViewModel controls clearing
- Include a `Page` enum that mirrors the sealed interface variants for tracking the current page:
```kotlin
@Immutable
data class HomeState(
    val pageSummary: Page.Summary = Page.Summary(),
    val pageDetails: Page.Details = Page.Details(),
    val currentPage: Page = Page.Summary,
) {
    enum class Page { Summary, Details, Done }
}
```
- This keeps page data alive across navigation; the ViewModel decides when to reset individual page state

## Form Focus & Keyboard Management

IME action flow for multi-field forms:
- All intermediate fields: `KeyboardOptions(imeAction = ImeAction.Next)` + `KeyboardActions(onNext = { focusManager.moveFocus(FocusDirection.Down) })`
- Last field: `KeyboardOptions(imeAction = ImeAction.Done)` + `KeyboardActions(onDone = { focusManager.clearFocus(); submitForm() })`
- All text fields in a form must be `singleLine = true` (multi-line shows Enter key, not the IME action button)

Focus management APIs:
```kotlin
val focusRequester = remember { FocusRequester() }
val focusManager = LocalFocusManager.current

// Assign to TextField:
TextField(modifier = Modifier.focusRequester(focusRequester), ...)

// Programmatically focus (e.g. on button click):
focusRequester.requestFocus()

// Move to next field (in onNext keyboard action):
focusManager.moveFocus(FocusDirection.Down)

// Dismiss keyboard (in onDone keyboard action):
focusManager.clearFocus()
```

## UX Best Practices

1. **Touch targets**: Always put clickable icons inside `IconButton` — never make a raw `Icon` clickable. Default `IconButton` touch target is 48dp. For custom small clickables, manually set minimum touch target size
2. **Validate text fields on focus loss**, not on submit — users should see errors before hitting the button
3. **IME actions**: Use `ImeAction.Next` to move between fields, `ImeAction.Done` on the last field — never leave the default `Enter` for email/password fields
4. **Single primary action per screen** — secondary actions should use `OutlinedButton` or `TextButton` to reduce visual prominence
5. **Primary action placement** — bottom-right of the screen (closest to right thumb). Destructive confirm buttons should use error color
6. **Destructive dialog wording** — use specific action verbs ("Discard", "Delete") not generic labels ("Confirm", "OK")
7. **Character counters** for text fields with length limits — show real-time count, disable submit when exceeded
8. **Color contrast** — minimum 4.5:1 ratio (WCAG AA) for normal text. Use a contrast checker tool during design
9. **Defer permission requests** — only request permissions at the moment they are needed (e.g. microphone when recording starts, not on app launch)
10. **Process death restoration** — use `SavedStateHandle` in ViewModels for screens where users invest significant input time before saving

Rule 1's 48 dp is for touch. On a desktop or pointer UI (a bar, a launcher, a desktop window) a pointer hits small
targets fine; what it needs instead is to show what it would hit and what has focus:
- **hover:** every clickable shows a hover state (`Modifier.hoverable` + `collectIsHoveredAsState()`, or a colours class with `containerColor(hovered, …)`), and a pointer icon where the platform has one (`Modifier.pointerHoverIcon(PointerIcon.Hand)`);
- **focus:** everything reachable by keyboard shows a visible focus indication (`collectIsFocusedAsState()`), since keyboard users have no other cue;
- secondary click and scroll are real inputs there (a context menu, scrolling a volume); offer them where a touch UI would use long press or a slider.
A UI that runs on both keeps the 48 dp minimum for touch.

## Pagination

**Manual pagination over Jetpack Paging library** for single data sources (API or DB, not both):
- Full ownership of the list — easy to mutate individual items (e.g. toggle like)
- Use Jetpack Paging only when paginating from both local DB and remote simultaneously

Generic `Paginator<Key, Item>` class — reusable across all view models:
- `Key` = page identifier type (e.g. `Int` for page number, `Instant` for cursor-based)
- `Item` = API response type
- Constructor lambdas: `initialKey`, `onLoadUpdated`, `onRequest(nextKey) → Result<Item>`, `getNextKey(currentKey, result) → Key`, `onError`, `onSuccess(result, newKey)`, `endReached(currentKey, result) → Boolean`
- `loadNextItems()` guards against concurrent requests and already-reached end
- `reset()` resets key and `endReached` flag to restart pagination

Scroll-to-end detection in the composable:
```kotlin
LaunchedEffect(products) {
    snapshotFlow { lazyListState.layoutInfo.visibleItemsInfo.lastOrNull()?.index }
        .distinctUntilChanged()
        .collect { lastIndex ->
            if (lastIndex == state.products.lastIndex) onAction(ProductsAction.LoadMore)   // the ViewModel calls loadNextItems()
        }
}
```

Loading indicator — add as last `item {}` in `LazyColumn` when `isLoadingMore` is true

## Performance

### 1. Understand Compose's Three Phases — Defer State Reads

Compose processes each frame in three phases: **Composition → Layout → Drawing**. Changes that only affect drawing (rotation, scale, alpha, translation) should not trigger recomposition. Use `Modifier.graphicsLayer` to defer state reads to the drawing phase:
```kotlin
// BAD — reads state during composition, recomposes every frame
Icon(modifier = Modifier.rotate(rotation.value))

// GOOD — reads state only in the drawing phase, zero recompositions
Icon(modifier = Modifier.graphicsLayer { rotationZ = rotation.value })
```

### 2. No Side Effects Directly in Composition

Never execute non-composable lambdas/functions directly in a composable body — they re-execute on every recomposition. Use effect handlers:
```kotlin
// BAD — fires on every recomposition where count >= 10
if (count >= 10) { onThresholdReached(count) }

// GOOD — only fires when count actually changes
LaunchedEffect(count) {
    if (count >= 10) { onThresholdReached(count) }
}
```

### 3. Use `key()` for Reorderable Non-Lazy Layouts

Not just for `LazyColumn` — use `key()` in any layout where items reorder (dashboards, dynamic forms) so Compose moves composables without recomposing:
```kotlin
// BAD — recomposes both items on every swap
fields.forEach { field -> FormFieldItem(field) }

// GOOD — Compose moves by identity, skips recomposition
fields.forEach { field ->
    key(field.id) { FormFieldItem(field) }
}
```

### 4. Don't Pass Entire MVI State to Child Composables

Passing a whole state data class means the child recomposes when any field changes. Pass only the specific fields each child needs:
```kotlin
// BAD — UserHeader recomposes when notificationCount changes
UserHeader(state = screenState)

// GOOD — only recomposes when its own data changes
UserHeader(username = screenState.username, followerCount = screenState.followerCount)
```
Exception: acceptable if the child uses 80-90%+ of the state fields.

### Recomposition notes

- Only **structural changes** (UI tree changes) require recomposition — layout/draw changes don't have to
- Lambdas are compared by **reference**, not value. Strong skipping remembers every lambda in a composable keyed on its captures, so a lambda is only new when a capture changed (an unstable capture by instance, a stable one by `equals`)
- Use `rememberUpdatedState(value)` to freeze a lambda reference while keeping its return value current (prevents recomposition caused by frequently-changing captured values)
- Remember stable values (e.g. IDs) without keys — `val id = remember { person.id }` — so lambdas that capture them aren't recreated on every recomposition
- For lists where individual items change independently, use `mutableStateListOf<T>()` in the ViewModel instead of a `List<T>` in the state class — Compose can then track each item separately and skip unaffected items
- **Don't premature-optimize recompositions** — only investigate if you have measurable UI jank. Use Layout Inspector's skip counts (gray numbers) to diagnose

### Draw lambdas are pure

A draw block (`Canvas`, `drawBehind`, `drawWithCache`'s `onDrawBehind`) reads state and draws; it never advances
or mutates a remembered object (`flakes.advance(dt)` inside `Canvas { }`). Draw runs whenever its layer is
invalidated, not once per frame tick: a resize, another state read in the block, or a parent that redraws without
a layer of its own runs it again, and a preview or screenshot test runs it with no frame clock at all. A
simulation stepped there then double-steps or stalls. Step it in a frame loop and let draw read the result:

```kotlin
var scene by remember { mutableStateOf(Scene.initial()) }
LaunchedEffect(Unit) {
    var last = withFrameNanos { it }
    while (true) withFrameNanos { now -> scene = scene.advance((now - last) / 1e9f); last = now }
}
Canvas(modifier) { drawScene(scene) }                  // reads, never writes
```

A pure function of time (`drift.at(timeSeconds)`) drawn from a frame-time state works too; keep any smoothing
state (a wind change that should turn, not jump) in the stepped model, not in the draw block.

### 5. Main Safety — `withContext(Dispatchers.IO)` for Blocking Calls

`viewModelScope` uses `Dispatchers.Main`. Blocking operations freeze the UI even inside a coroutine. Switch dispatchers inside the suspend function, not at the call site:
```kotlin
// BAD — blocks the main thread
suspend fun loadUserData(): UserData {
    val content = readLargeFile() // blocking
    return processData(content)   // blocking
}

// GOOD — main-safe
suspend fun loadUserData(): UserData = withContext(Dispatchers.IO) {
    val content = readLargeFile()
    processData(content)
}
```

## Stateful vs Stateless Composables

**Default: always stateless.** The View layer (a ViewModel, or a View with a provider; see SKILL.md) owns all app state, even form input. Stateless means no service and no app state, not no local state: plain UI state nobody outside reads (below) stays in the composable. This makes all UI mockable, testable, and previewable.

- **Stateless**: receives state as parameters, exposes lambdas for changes. State lives in the View layer. Full control over when/how state updates. Business logic testable with unit tests
- **Stateful**: composable manages its own `remember { mutableStateOf(...) }` internally. Self-contained but state can't be controlled or reset from outside — only testable with expensive UI tests

Only use stateful composables for purely internal UI behavior that will never need external control:
- Dropdown open/close
- Animation state
- Drag state tightly bound to the UI

Never use stateful for:
- Text field content the owner must validate, reset or pre-fill (but see the secret exception below)
- Any state a ViewModel or provider might need to read or mutate

If you do use local `remember`: use `rememberSaveable` for anything that should survive config changes (rotation, theme switch)

### Text fields: `TextFieldState`

The state-based fields (`TextField(state = …)`, `BasicTextField(state = …)`) keep text and selection in a
`TextFieldState`, a snapshot-backed holder with no UI dependency; the value-based `BasicTextField(value, onValueChange)`
is deprecated from Compose 1.13. The docs say it "is designed to be hoisted wherever it fits in your architecture"
and encourage holding it in the ViewModel. So the owner holds the `TextFieldState` object itself, not a `String`
copied into `XState` and back: a round trip of the text through asynchronous state can drop or reorder typed
characters. The owner reads or watches it with `snapshotFlow { state.text }` and edits it with `edit { }`,
`setTextAndPlaceCursorAtEnd(…)` or `clearText()`.

**Exception, a secret:** a password, PIN or passphrase stays local in the composable and never enters any state
class, ViewModel or log. Use `SecureTextField` / `BasicSecureTextField` (input hidden, cut and copy disabled) over a
`remember { TextFieldState() }`, not `rememberTextFieldState()`: the latter is `rememberSaveable`, which writes the
text into saved instance state. Hand the secret over only on submit (as a `CharArray` the receiver wipes, where the
API allows), then `clearText()`. Say so in a one-line comment at the field, since it is a deliberate break from
"the owner holds the field".

### The View / UI line, case by case

The names below (`rememberFocusGrab`, `rememberClock`, `Hyprland`) are illustrative shapes, not a library's API.

**The View opens the surface and sets the theme; the UI paints.** Opening a surface and providing the theme
decide where and in what look, not what is drawn, so a test of the UI never needs them. A scrim, a background,
a `pointerInput` that dismisses on an outside click, a chip: all painting, all in the UI, all visible to a test.

```kotlin
@Composable
fun LauncherView(runner: Runner, host: SurfaceHost) {
    val state by rememberLauncher(runner)
    host.Surface(layer = Layer.Overlay) {                     // View: opens the surface
        AppTheme {                                            // View: sets the theme
            Launcher(state, onAction = runner::handle)        // UI: scrim, background, pointer input, chips
        }
    }
}
```

**Capabilities read in the UI; acquisitions held by the View.** Compose ships some platform capabilities as
CompositionLocals so UI can use them directly: `LocalClipboard` (suspend `setClipEntry`; `LocalClipboardManager`
is deprecated in its favour) and `LocalUriHandler`. They have no lifetime, so the UI may read them. An
acquisition that is held and must be released (a focus grab, an idle or shortcut inhibitor) belongs to the
View: its lifetime then follows the View's, a UI that recomposes or leaves never leaks or doubles it, and the UI
sees only its effect, as a plain value or an action.

```kotlin
@Composable
fun LinkRow(url: String) {                                     // UI
    val uriHandler = LocalUriHandler.current
    TextButton(onClick = { uriHandler.openUri(url) }) { Text(url) }
}

@Composable
fun MenuView(menu: MenuService, grabs: FocusGrabs) {           // View
    val state by rememberMenu(menu)
    val grab by rememberFocusGrab(grabs)                       // acquired here, released when the View leaves
    Menu(state, hasKeyboard = grab.active, onAction = menu::handle)   // the UI gets a Boolean, not the grab
}
```

**Image loaders count as UI.** A loader by name, path or URL (Coil's `AsyncImage`, an `Icon(name)` that loads
through a cache) is a rendering detail with its own cache and placeholder. The state carries the name, path or
URL; the UI hands it to the loader. A test swaps the loader (or sees the placeholder), not the state.

```kotlin
AsyncImage(model = state.coverUrl, contentDescription = state.title)
```

**The theme is read once at the root.** One theme source and one file watch at the root of the app, handed to
`MaterialTheme`, inherited by every child and every surface opened below (see "Separate compositions"). A
helper per call site would start a read or watch each time, and two children could show two themes during a
change.

```kotlin
@Composable
fun App(themes: ThemeService) {
    val theme by rememberTheme(themes)                         // the one source
    AppTheme(theme) { BarView(...) }                           // everything below inherits
}
// Not: Text(color = rememberThemeColor("accent")) in each chip.
```

**A ticking clock is a source.** Wall-clock time changes on its own, like a service, so it comes in through
state from a provider in the View. The UI then renders any time a test or preview passes, and one clock serves
every child. A frame clock for animation (`withFrameNanos`, "Draw lambdas are pure") is not this: it times
motion, not what is shown.

```kotlin
@Composable
fun ClockView() {
    val now by rememberClock(tick = 1.seconds)                 // the source
    ClockFace(now)                                             // tests pass a fixed Instant
}
// Not inside ClockFace: produceState(Clock.System.now()) { while (true) { delay(1.seconds); value = Clock.System.now() } }
```

**A `Flow` of one-shot events is a fine UI parameter for animation.** A click ripple or a pulse per arriving
notification is an event, not state: it has no current value, and forcing it into state needs a counter or a
"consumed" flag. The UI collects it to animate. Keep the same `Flow` instance across recompositions (the View
remembers it): a new instance restarts the `LaunchedEffect`. Events the app must act on (navigation, a snackbar)
are not this; they stay with the View or ViewModel (`mvi`'s events).

```kotlin
@Composable
fun Workspaces(state: WorkspacesState, clicks: Flow<Click>, onAction: (WorkspacesAction) -> Unit, modifier: Modifier = Modifier) {
    val ripples = remember { mutableStateListOf<Ripple>() }
    LaunchedEffect(clicks) { clicks.collect { ripples += Ripple(it.position) } }
    ...
}
```

**Library providers return snapshots plus an action API.** A live handle with methods (`workspace.activate()`)
in the UI's hands lets the UI call the service past `onAction`, cannot be `@Immutable` (the object behind it
changes), and needs the real service in a test. A snapshot is a value: comparable, skippable, built by hand in
a preview. The View calls the action API.

```kotlin
@Immutable
data class Workspace(val id: Int, val name: String, val windows: Int)        // a snapshot, no methods

interface Hyprland {
    val workspaces: StateFlow<ImmutableList<Workspace>>
    fun focusWorkspace(id: Int)                                               // the action API, called by the View
}
```

**Plain local UI state stays in the UI.** A menu toggle or an expanded section is nobody else's business;
hoisting it to the View adds an action and a state field for nothing. Hoist it once something outside must
read or reset it (the app closes the menu); use `rememberSaveable` if it should survive a configuration change.

```kotlin
var expanded by remember { mutableStateOf(false) }
```

## Previews — the standard file shape

A stateless screen is previewed by handing it states. Every screen's previews file
(`<Screen>Previews.kt`, next to the screen) has the same shape, so any preview file
reads the same and adding a variant is a one-liner. Reference: `PinAuthPreviews.kt`
in npay (`ui/other/.../pin_auth/`).

```kotlin
// 1. One state builder at the top: every field a parameter with a sensible default,
//    so each variant only names what differs.
private fun state(
	prompt: String = "Enter PIN",
	pin: FieldInput = FieldInput(value = "1234"),
	inputVisible: Boolean = false,
) = PinAuthState(
	prompt = StringValue.HardCoded(prompt),
	pin = pin,
	inputVisible = inputVisible,
)

// 2. One wrapper: theme container + the screen with a no-op onAction.
@Composable
private fun Preview(state: PinAuthState = state()) {
	PreviewContainer {
		PinAuthScreen(
			state = state,
			onAction = {},
		)
	}
}

// 3. One private named function per variant, each a one-liner over the two above.
@TabActive5ProPreview
@HandheldPreviews
@Composable
private fun PinAuthPreviews() = Preview()

@TabActive5ProPreview
@HandheldPreviews
@Composable
private fun PinAuthPreviews_PinInputShown() = Preview(state(inputVisible = true))
```

- **Everything is `private`**: the builder, the wrapper and every preview function. Previews are not API; private keeps them out of autocomplete and lets each file reuse the names `state`/`Preview`.
- **Builder params mirror the state**, named like the state field (`inputVisible`, not an inverted `hideInput`): an inverted name silently swaps what a preview shows versus what its name says. Builder params may take simpler types than the state (`String` instead of `StringValue`) and convert inside.
- **Name variants `<Screen>Previews_<Variant>`** after what is visible (`_PinInputShown`, `_PinInputShown_WithErrors`), and check the name against the arguments: the builder defaults decide what an unnamed aspect looks like.
- **Cover the edge cases explicitly**: empty/`null` fields, error states, long text for wrapping. A builder default that fills a field (`pin = "1234"`) means the empty case needs its own variant.
- **Sealed state**: one builder per leaf (`debit(...)`, `refund(...)`), same wrapper. Nothing makes the compiler check that every leaf has a preview, so add one when adding a leaf.
- Multipreview annotations (`@HandheldPreviews`, `@TabActive5ProPreview`) go on every variant so each renders on every device class.
- Don't wrap sample states in `remember { … }`: a static preview composes once, and an interactive recomposition just rebuilds an equal `data class` value.
- `@PreviewParameter` providers are not the standard: their values show up as `<param> 0`, `<param> 1` instead of a readable name, and the provider class can't be private. Use named functions.

### When previews do not apply

The file shape above is for projects that preview. Whether a project does is its own decision, made once and
written down (a line in the project's CLAUDE.md or contributing notes), so a review does not flag every screen:
- **Library components** may ship previews in the library's own sources (private, so not API) or a sample module;
  a library has no screen to preview them in otherwise.
- **UI that needs a live host** (a compositor, a layer-shell surface, a real window manager, native input) cannot
  render in the IDE preview. Its stateless parts can still be previewed with a fake state; the host-bound root
  cannot. Example: kortex decided on no previews for its desktop UI at all, and checks it in live runs
  instead.

## Adaptive Sizing — the Size-object Pattern

For screens that adapt to device classes (phone/tablet/desktop, or project-specific
types like `LocalDeviceType`), collect all adaptive dimensions and text styles into
one `XSize` type per screen — never scatter `LocalDeviceType.current` /
`WindowSizeClass` reads through child composables.

```kotlin
object CheckoutSize {
    @Immutable
    data class FooterSize(
        val height: Dp,
        val buttonTextStyle: TextStyle,
    )

    val footer: FooterSize
        @Composable @ReadOnlyComposable get() {
            return when (LocalDeviceType.current) {   // adaptive resolution lives ONLY here
                is DeviceType.MobilePortrait -> FooterSize(80.dp, MaterialTheme.typography.headlineMedium)
                else -> FooterSize(100.dp, MaterialTheme.typography.headlineLarge)
            }
        }
}

@Composable
fun CheckoutScreen(
    state: CheckoutState,
    onAction: (CheckoutAction) -> Unit,
    modifier: Modifier = Modifier,
    size: CheckoutSize = CheckoutSize,        // injected at the ROOT
) {
    Footer(size = size.footer)                // getters read off the param, once
}

@Composable
private fun Footer(
    size: CheckoutSize.FooterSize,            // children take plain data params
    modifier: Modifier = Modifier,
) { /* uses size.height, size.buttonTextStyle */ }
```

The rules and why they matter:

- **Screen-level Size type is an `object`** with `@Composable @ReadOnlyComposable`
  property getters returning nested `@Immutable` data classes. The getters are the
  single place where the device class is resolved.
- **Inject at the root**: the screen composable takes `size: XSize = XSize`. Tests
  and previews get one seam to control sizing for the whole screen instead of having
  to fake the device CompositionLocal for the entire tree.
- **Pipe sub-sizes down**: children receive the resolved data classes
  (`XSize.FooterSize`) as ordinary parameters. A child that reads `XSize.footer` or
  `LocalDeviceType.current` itself silently re-couples the tree to global state and
  breaks the injection seam.
- **Reusable components** (a keyboard, a card — anything used by multiple screens)
  may instead expose an `@Immutable data class` Size with a device-derived default
  (`size: KeyboardSize = KeyboardSize.fromDeviceType()`), so each caller or test can
  pass a fully custom instance.
- Layout weights, paddings, and text styles that vary by device all belong in the
  Size type — if a `when (deviceType)` appears inside a composable body, that value
  should move into the Size getter instead.
- Fixed-height blocks that contain dynamic content (error messages, growing lists)
  should use `heightIn(min = size.x)` rather than `height(size.x)` so content can
  never be silently clipped on the smallest device class.

## Theming & Color Inheritance — `Surface` vs a nested `MaterialTheme`

`Surface` publishes exactly two things to its children:

```kotlin
CompositionLocalProvider(
    LocalContentColor provides contentColor,
    LocalAbsoluteTonalElevation provides absoluteElevation,
) { ... }
```

It does **not** publish its own background color, and Material has no
`LocalSurfaceColor` / `LocalBackgroundColor`. That asymmetry is deliberate: content
color is *inherited* (text and icons drawn on top must know what they sit on), while
background is *declared* by each container. Three consequences bite in practice:

- **A child cannot ask "what color is behind me".** If you find yourself wanting
  `LocalSurfaceColor.current`, inventing that CompositionLocal or threading a `color`
  parameter down the tree, stop: you are working around the theme instead of setting it.
- **Children inherit content color only if they read it.** `Text` and `Icon` default to
  `LocalContentColor.current`, which is why inheritance *feels* automatic.
  `CircularProgressIndicator` does not (its default is
  `ProgressIndicatorDefaults.circularColor`, i.e. `colorScheme.primary`). A custom
  component meant to blend in should default its color parameter to
  `LocalContentColor.current`, not to a theme role.
- **`contentColorFor(color)` is an identity lookup against the scheme roles**
  (`primary -> onPrimary`, `surface -> onSurface`, …). A raw `Color(0xFFDADADA)` matches
  no role, returns `Color.Unspecified`, and falls back to `LocalContentColor.current`.
  That is why hardcoding a hex on one `Surface` forces you to hand-write `contentColor`
  there and then again at every nested surface: the pairing information never existed.

### Which tool for which scope

| Scope | Use |
|---|---|
| One container needs its own background | `Surface(color = <a scheme role>)`; `contentColor` then resolves on its own |
| A screen or subtree needs a different palette | Override the scheme: `MaterialTheme(colorScheme = MaterialTheme.colorScheme.copy(...))` |
| A named palette reused across screens | A real theme composable beside the app's other themes, wired into its theme selector |

A nested `MaterialTheme` is cheap and safe for the middle case, because its `shapes` and
`typography` parameters default to `MaterialTheme.shapes` / `MaterialTheme.typography`,
i.e. the enclosing theme's values. Only the colors change; custom typography survives.

```kotlin
MaterialTheme(
    colorScheme = MaterialTheme.colorScheme.copy(
        surface = Color(0xFFDADADA),
        onSurface = Color.Black,
    ),
) {
    Surface(Modifier.fillMaxSize()) { /* every descendant now resolves these roles */ }
}
```

Once the roles are right, screens carry no color code at all: `Surface()`, `Card()`,
`Text`, `Icon` and `Scaffold`'s `containerColor` all read them from the scheme.

### Building a full alternate palette

Set **every** role explicitly. Anything left to `lightColorScheme()` /
`darkColorScheme()` defaults pulls in the tinted M3 baseline tokens, which surfaces later
as stray purple in a palette that was supposed to be hueless or brand-specific. When the
palette derives from only a few source colors, write one mapper rather than two
near-identical 37-line blocks:

```kotlin
private fun Palette.toColorScheme() = ColorScheme(
    background = ground, onBackground = content,
    surface = ground, onSurface = content,
    surfaceContainerLowest = raised, ...
)
private val LightColors = Palette.Light.toColorScheme()
private val DarkColors = Palette.Dark.toColorScheme()
```

Check the roles a restricted palette flattens before shipping it: collapsing `error` into
the normal content color makes error states invisible, and `outlineVariant` doubles as the
default `HorizontalDivider` color.

### Tonal elevation repaints the color you declared

`Surface(color = …)` does not always paint that color. Before drawing, it runs
`applyTonalElevation`, which swaps in `surfaceTint` composited over `surface` whenever two
things hold: the color **equals** `colorScheme.surface`, and the accumulated
`LocalAbsoluteTonalElevation` is non-zero.

```kotlin
if (backgroundColor == surface && LocalTonalElevationEnabled.current)
    surfaceTint.copy(alpha = ((4.5f * ln(elevation.value + 1)) + 2f) / 100f).compositeOver(surface)
```

Two traps follow from the comparison being on *value*, not role. A flattened palette where
`background`, `surface` and `surfaceContainerHigh` all hold the same gray puts every one of
them on this path. And elevation accumulates down the tree, so a Surface that declares no
elevation still inherits whatever a dialog, sheet, menu, FAB or snackbar ancestor added —
Level 3 is 6dp, which over `#DADADA` with a black `surfaceTint` lands on exactly `#C3C3C3`.
A palette that is supposed to be flat therefore needs the tint switched off explicitly:

```kotlin
surfaceTint = ground,   // a tint equal to the surface makes the overlay a no-op
...
CompositionLocalProvider(LocalTonalElevationEnabled provides false) { MaterialTheme(...) }
```

`surfaceTint = Color.Transparent` does **not** disable it — the overlay calls
`surfaceTint.copy(alpha = …)`, which turns transparent black back into black at that alpha.
Set the tint to the surface color, or turn the local off, or both (the local doesn't cover
direct `colorScheme.surfaceColorAtElevation(…)` calls).

When a rendered color disagrees with the one in the source, sample the pixels rather than
re-reading the call site: a probe strip of the same role painted by `Modifier.background`,
by a plain `Surface`, and by a `Surface(tonalElevation = 6.dp)` separates a theme bug from
an anti-aliased pixel in one render.

### Separate compositions: popups, menus, windows, surfaces

Composition locals, the theme included, flow down one composition. A surface composed in a composition of its
own starts from the locals' defaults: M3's baseline scheme, type and shapes, and `LocalContentColor`'s default
`Color.Black`.

**The rule is "inherit".** A popup, menu or window opened from some code takes that code's locals. Compose's
own do (Compose Multiplatform 1.12 sources): `Popup`'s scene layer and desktop `Window` take the opener's
`currentCompositionLocalContext`, `MenuBar` and `Tray` compose as children of `rememberCompositionContext()`. A host that
composes its surfaces in scenes of their own (a layer-shell bar, an overlay, a lock screen) captures the opener's
locals and provides them inside, then lets the surface's own environment win:

```kotlin
@Composable
fun OpenSurface(...) {
    val opener = currentCompositionLocalContext           // read at the call site
    host.compose(surface) {
        CompositionLocalProvider(opener) {
            CompositionLocalProvider(LocalDensity provides surface.density) {   // the surface's own size and density win
                content()
            }
        }
    }
}
```

**A boundary is the exception, and the host documents it** (a surface started with no opener, a separate
process, a window that must not follow the caller). Its root then provides the whole look again:
- the full theme, through one theme composable or with `colorScheme`, `typography` and `shapes` read *before*
  the boundary and passed in. `MaterialTheme(colorScheme = colors)` alone leaves type and shapes at the M3
  baseline there, because its defaults read the (empty) enclosing theme;
- a `Surface` (or `CompositionLocalProvider(LocalContentColor provides …)`) at the root: `MaterialTheme`
  provides the scheme, type, shapes, indication and text-selection colours but **no `LocalContentColor`**, so a
  bare `Text` there draws black on any background.

### When no Material role fits

"Name a role, never a value" still holds; when Material has no role, give the value a name in the narrowest
place that owns it, never a literal in a body:

| Need | Where it goes |
|---|---|
| Tabular figures everywhere (a bar of numbers) | in the theme's own roles: build the app's `Typography` with `fontFeatureSettings = "tnum"` |
| One component's special style (monospace output, a code block) | its `XDefaults`: `textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace)` |
| Colours with no role (terminal ANSI colours) | the component's colours class (`ansiColors`), defaulted in `XDefaults` |
| A style several components share (code typography) | an app-level extension: a `CompositionLocal` provided by the app theme, read as `MaterialTheme.codeTypography` |
| A one-off tweak of a role | `MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Medium)` at the call site is fine |

**Content on a scrim.** M3 has `colorScheme.scrim` (dim with it, never `Color.Black`) but no `onScrim`. A scrim
is dark in every scheme, so the colour on it is a contrast decision, not a palette one: a named constant beside
the scrim with a one-line why, or a nested `MaterialTheme(colorScheme = colorScheme.copy(onSurface = …))`
around the content when it should come from the scheme.

```kotlin
// The scrim is dark in light and dark schemes alike, so content on it is always light.
private val OnScrim = Color.White
```

**Drawn art is not UI chrome.** The literal-colour rule is for chrome: containers, text, icons, borders. In a
drawn picture (a procedural scene, a wallpaper, a weather sky) the colours are the content: they go in named
constants or a palette class beside the drawing, not in the `ColorScheme`. Where the picture should follow
the theme, it reads scheme roles; type sized to the picture (`(heightPx * 0.04f).toSp()` for map lettering)
is fine in the same way.

**An app with no type or shape design of its own** may keep M3's default `Typography()` and `Shapes()`; that is
a design, not a gap. Colours are different: an app without its own palette (a crash window, a fallback when the
user's theme cannot be read) uses an explicit fallback theme of the app's, every role set, not
`darkColorScheme()` untouched, which paints M3's tinted baseline, purple included.

### The smell

A literal `Color(0xFF…)` in a screen body. It means the value is not in the `ColorScheme`,
so nothing can resolve it automatically and every descendant has to be told by hand.

## UI Tips

Auto-sizing text — use `BasicText` with `autoSize` instead of manually mapping `WindowSizeClass` to SP values:
```kotlin
BasicText(
    text = "Hello",
    style = TextStyle(/* ... */),
    maxLines = 1,
    autoSize = TextAutoSize.StepBased(
        minFontSize = 24.sp,
        maxFontSize = 38.sp,
        // stepSize defaults to 0.25.sp
    )
)
```
- Auto-size scales based on the **container size** — requires a constrained height (e.g. `maxLines`) to actually scale down
- Without `maxLines`, text wraps freely and always uses max font size
