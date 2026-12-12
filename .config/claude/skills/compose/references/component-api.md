# Reusable components: Material3's API shape, worked through

How a composable meant for reuse is shaped, taken from Material3's own `Button` and checked against its
source (compose-material3 1.9.0, `commonMain/androidx/compose/material3/Button.kt` and `MaterialTheme.kt` in
`material3-desktop-1.9.0-sources.jar` under `$XDG_DATA_HOME/gradle/caches/modules-2/files-2.1/
org.jetbrains.compose.material3/`). Read the source again when in doubt: `unzip -p <jar> '*/Button.kt'`.

## What Material3 does (Button, 1.9.0)

```kotlin
// Button.kt:111
fun Button(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    shape: Shape = ButtonDefaults.shape,
    colors: ButtonColors = ButtonDefaults.buttonColors(),
    elevation: ButtonElevation? = ButtonDefaults.buttonElevation(),
    border: BorderStroke? = null,
    contentPadding: PaddingValues = ButtonDefaults.ContentPadding,
    interactionSource: MutableInteractionSource? = null,
    content: @Composable RowScope.() -> Unit,
) {
    val interactionSource = interactionSource ?: remember { MutableInteractionSource() }
    val containerColor = colors.containerColor(enabled)
    val contentColor = colors.contentColor(enabled)
    ...
}

// ButtonDefaults (Button.kt:550, 573, 585)
val shape: Shape @Composable get() = ButtonSmallTokens.ContainerShapeRound.value
@Composable fun buttonColors() = MaterialTheme.colorScheme.defaultButtonColors        // cached on the scheme
@Composable fun buttonColors(
    containerColor: Color = Color.Unspecified, contentColor: Color = Color.Unspecified, ...,
): ButtonColors = MaterialTheme.colorScheme.defaultButtonColors.copy(containerColor = containerColor, ...)

// Button.kt:1055
@Immutable
class ButtonColors(val containerColor: Color, val contentColor: Color,
                   val disabledContainerColor: Color, val disabledContentColor: Color) {
    fun copy(containerColor: Color = this.containerColor, ...) =
        ButtonColors(containerColor.takeOrElse { this.containerColor }, ...)   // Unspecified keeps the value
    @Stable internal fun containerColor(enabled: Boolean): Color = if (enabled) containerColor else disabledContainerColor
    @Stable internal fun contentColor(enabled: Boolean): Color = if (enabled) contentColor else disabledContentColor
    override fun equals(other: Any?): Boolean { ... every field ... }
    override fun hashCode(): Int { ... every field ... }
}

// MaterialTheme.kt:122-138: the theme's own getters are read-only composables
val colorScheme: ColorScheme @Composable @ReadOnlyComposable get() = LocalColorScheme.current
val typography: Typography @Composable @ReadOnlyComposable get() = LocalTypography.current
val shapes: Shapes @Composable @ReadOnlyComposable get() = LocalShapes.current
```

The rules it shows:

- **Parameter order:** required (`onClick`), `modifier`, state (`enabled`), look (`shape`, `colors`,
  `elevation`, `border`, `contentPadding`), `interactionSource: MutableInteractionSource? = null`, then the
  trailing `content` slot. 70 of Material3's composables take `interactionSource` that way.
- **`XDefaults` holds every default**, read from the theme in `@Composable` getters and functions, so a nested
  `MaterialTheme` restyles every instance.
- **The colours class** is `@Immutable`, has `copy` (where `Color.Unspecified` keeps the old value), `equals` and
  `hashCode` over every field, and turns state into a colour through `@Stable` functions on itself
  (`containerColor(enabled)`), so the composable never branches on colours.
- **`colors()` with arguments** starts from the defaults and copies the caller's overrides in; the no-argument
  form returns a value cached on the `ColorScheme`.

## `@ReadOnlyComposable` on the defaults

Material3's `ButtonDefaults` getters and `buttonColors()` are plain `@Composable` in 1.9.0; only the theme's own
getters (`MaterialTheme.colorScheme`, `typography`, `shapes`) are `@ReadOnlyComposable`. A default of ours that
only reads composition locals (the theme) and builds a value, with no `remember` and no other non-read-only
composable call, should be `@Composable @ReadOnlyComposable` anyway: it then runs without a restart group of its
own, and the compiler rejects a later edit that adds a write. So this goes one step beyond `ButtonDefaults`, on
purpose. A default that calls `remember` (or anything not read-only) cannot be.

## The model (approved for kortex's bar, 2026-12-12)

```kotlin
/** One floating chip of the bar: its container, edge and content colours come from [colors]. */
@Composable
internal fun BarChip(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    onSecondaryClick: (() -> Unit)? = null,
    selected: Boolean = false,                       // its menu is open
    shape: Shape = BarChipDefaults.shape,
    colors: BarChipColors = BarChipDefaults.colors(),
    border: BorderStroke = BarChipDefaults.border(),
    contentPadding: PaddingValues = BarChipDefaults.ContentPadding,
    content: @Composable RowScope.() -> Unit,
) {
    val interaction = remember { MutableInteractionSource() }
    val hovered by interaction.collectIsHoveredAsState()
    CompositionLocalProvider(LocalContentColor provides colors.contentColor) {
        Row(
            modifier = modifier
                .fillMaxHeight()
                .clip(shape)
                .background(colors.containerColor(hovered = hovered, selected = selected))
                .border(border, shape)
                .hoverable(interaction)
                .clicks(onClick, onSecondaryClick)
                .padding(contentPadding),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(BarChipDefaults.ContentSpacing),
            content = content,
        )
    }
}

internal object BarChipDefaults {
    val ContentPadding = PaddingValues(horizontal = 14.dp)
    val ContentSpacing = 8.dp

    val shape: Shape
        @Composable @ReadOnlyComposable get() = MaterialTheme.shapes.medium   // set in the surface's theme

    @Composable
    @ReadOnlyComposable
    fun colors(
        containerColor: Color = MaterialTheme.colorScheme.surfaceContainer.copy(alpha = 0.74f),
        activeContainerColor: Color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.85f),
        contentColor: Color = MaterialTheme.colorScheme.onSurface,
    ): BarChipColors = BarChipColors(containerColor, activeContainerColor, contentColor)

    @Composable
    @ReadOnlyComposable
    fun border(color: Color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)): BorderStroke =
        BorderStroke(1.dp, color)
}

@Immutable
internal class BarChipColors(
    val containerColor: Color,
    val activeContainerColor: Color,
    val contentColor: Color,
) {
    /** The container under the pointer or while its menu is open, else at rest. */
    @Stable
    fun containerColor(hovered: Boolean, selected: Boolean): Color =
        if (hovered || selected) activeContainerColor else containerColor

    fun copy(
        containerColor: Color = this.containerColor,
        activeContainerColor: Color = this.activeContainerColor,
        contentColor: Color = this.contentColor,
    ) = BarChipColors(
        containerColor.takeOrElse { this.containerColor },
        activeContainerColor.takeOrElse { this.activeContainerColor },
        contentColor.takeOrElse { this.contentColor },
    )

    override fun equals(other: Any?): Boolean = other is BarChipColors && containerColor == other.containerColor &&
        activeContainerColor == other.activeContainerColor && contentColor == other.contentColor

    override fun hashCode(): Int {
        var result = containerColor.hashCode()
        result = 31 * result + activeContainerColor.hashCode()
        result = 31 * result + contentColor.hashCode()
        return result
    }
}
```

At the call site nothing about the look is repeated:

```kotlin
BarChip(onClick = { onAction(BarAction.MenuToggled(ControlMenu.System)) }, selected = menuOpen) {
    Text("CPU", style = MaterialTheme.typography.labelSmall)   // a role, never a size
    Text("24%")                                                // bodyMedium from the surface's theme
}
BarChip(colors = BarChipDefaults.colors(containerColor = MaterialTheme.colorScheme.errorContainer)) { /* ... */ }
```

Where it differs from `Button`, and why that is fine:

- **No `interactionSource` parameter:** the chip's hover is internal. Add `interactionSource:
  MutableInteractionSource? = null` (before `content`) as soon as a caller needs to observe or drive the
  interaction, as Material does.
- **`onClick` is optional** (`null` for a chip that only shows), where `Button` requires it.
- **Hover and selected instead of enabled** as the state the colours turn on.

## The rest of the shape, from Compose's API guidelines

Sources: `compose/docs/compose-api-guidelines.md` and `compose-component-api-guidelines.md` in AndroidX
(`android.googlesource.com/platform/frameworks/support/+/androidx-main/compose/docs/`).

- **`modifier`:** named `modifier`, the first optional parameter, default `Modifier` (only a composable with no
  size of its own, such as `Canvas`, may leave the default out), one per composable, applied to the root-most
  node. The composable's own modifiers go *after* the caller's (`modifier.fillMaxSize().padding(…)`), never
  before it, so the caller's size and padding come first and win.
- **Names:** "any function that returns `Unit` and bears the `@Composable` annotation" is a PascalCase noun,
  "whether the function emits UI elements or not" (`BackHandler`). A composable that returns a
  value follows Kotlin's function naming, lowerCamelCase (`defaultStyle()`), never PascalCase named after
  its return type. A factory that `remember {}`s and returns a mutable object is prefixed `remember`
  (`rememberWorkspaces(...)`, `rememberCoroutineScope()`).
- **Semantics:** a leaf that shows an image or icon takes `contentDescription: String?` as a required
  parameter after its data (`Icon(bitmap, contentDescription, modifier, tint)`); `null` is the caller's
  explicit "decorative", which is why it has no default. Beyond that, the `modifier` already lets a caller
  add `Modifier.semantics { }`, so add a semantics parameter only for a very common case or for semantics on
  an inner child the modifier cannot reach. A component that clicks (`Modifier.clickable`) merges its
  children's text and descriptions already.

## Collections in public parameters

A public library parameter takes `List<T>`, not `ImmutableList<T>`: forcing `kotlinx.collections.immutable`
on every caller is a real cost, and under strong skipping a `List` parameter still skips when the caller passes
the same instance. `ImmutableList` belongs in your own `@Immutable` state classes (see `compose-deep-dive.md`,
UI State Modeling), where you build the value and the promise is yours to keep.

## A component never themes itself

A reusable component reads the enclosing theme and never opens its own `MaterialTheme` or takes a `theme`
parameter. Seen in kortex: `AnswerField(theme = { rememberTheme(ThemeSource.Gtk) })` themed itself from GTK
whatever its caller had set, so every caller had to pass its theme down to every leaf. The theme is applied
once at the app or surface root; a library that ships a look offers that root wrapper (`AppTheme { … }`).

## Modules without material3

A foundation-level or host module (one that must not depend on `material3`) has no `MaterialTheme` to read
defaults from. There:

- leave the look to slots: the caller passes the drawn parts (`tooltip: @Composable () -> Unit`, `content`);
- take placement and behaviour as plain parameters (`offset: DpOffset`, `delay: Duration`) with plain defaults;
- put the styled wrapper with its `XDefaults` and colours class in a module above that does depend on
  `material3`, delegating to the foundation one.
