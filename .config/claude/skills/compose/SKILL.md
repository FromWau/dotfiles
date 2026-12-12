---
name: compose
description: Compose UI layer — how to build and structure Jetpack Compose / Compose-Multiplatform UI. State retention (`remember`/`rememberSaveable`/`retain`), stateless composables + state hoisting, the `state` + `onAction` contract, focus/keyboard, performance, pagination, device-adaptive sizing (the Size-object pattern), UX best practices, and **theming/color inheritance** (`references/compose-deep-dive.md`): why `Surface` propagates `LocalContentColor` but never its background, when to override the `ColorScheme` with a nested `MaterialTheme` instead, and how to build a full alternate palette. Load it for any `MaterialTheme`/`ColorScheme`/`colorScheme.copy`/`Surface`/`contentColor`/`LocalContentColor`/`contentColorFor`, `surfaceTint` or `tonalElevation` question, when a rendered color does not match the one declared in the scheme, or when a screen hardcodes a `Color(0xFF…)`, a `fontSize`, a line height or a `RoundedCornerShape`. Also the **theme carries type and shape** (`MaterialTheme(typography, shapes)` so a plain `Text` needs no style) and the **Material3 API shape for reusable composables** (`colors = XDefaults.colors()`, `shape = XDefaults.shape`, an `@Immutable` colours class, Material's parameter order) — load it whenever writing a component meant for reuse, a design system, or a `*Defaults` object. Also the experimental Compose **Styles API** (`references/compose-styles-api.md`): reusable state-driven visual styling via `Style`/`Modifier.styleable`, why it complements rather than replaces modifiers, and custom-design-system theming — load it for any "what is the Styles API", "Style vs Modifier", `styleable`, or "build a custom design system" question. Also **where a composable's state comes from**: the View layer (the only composable that takes a service, reading it through a provider `rememberX(service): State<XState>` and turning actions into service calls; a ViewModel can fill that layer instead) over a stateless UI that never sees the service, and where the line falls for surfaces, clipboard/`LocalUriHandler`, focus grabs and inhibitors, image loaders (`AsyncImage`), a ticking clock, a `Flow` of one-shot events, live handles vs snapshots from a library provider, and local `remember` toggles; the `@Immutable` `XState` rule and what **strong skipping** changed about stability, `TextFieldState` and password/secret fields, composable naming (`rememberX` vs PascalCase), `modifier = Modifier`, `contentDescription`, `List` vs `ImmutableList` parameters, theme across a **popup, menu, window or separate composition**, styles with no Material role (monospace, tabular figures, ANSI colours, content on a `scrim`), colours in drawn art (`Canvas`, wallpapers), mutation in draw lambdas, hover/focus on desktop UIs, and when previews apply. Also the **UiText** pattern for turning typed errors into display strings without a `Context`. Load whenever building, theming, or reviewing Compose UI — `@Composable` functions, `@Immutable`/`@Stable` stability questions, `@Preview`/`@PreviewParameter`, `remember`/`rememberSaveable`, state hoisting, adaptive/responsive layouts, `WindowSizeClass`, Styles — even when the user doesn't name the skill. Pair with `mvi` (the ViewModel side that drives the UI), `kotlin` (language idioms), `software-design` (architecture), `uiux-design` (visual/UX principles), and `styles` (step-by-step Styles migration). For the presentation architecture itself — MVI, ViewModel scoping, Koin DI — load `mvi`, not this.
---

# Compose UI

The **UI-rendering tier**: how to build, structure, and theme Compose UI (Android and Compose Multiplatform both). It is the *view* — the ViewModel/state machine that drives it lives in **`mvi`**. Companions to load alongside this one when the work reaches into them:
- **`mvi`** — the presentation architecture that produces the `state` and consumes the `onAction` this UI is bound to (MVI, ViewModel, Koin DI, events).
- **`kotlin`** — Kotlin-language idioms: coroutines/flows, `Result<D, E>`, `inline`/`value class`, formatting.
- **`software-design`** — language-agnostic architecture: layering, when to abstract, composition over inheritance.
- **`uiux-design`** — visual and product-UX *principles* (hierarchy, spacing, color, states). This skill is the framework mechanics; `uiux-design` is the design judgement.
- **`styles`** — the step-by-step recipe for migrating a component to the Styles API.

## When to read references

- **`references/compose-deep-dive.md`** — state retention (`remember`/`retain`/`rememberSaveable`), UI state modeling (the `@Immutable` `XState` rule, what strong skipping changed, how `@Immutable` is inherited through sealed hierarchies), focus/keyboard, performance (pure draw lambdas), stateful vs stateless (`TextFieldState`, secrets kept local, the View / UI line case by case with code), previews (the standard file shape: `state()` builder, `Preview(state)` wrapper, private named variants; when previews do not apply), pagination, adaptive sizing (the Size-object pattern for device-adaptive screens), theming & color inheritance (`Surface` vs a nested `MaterialTheme`, building an alternate `ColorScheme`, separate compositions, when no Material role fits), UX best practices (and what replaces touch targets on desktop). Read when building Compose UIs, making layouts adapt to device classes, or changing what colors a screen uses.
- **`references/component-api.md`** — reusable components in Material3's API shape: `Button`/`ButtonDefaults`/`ButtonColors` from the 1.9.0 source (file and lines), the parameter order, `@ReadOnlyComposable` defaults, the `@Immutable` colours class with `@Stable` state functions, `copy` with `takeOrElse`, `equals`/`hashCode`, a full worked model with call sites, then the API guidelines' `modifier`, naming and semantics rules, collection parameters, why a component never themes itself, and modules without `material3`. Read before writing any composable meant for reuse or any `*Defaults` object.
- **`references/compose-styles-api.md`** — the experimental Compose **Styles API** (`androidx.compose.foundation.style`): why it exists (bundle reusable visual attributes, last-wins instead of additive, declarative pressed/hovered/focused/disabled states with automatic animation, inheritance + `.then` hierarchy), why it sits *alongside* modifiers rather than replacing them (Style is visual-only; Modifier is the behavior/layout superset), and design-system patterns (base+variant styles, `style` parameter defaulting to empty `Style`, theme-token access via `StyleScope` extensions). Read when building or theming a custom design system, deciding Style vs Modifier, or asked "what is the Styles API / `Modifier.styleable`". For the step-by-step migration recipe, load the companion **`styles`** skill.

## Composables are stateless

Two layers, and only the upper one knows a service:

- **The View** (route-level, `XView`): the only composable that takes a service. It gets its state through a
  provider `rememberX(service): State<XState>` and handles `onAction` by calling the service. It paints nothing of
  its own: it may open its surface (a window, a layer-shell surface) and set the theme, and hands state and
  `onAction` to the UI. Where an app has a **ViewModel** (the **`mvi`** side), the
  ViewModel takes this layer's place: it is one way to fill it, not a requirement, so a small UI (a bar, a widget,
  a tray menu) needs none.
- **The UI below it**: stateless. It takes `state` plus `onAction: (Action) -> Unit`, knows no service, and every
  side effect on app or service state (navigation, API calls, DB writes, service calls) leaves through `onAction`.
  It paints everything: backgrounds, scrims, pointer input, chips. It is testable and previewable with plain
  state. Stateless means no service and no app state, not no local state (below).
- **Not allowed:** a composable that draws and also reads or writes a service itself.

```kotlin
@Composable
fun WorkspacesView(hyprland: Hyprland, modifier: Modifier = Modifier) {
    val state by rememberWorkspaces(hyprland)                 // service -> State<WorkspacesState>
    Workspaces(state, onAction = { action ->                  // action -> service.work()
        when (action) {
            is WorkspacesAction.Focus -> hyprland.focusWorkspace(action.id)
            WorkspacesAction.New -> hyprland.newWorkspace()
        }
    }, modifier)
}

@Composable
fun Workspaces(state: WorkspacesState, onAction: (WorkspacesAction) -> Unit, modifier: Modifier = Modifier)

// The same UI from a ViewModel, which fills the View layer instead:
Workspaces(viewModel.state.collectAsStateWithLifecycle().value, viewModel::onAction)
```

A holder class that owns the services and exposes a `@Composable Content` is a View too: only there are flows
collected and services called; everything below it follows the UI rule.

**Where the line falls** (code shapes for each: `references/compose-deep-dive.md`, "The View / UI line, case by case"):
- **Surface and theme in the View, paint in the UI.** Opening a window or surface and setting the theme are
  the View's; a scrim, a background, a `pointerInput` or a chip is painting, so it is the UI's and shows in a test.
- **Platform capabilities read in the UI, acquisitions in the View.** A capability with no lifetime
  (`LocalClipboard`, `LocalUriHandler`) may be read from its CompositionLocal in the UI, as Compose intends. An
  acquisition that is held and must be released (a focus grab, an idle or shortcut inhibitor) belongs to the
  View, which hands its effect down as a plain value (`hasKeyboard: Boolean`) or an action: leaving the UI
  then never leaks it, and a test needs no platform.
- **Image loaders count as UI.** `AsyncImage(model = state.coverUrl)` or an `Icon(name)` that loads through a
  cache: the state carries the name, path or URL, never the bitmap, and the loader is a rendering detail.
- **The theme is read once at the root** and reaches every child and surface by inheritance (see Theming).
- **A ticking clock is a source.** `val now by rememberClock()` in the View, `ClockFace(now)` below, so a test or
  preview passes a fixed time; never a `produceState` clock inside drawing code.
- **A Flow of one-shot events is a fine UI parameter for animation** (a ripple per click, a pulse per
  notification): an event has no current value, so it is not state; the UI collects it in a `LaunchedEffect`
  to animate. Anything the app must act on still goes through the View (`mvi`'s events).
- **Library providers return `@Immutable` snapshots plus a separate action API**, never live handles with
  methods: no `workspace.activate()` on an object the UI holds, since the UI could then call the service past
  `onAction`. The View calls the action API (`hyprland.focusWorkspace(id)`).
- **Plain local UI state is fine.** `var expanded by remember { mutableStateOf(false) }` for a menu toggle or an
  expanded section stays in the UI; hoist it only once something outside must read or reset it.

- **`XState` is `@Immutable` all the way down.** Annotate it `@Immutable`; every field is a primitive (or `String`), an immutable collection (`ImmutableList`, `ImmutableMap`), or a type that is itself `@Immutable`. A provider returns it as `State<XState>`. Why and the strong-skipping details: `references/compose-deep-dive.md`, UI State Modeling.
- **One `onAction` for a screen or a UI fed by state; named callbacks for a library hook.** A screen bound to state passes one `onAction` rather than a callback per event, so adding an event never changes the signature. A small library building block whose callbacks are the whole API (`rememberGlobalShortcut(onPressed, onReleased)`, `Button(onClick)`) takes them by name, as Material does.
- **A value the UI shows must reach it through State, or the screen never redraws when it changes.** A theme-level helper (the `stringResource` kind: a provider at theme level, the one place below a View that may read an app-wide service) that reads the current value directly (`languageService.active.value.getString(id)`) renders once and goes stale when the value changes. Read it through `collectAsState()` (or `collectAsStateWithLifecycle()`) inside the helper so every caller recomposes:
  ```kotlin
  @Composable
  fun eventStringResource(@StringRes id: Int): String =
      eventLanguageService().active.collectAsState().value.getString(id)
  ```
  Seen on a device: switching the language left every string built by the non-State helper in the old language until the page was left.

## Theming: set the scheme, don't paint the color

`Surface` provides `LocalContentColor` to its children and nothing else. It never
propagates its own background, and there is no `LocalSurfaceColor` to read. So when a
child needs a different background, reach for the right scope instead of passing colors
around:

- one container, a different background → `Surface(color = <a scheme role>)`
- a screen or subtree, a different palette → `MaterialTheme(colorScheme = MaterialTheme.colorScheme.copy(...))`, which inherits the enclosing typography and shapes
- a named palette used by several screens → its own theme composable

Wanting to invent a `LocalSurfaceColor`, or threading a `color` parameter down the tree,
means the value belongs in the `ColorScheme` and isn't there yet. A literal
`Color(0xFF…)` in a screen body is the tell: it matches no role, so `contentColorFor`
can't pair it and every descendant has to be told by hand.

Expect the scheme to be honoured, but verify it: `Surface` silently replaces a color that
equals `colorScheme.surface` with `surfaceTint` over it once any ancestor contributes tonal
elevation, so a flat palette has to set `surfaceTint` to its own surface color and provide
`LocalTonalElevationEnabled provides false`. That, plus how to build a full alternate
palette without leaking the tinted M3 baseline tokens, is in
`references/compose-deep-dive.md`.

The same holds for type and shape: the theme carries the whole look, so the call site
carries nothing. A surface or app wraps its content in
`MaterialTheme(colorScheme = …, typography = …, shapes = …)` with its own values mapped onto
Material's roles, and a plain `Text("hi")` already has the right size, line height and colour.
Where a piece differs it names a role (`style = MaterialTheme.typography.labelSmall`,
`shape = MaterialTheme.shapes.small`), never a value: a `fontSize = 14.sp` or a
`RoundedCornerShape(12.dp)` in a body is the same tell as a literal `Color(0xFF…)`.

The theme is set **once, at the root** of the app or surface, and read once there: one theme source, one
file watch, its value handed to `MaterialTheme` and inherited by every child and every surface opened below.
No theme helper per call site (`rememberThemeColor("accent")` in each chip): each would start its own read or
watch, and children could disagree mid-change (a helper that only collects a flow one source already holds,
like the string helper above, starts nothing and is fine). A reusable component never opens
its own `MaterialTheme` and never takes a `theme` parameter: it inherits the caller's, so a
nested `MaterialTheme` restyles it. A library that wants a look offers the root wrapper, not a
theme parameter on every leaf.

**A popup, menu or window inherits the locals of the code that opens it**, as Compose's own
`Popup` and desktop `Window` do. A host that composes surfaces in scenes of their own
carries the opener's `currentCompositionLocalContext` across, the same way, with the
surface's own density and size still winning; where it cannot, that boundary is an exception the host documents,
and its root re-provides the whole theme (colours, type and shapes, not `colorScheme` alone)
plus a `Surface` for `LocalContentColor`, which `MaterialTheme` does not provide. Details:
`references/compose-deep-dive.md`, "Separate compositions".

When no role fits (monospace or tabular figures, a code style, ANSI colours, content on a
scrim, the colours of a drawn picture), and for an app with no type design of its own: the
same reference, "When no Material role fits".

## Reusable composables: Material's API shape

A composable built for reuse (a chip, a badge, a cell, a card) takes its look as parameters
with defaults from a `XDefaults` object, the way Material3's `Button`/`ButtonDefaults` and
`Card`/`CardDefaults` do, so a caller can change one colour without forking the component:

```kotlin
@Composable
fun StatusChip(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    shape: Shape = StatusChipDefaults.shape,
    colors: StatusChipColors = StatusChipDefaults.colors(),
    contentPadding: PaddingValues = StatusChipDefaults.ContentPadding,
    content: @Composable RowScope.() -> Unit,
)

object StatusChipDefaults {   // the full model and Material3's source: references/component-api.md
    val shape: Shape @Composable @ReadOnlyComposable get() = MaterialTheme.shapes.medium   // from the theme, not a literal
    val ContentPadding = PaddingValues(horizontal = 14.dp)

    @Composable
    @ReadOnlyComposable
    fun colors(
        containerColor: Color = MaterialTheme.colorScheme.surfaceContainer,
        contentColor: Color = contentColorFor(containerColor),
    ) = StatusChipColors(containerColor, contentColor)
}

@Immutable
class StatusChipColors(val containerColor: Color, val contentColor: Color) {
    fun copy(containerColor: Color = this.containerColor, contentColor: Color = this.contentColor) =
        StatusChipColors(containerColor, contentColor)
}
```

Order the parameters as Material does: required (`onClick`, the value), `modifier` first of the
optional ones, then state (`enabled`), then look (`shape`, `colors`, `border`, `contentPadding`),
then the trailing `content` slot. Defaults read the theme in `@Composable` getters, so a nested
`MaterialTheme` restyles every instance. A default that only reads composition locals (the theme)
and builds a value, with no `remember` and no other composable call, is also `@ReadOnlyComposable`,
like `MaterialTheme.colorScheme` itself: it then runs without a restart group of its own, and the
compiler checks that it stays read-only. (Material3 1.9's `ButtonDefaults` does not annotate its own;
ours goes one step further on purpose.) The colours class turns state into a colour through `@Stable`
functions on itself (`containerColor(hovered, selected)`), its `copy` keeps a value passed as
`Color.Unspecified`, and it has `equals`/`hashCode` over every field.

**Read `references/component-api.md`** before writing a reusable component: Material3's `Button`,
`ButtonDefaults` and `ButtonColors` as the 1.9.0 source has them (with the file and lines), and a full
approved model (`BarChip`) with its call sites. A one-off composable private to one screen needs none of
this; anything used twice or offered to others does, by this measure:

- **Always:** `modifier: Modifier = Modifier` as the first optional parameter, applied once to the root
  node; the composable's own sizing goes after the caller's (`modifier.fillMaxSize()`), never before.
- **A `Defaults` object and a colours class** once it owns a container, a shape or more than one colour.
  A one-line text helper (`MenuNote(text)`) takes a `style` or nothing and reads the theme; it needs no
  `Defaults`.
- **Semantics:** a component that shows an image or icon takes `contentDescription: String?` as a
  required parameter right after its data, as `Icon` and `Image` do (`null` means decorative, a choice
  the caller makes, never the component).
- **Names:** a `Unit`-returning composable is a PascalCase noun, whether it emits UI or not
  (`BarChip`, `BackHandler`); one that returns a value is lowerCamelCase, and `rememberX` when it
  remembers what it returns (`rememberWorkspaces`, never `Workspaces(): State<…>`).

Collection parameters, modules without `material3`, and these rules with their sources:
`references/component-api.md`.

## Error → UI Text

Data/domain return **typed errors** (the philosophy is in `software-design`, the `Result<D, E>` form in `kotlin`). The presentation layer is where a typed error becomes a display string. Use the **`UiText` pattern** so the ViewModel doesn't need a `Context`:

```kotlin
sealed interface UiText {
    data class DynamicString(val value: String) : UiText
    class StringResource(val id: Int) : UiText
}
// Extension in presentation layer:
fun DataError.Network.toUiText(): UiText = when (this) {
    DataError.Network.NoInternet -> UiText.StringResource(R.string.error_no_internet)
    ...
}
```
