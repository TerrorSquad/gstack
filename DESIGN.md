# DESIGN.md

The design system for this starter, in one place — for humans and for AI tools
generating UI. If you're building or restyling a component, read this first, then
change **tokens**, not one-off classes.

## Where the design lives (change here, it cascades everywhere)

The design system is a dedicated **`layers/ui`** layer — the single source of truth
every app extends, so a marketing/app/docs split can't drift (see ADR-0005). Its
three files own the look:

- **`layers/ui/app/assets/css/main.css`** — the brand color ramp, surface tokens
  (bg/border/shadow/radius), and the light/dark theming + accessibility overrides.
- **`layers/ui/app/app.config.ts`** — Nuxt UI global component defaults (variants
  applied to every `UCard`, `UButton`, `UAlert`, … so we don't repeat classes).
- **`layers/ui/nuxt.config.ts`** → `fonts` — the two Google fonts (Inter, Space
  Grotesk) + the CSS registration.

Brand chrome (`AppLogo.vue`, `ThemeSwitcher.vue`) lives in `layers/ui/app/components/`
and auto-imports everywhere. A page should almost never introduce a color, shadow,
or radius of its own — reach for the token/utility instead.

## Foundations

### Color

- **Brand** is an amber ramp `--color-brand-50…950` mapped to Nuxt UI's
  `primary` (`app.config.ts`). Use `primary`/`text-primary`/`bg-primary` — never a
  raw brand hex in a component.
- Brand amber sits near Nuxt UI's default `warning` (yellow). That's tolerable
  because alerts carry an icon and text, never colour alone — but don't add a
  colour-only status indicator that leans on telling the two apart.
- `secondary` maps to **neutral** on purpose: secondary actions render as plain
  outline buttons, not a second brand color.
- Semantic colors: `success` / `warning` / `error` — use these, not green/amber/red.
- **Surfaces** are cool slate: `--ui-bg`, `--ui-bg-elevated`, `--ui-bg-muted`,
  `--ui-border`. Use `bg-default` / `bg-elevated` / `bg-muted` / `border-default`
  and the text roles `text-default` / `text-muted` / `text-toned` /
  `text-highlighted`.

### The accessibility contract (do not undo this)

Nuxt UI's default `-500` colored text and dimmed/muted neutrals sit **below WCAG
AA** on white. `main.css` redirects `.text-primary/success/warning/error` to a
darker step and darkens solid button fills in light mode. Two rules follow:

1. Don't "fix" a color by hardcoding a lighter hex — you'll reintroduce the AA
   failure the overrides exist to prevent.
2. **The fill step depends on the hue.** Warm mid-tone ramps (amber, teal,
   emerald, cyan, orange) are too light at `-600` for white text: amber-600 is
   3.0:1 and fails, amber-700 is 5.0:1 and passes, which is why the
   `:is(button, a).bg-primary` override targets `-700`. Cool ramps
   (indigo/violet/blue/rose) pass at `-600`. If you rebrand, measure your fill
   step against white before shipping and move the override to match — that one
   rule is the whole contract.

### Typography

- Body: **Inter** (`--font-sans`). Headings: **Space Grotesk** (`--font-heading`),
  applied to `h1/h2/h3` and `.font-heading`, with `-0.01em` tracking.
- Inputs are `≥16px` on mobile (prevents iOS focus-zoom) — don't shrink them below.

### Shape & depth

- Radius: `--ui-radius` (`0.625rem`). Use `rounded-(--ui-radius)`; don't invent
  per-component radii.
- Elevation is **one system**: `.surface-border` (1px token border) + `.surface-shadow`
  (crisp low shadow that lifts to a brand-tinted glow on hover). No new shadow
  scales, no `scale-*` transform hovers — the shadow _is_ the hover feedback.

## Component conventions (Nuxt UI v4)

Global defaults already set in `app.config.ts` — you get them for free:

- `UCard` → `surface-border surface-shadow`; `variant="outline"` sits on `bg-elevated`.
- `UButton` (solid) → brand fill, `font-semibold`, lifting shadow.
- `UAlert` → `subtle` variant by default (tint, no loud solid).
- `UBadge` → `soft` (tint, no ring).

So: build with `UCard`/`UButton`/`UAlert`/`UInput`/`UBadge` and let the defaults do
the work. Override a slot only for a genuinely new pattern, and prefer adding it to
`app.config.ts` if it should be global.

## How screens behave

The reasons are in `docs/principles.md`. Start from the task, before the layout: what the person came to do, the
actions that stay in sight, and every state the screen can be in.

### Layout

- **A page says where you are and what you can do**: title, then actions, in one header row. A sub-screen offers the
  way back and keeps its parent marked in the navigation.
- **One focal point.** Colour, bold, badges and alerts are a budget; spacing and order come first. The brand colour
  marks the main action, selection, focus, progress and what is switched on, never a whole bar or large area.
- **Spacing says what belongs together**: one scale in steps of 4 px, tighter inside a group than between groups.
- **Numbers that change or are compared** use tabular figures and align right.
- **Two levels of disclosure at most.** Rare settings sit behind one, named for what is in it.
- **Engineering detail stays out of the main sentence**: ids, paths, codes and model names go behind "Details".

### Actions and controls

- **One primary (solid) button per page or dialog**, its main action, in the same place on every page. Others are
  outline or ghost. Row actions look and sit the same in every list.
- **Buttons do, links go.** A link styled as "Delete" hides what it will do.
- **Rest, hover, focus, selected, disabled and working all look different**, and not by colour alone. Disabled and
  quiet text stays readable (AA): never fade text with opacity.
- **An icon-only button has a name and a tooltip**, the same words the menus use, and shows its key.
- **A real control for each setting**: switch for on or off, segmented or radio for a few, select for many. It applies
  at once, or the form has one Save; never a label that changes its own value when clicked.
- **A control that cannot be used says why**; a limit never silently drops an earlier choice.
- **A working button shows it** and cannot be clicked twice.

### Dialogs and messages

- **Reversible: do it and offer Undo. Irreversible: confirm.** The confirmation names the thing and what goes with it
  (`Delete "Roadmap"?`), not "Are you sure". Only the destructive button is `error`.
- **Esc closes the topmost layer only**, and focus returns to what opened it. Title and buttons stay on screen on a
  short window; the middle scrolls.
- **A toast floats and never moves the page.** Nothing important lives only in one, and a change the person can see
  needs none.
- **Say each thing once per screen.** Many failures become one summary, each with its cause and the next step.
- **Errors on forms stay next to the form.** They lead with plain words; a code, if any, comes after.
- **Missing is `warning`, wrong is `error`.** A field not filled in yet is not a mistake.

### Lists and data

- **Every list has four states**: loading (skeletons the size of the content), nothing yet (`UEmpty` with an icon,
  one sentence and the way on), no results (with a way to clear the search), and failed (what happened, and retry).
- **An action changes only what it names.** Selection, focus, scroll and zoom survive saving, undo and reloading.
- **Unknown is empty, never zero**, and nothing typed is replaced by a suggestion.
- **A saved choice always shows by its name**, also when it is no longer offered.
- **What a screen says is possible comes from the same check that allows it.** A row that cannot be opened does not
  look clickable.
- **Before a change with consequences is saved, show what changes**, old to new.

### Keyboard, phone, motion

- **A visible focus ring** in both themes; field edges, outline buttons and switch tracks reach 3:1.
- **Keys are drawn as keys**, from the list that binds them.
- **Phone**: no sideways scroll at 360 px, touch targets 44 px, nothing that only works on hover. Decide per task
  what a phone does, and keep every page reachable. Check for overlap, not only that the page loads.
- **Motion is short (150 to 300 ms), shows what changed, and stops under `prefers-reduced-motion`.** Move only
  transform and opacity.

### First run and help

- **Help never blocks the work**: one dismissable welcome card, then at most one hint per screen. A tour starts only
  when asked for.
- **An empty app can show itself** with sample data, in one click.
- **Help names only labels that are on the screen.**
- **Before release, walk the first five minutes from a new account**, then watch a few people do one task each.

### Words

- Sentence case, verbs on buttons, one word per thing on every screen and in every state, no exclamation marks, no
  full stop on labels and headings, no spaced long dashes. Say what happens, not how great it is.
- "…" only on a control that opens something asking for more.

## Dark mode & i18n are not optional

- **Both themes are first-class.** The `a11y` Playwright project runs axe against
  light _and_ dark — test both, and use tokens (which flip automatically) rather
  than fixed colors.
- Every user-facing string is an i18n key in **both** `i18n/locales/{en,sr}.json`
  (flat dot-keys), then `pnpm lint:i18n`. No hardcoded copy.

## Rebranding

Everything below is in `layers/ui` — change it once, every app inherits it:

1. Swap the 11 `--color-brand-*` hexes in `layers/ui/app/assets/css/main.css` (use a
   vetted ramp, e.g. Tailwind's) — keep it a dark-ramp hue (see the AA contract) or
   re-tune the overrides.
2. Update the brand-tinted hover glow rgba in `--surface-shadow-hover` to the new
   `-600` color.
3. Swap fonts in `layers/ui/nuxt.config.ts` if desired.
4. Replace the OG default and favicon (`public/favicon.svg`,
   `layers/ui/app/components/AppLogo.vue`).

That's the whole surface. Change tokens, keep the AA contract, test both themes.
