---
name: Layer by Layer
description: Bright cool-sage semiconductor drafting system with tactile graphite-ink frames and pastel silicon layer semantics
colors:
  mint-primary: "#C6E6AB"
  mint-tint: "#ECF7E3"
  mint-deep: "#246828"
  amber-poly: "#FAD885"
  amber-deep: "#9A5804"
  sky-doped: "#BCE0FD"
  sky-ink: "#133A63"
  violet-note-bg: "#F4F1FF"
  violet-note-border: "#B7A8EF"
  violet-note-ink: "#221B4D"
  rose-cutoff: "#FDD6DC"
  sage-canvas: "#EDF3EE"
  sheet-white: "#FFFFFF"
  draft-surface: "#F7FAF8"
  border-line: "#CBD7CE"
  ink-line: "#1C2620"
  ink-primary: "#18211C"
  ink-body: "#25332B"
  ink-muted: "#3A4B41"
  scope-dark-bg: "#0B0F17"
  scope-dark-panel: "#111827"
  scope-dark-border: "#263148"
typography:
  display:
    fontFamily: "Bricolage Grotesque, system-ui, -apple-system, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Bricolage Grotesque, system-ui, -apple-system, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  body:
    fontFamily: "DM Sans, system-ui, -apple-system, sans-serif"
    fontSize: "0.96875rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "0.02em"
rounded:
  control: "9px"
  btn: "11px"
  tile: "12px"
  stage: "14px"
  sheet: "18px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "16px"
  lg: "20px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.mint-primary}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.btn}"
    padding: "12px 16px"
  button-secondary:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.btn}"
    padding: "12px 16px"
  card-sheet:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.sheet}"
    padding: "22px"
  segmented-toggle:
    backgroundColor: "{colors.draft-surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "4px"
  status-badge:
    backgroundColor: "{colors.amber-poly}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
  meter-tile:
    backgroundColor: "{colors.draft-surface}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.tile}"
    padding: "12px 14px"
  mask-toggle:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
---

# Design System: Layer by Layer

## Overview

**Creative North Star: "The Tactile Silicon Drafting Table"**

Layer by Layer is designed like an interactive semiconductor drafting surface rather than a generic SaaS dashboard or dark terminal. Cool sage-tinted drafting space holds crisp pure-white specification sheets, confident graphite-ink outlines, tactile pressable hardware controls, and clean pastel semiconductor layers that make complex chip physics approachable without losing engineering rigor.

Every surface separates reading from manipulation cleanly: narrative prose and probe controls sit inside an ink-framed guide sheet, while live diagrams, isometric cutaways, characteristic curves, and real SkyWater SKY130 inspection viewports command the primary stage. Warm cream/beige monograph surfaces, generic folder-tree sidebars, blurry neon glows, and decorative glassmorphism are explicitly rejected.

**Key Characteristics:**
- Bright cool-sage drafting canvas paired with crisp pure-white ink-bordered cards
- Tactile pressable controls using solid hard-offset shadows that physically depress on click
- Consistent pastel semiconductor material encoding across UI badges, sliders, and 2.5D isometric blocks
- Chip-native instrumentation: IC stack progression rail, mask-layer toggles, corner wafer fiducials, and live characteristic sparklines
- Explicit provenance markers distinguishing Flow Output, Physics Simulation, and Educational Model
- Dark inspection canvas reserved strictly inside ink-framed silicon microscope viewports (GDS/DEF/3D)

## Colors

The palette pairs a cool, low-glare sage-and-graphite neutral foundation with high-contrast pastel semiconductor accents where every hue maps directly to a physical layer or operating regime.

### Primary
- **Channel Mint** (`#C6E6AB`): Primary action buttons, active IC stack progression node, Linear conduction state, and inversion channel highlight. Paired with deep graphite ink (`#18211C`) for >11:1 contrast.
- **Mint Tint** (`#ECF7E3`): Completed lesson steps and highlighted primary telemetry meters.
- **Deep Channel Green** (`#246828`): High-contrast green prose subheads, live I-V characteristic curves, and drain slider accents on white backgrounds.

### Secondary
- **Polysilicon Amber** (`#FAD885`): Polysilicon gate electrode, gate voltage pin callouts, and Saturation or Warning status badges.
- **Field Amber Deep** (`#9A5804`): Gate voltage slider accent and vertical electric-field vectors (`#B86204`).
- **Doped Sky** (`#BCE0FD`): N+ doped Source/Drain wells and ion-implantation indicators, paired with deep cobalt-navy ink (`#133A63`).

### Tertiary
- **Dielectric Note Lavender** (`#F4F1FF` fill / `#B7A8EF` border / `#221B4D` ink): Physics notes and dielectric callout cards.
- **Cutoff Rose** (`#FDD6DC`): Cutoff, blocked-channel, and signoff failure badges paired with primary ink (`#18211C`).

### Neutral
- **Sage Drafting Canvas** (`#EDF3EE`): Outer viewport background across all routes.
- **Sheet White** (`#FFFFFF`): Primary cards, top IC stack rail, and interactive control surfaces.
- **Drafting Stage Tint** (`#F7FAF8`): Recessed SVG canvas interiors, probe racks, and meter tiles.
- **Rule Line** (`#CBD7CE`): Hairline card dividers, recessed borders, and drafting grid dots.
- **Graphite Ink Line** (`#1C2620`): Structural 1.5px-2px card outlines, button borders, hard offset shadows, and isometric SVG strokes.
- **Primary Ink** (`#18211C`), **Prose Ink** (`#25332B`), and **Muted Ink** (`#3A4B41`): Text hierarchy meeting WCAG AA (>= 4.5:1) on every light surface.
- **Microscope Dark Pair** (`#0B0F17` canvas / `#111827` panel / `#263148` border): Reserved exclusively for framed 2D/3D real-silicon GDS/DEF layout viewers (`SiliconViewport2D`, `SiliconViewport3D`).

### Semiconductor 3-Face Isometric Material Ramps
Every 3D-projected isometric block uses three tonal faces (`top` +Z lightest, `front` +Y cutaway midtone, `right` +X depth shaded) with `#1C2620` ink outlines, defined in `src/design-system/tokens.ts` (`SILICON_MATERIALS`):
- **P-Type Substrate:** top `#EFF4F0`, front `#DCE5DE`, right `#C6D4CA`
- **N+ Source/Drain:** top `#C4E3FD`, front `#9ACBF9`, right `#74B4F2`
- **P+ Well:** top `#FDE4E8`, front `#F9C3CC`, right `#EE9FAC`
- **Inversion Channel:** top `#8BD987`, front `#5BB85D`, right `#3E9942`
- **SiO2 Gate Oxide (0.78 opacity):** top `#E0F2FE`, front `#BAE6FD`, right `#7DD3FC`
- **Polysilicon Gate:** top `#FDE7A9`, front `#F8CE6E`, right `#E2AC3E`
- **Metal Contacts / M1:** top `#E2E8F0`, front `#CBD5E1`, right `#94A3B8`
- **Upper Metal / M2:** top `#DDD6FE`, front `#C4B5FD`, right `#A78BFA`

### Named Rules
**The Semiconductor Color Rule.** Never use pastel accents arbitrarily for decoration: mint means active/conducting/pass, amber means gate/field/saturation/warn, sky means doped silicon/oxide, lavender means physics notes, and rose means cutoff/blocked/fail.
**The Single-Source Token Rule.** All color values live in `src/design-system/tokens.css` (CSS variables + Tailwind v4 `@theme`) and `src/design-system/tokens.ts` (TypeScript constants). Never hardcode inline hex literals in new JSX or SVG components.

## Typography

**Display Font:** Bricolage Grotesque (fallback: `system-ui, -apple-system, sans-serif`)  
**Body Font:** DM Sans (fallback: `system-ui, -apple-system, sans-serif`)  
**Label/Mono Font:** JetBrains Mono (fallback: `ui-monospace, SFMono-Regular, Menlo, monospace`). Ligatures are switched off inside `code`, `pre`, and `kbd`, so file excerpts and commands show every character as typed (`<=` stays two characters).

**Character:** Expressive geometric warmth in headings (`Bricolage Grotesque`), effortless legibility in explanatory prose (`DM Sans`), and crisp hardware-instrument precision in pins, voltages, buttons, and specs (`JetBrains Mono`).

### Hierarchy
- **Display** (800, `30px` / `1.875rem`, line-height `1.1`, tracking `-0.025em`): Page titles, step titles, and brand wordmark.
- **Headline** (700, `22px` / `1.375rem`, line-height `1.2`, tracking `-0.02em`): Major section headers and chapter sub-sections.
- **Body** (400-500, `15.5px-16px`, line-height `1.6`, max measure `64ch`): Explanatory prose and callout body text.
- **Label / Instrument** (600-700, `12px-13px`, line-height `1.35`, `tabular-nums`): Navigation stack nodes, tactile buttons, voltage readouts, meter keys, mask toggles, and SVG terminal annotations.

### Named Rules
**The 12px Floor Rule.** Never render UI labels, buttons, badges, or telemetry below `12px` (`11.5px` absolute minimum inside scaled SVG viewBoxes).
**The Local Font Bundle Rule.** Bundle `@fontsource/bricolage-grotesque`, `@fontsource/dm-sans`, and `@fontsource/jetbrains-mono` inside `package.json` when wiring into the Vite app so typography never depends on external CDNs.

## Layout

Three layout archetypes cover the entire application, bounded to `max-width: 1420px` with `18px-20px` outer padding and consistent `16px-18px` inter-panel gaps.

- **Two-Column Interactive Lesson Grid:** Top header bar (`max-width: 1420px`) carrying the wafer brand mark, centered IC Stack Progression Rail, and provenance pill. Below it, a 2-column grid (`400px minmax(0, 1fr)`, collapsing to `1fr` below `1060px`) pairing the left narrative + live bias/mask probe sheet with the dominant right drafting stage, 4-slot instrument meter strip (`3` meters + `1` live characteristic sparkline), and horizontal step quick-jump bar.
- **Single-Column Topic Page:** Every course page uses one shell (`TopicShell`, `max-width: 1420px`): a page rail, the page title, an optional lead, then one question answered by one full-width interactive `LabFrame` sheet (light `#F7FAF8` drafting interior or dark `#0B0F17` silicon microscope interior), an optional self-check sheet, and previous / next links that continue across topic boundaries. The first page of a signoff topic also carries the structured specification table (`DomainDossier`).
- **Home:** Hero, a start or continue link, and the course index (parts, their topics with an icon tile each, and page links). The home page carries no lab content; orientation and reference material live on their own pages.

### Project File Conventions
All shared tokens, primitives, and isometric geometry math live in `src/design-system/`:
- `src/design-system/tokens.css`: Canonical `--ds-*` custom properties and Tailwind v4 `@theme` bindings (`bg-ds-*`, `text-ds-*`, `border-ds-*`, `font-ds-*`).
- `src/design-system/tokens.ts`: Strictly typed TS constants (`SURFACES`, `INK`, `ACCENTS`, `SCOPE_DARK`, `STATUS_BADGES`, `SILICON_MATERIALS`, `TYPOGRAPHY`, `LAYOUT`, `RADII`, `SHADOWS`).
- `src/design-system/primitives.css`: Scoped `.ds-*` surface, tactile button, segmented toggle, meter, badge, and mask-toggle primitives.
- `src/design-system/isometric.ts`: Reusable 3/4 cutaway projection helpers (`projectIso`, `buildIsoBoxFaces`, `formatSvgPoints`, `frontWallTiltDeg`).
- `src/design-system/index.ts`: Barrel export for TypeScript code.

Shared course-page building blocks live in `src/components/course/`:
- `prose.tsx`: `PROSE`, `SectionHeading`, `LoadingNote`, and `Meter` for page text and lab readouts.
- `FileAnatomy.tsx`: "The files". A verbatim file excerpt with real line numbers, cut by a bake script, where each part is selectable and explained beside it with the tool that reads it. Omitted lines are always counted and shown.
- `TopicIcon.tsx`: the topic id to icon map and the `TopicIcon` component. Every new topic adds one entry.
- `useLoaded.ts`: the hook every topic uses to fetch its baked JSON once and expose `{ data, error }`.
- `TopicElements.tsx`: `DependsOnThis` (a three-column table: downstream step, what it reads, when it must rerun), `WordsYoullHear` (term, how it is said, meaning), and `RunItYourself` (a collapsed, optional box of exact commands for the open-source tools, each tested before it ships).

## Elevation & Depth

Depth is strictly **tactile and structural** using solid hard-offset shadows and crisp ink strokes rather than diffuse drop shadows or dark-mode glow halos. Surfaces sit cleanly stacked like layered cardstock and hardware keycaps on a drafting mat.

### Shadow Vocabulary
- **Sheet Elevation** (`box-shadow: 0 4px 0 #D2DDD4`): Applied to primary white 1.5px ink-bordered workbench cards (`.ds-sheet`).
- **Primary Tactile Button** (`box-shadow: 0 3px 0 #1C2620`, active: `transform: translateY(2px); box-shadow: 0 1px 0 #1C2620`): Applied to primary and secondary step/action buttons (`.ds-btn`).
- **Compact Control / Active Chip** (`box-shadow: 0 2px 0 #1C2620`, active: `transform: translateY(2px); box-shadow: none`): Applied to toolbar actions, active IC stack rail nodes, and active chapter tabs.
- **Flat Recessed Interior** (`box-shadow: none`): Drafting stages, probe racks, meter tiles, and callout boxes stay completely flat inside their parent sheet.

### Named Rules
**The Hard-Offset Rule.** Never use blurred colored glow shadows on light or dark surfaces. Depth comes strictly from solid 1.5px-2px borders and crisp zero-blur vertical offsets.

## Shapes

Form language balances soft geometric approachability on outer containers with crisp architectural rigor inside silicon diagrams:
- **Outer Sheets:** Generous rounded corners (`18px` radius) with `1.5px solid #1C2620` stroke.
- **Stages & Racks:** Slightly tighter nested radius (`14px`) with `1.5px solid #CBD7CE` stroke and corner `+` wafer alignment fiducial marks inside SVG drafting areas.
- **Meters & Callouts:** `12px` radius with uniform `1.5px` border all around (no thick colored left accent stripes).
- **Controls & Pills:** `11px` buttons, `9px` compact controls, `8px` status badges, and `999px` full pills for provenance chips and diagram sky callouts.
- **Isometric Cutaway Geometry:** Projected via `projectIso(x, y, z)` (`ux = 36, uy = 7.5, vx = -22, vy = 17.5, zy = -31`), rendered in exact back-to-front painter's order with recessed regions flush against the front cutaway wall (`y = yMax`) and terminal callout pills isolated in a clear sky zone above the die.

## Components

Every component is defined in `src/design-system/primitives.css` and documented as a standalone snippet in `.impeccable/design.json`.

### Buttons
- **Shape:** Softly rounded hardware keycap (`11px` radius for standard, `9px` for compact toolbar buttons) with `1.5px solid #1C2620` border.
- **Primary (`.ds-btn.ds-btn-primary`):** Channel Mint (`#C6E6AB`) fill, primary ink (`#18211C`), `12px 16px` padding, `13px` bold `JetBrains Mono`, `0 3px 0 #1C2620` shadow.
- **Secondary (`.ds-btn`):** Pure white (`#FFFFFF`) fill, same ink border and press physics (`translateY(2px)` on active, `0.45` opacity when disabled).
- **Compact Toolbar (`.ds-btn.ds-btn-compact`):** `9px 14px` padding, `12px` mono, `0 2px 0 #1C2620` shadow.

### Cards / Containers
- **Primary Sheet (`.ds-sheet`):** `18px` radius, `#FFFFFF` fill, `1.5px solid #1C2620`, `0 4px 0 #D2DDD4` shadow, `20px-22px` internal padding.
- **Drafting Stage (`.ds-draft-stage`):** `14px` radius, `#F7FAF8` fill, `1.5px solid #CBD7CE`, `12px` padding, dot grid (`#C9D7CD`) and corner `+` fiducials.
- **Physics Note (`.ds-note`):** `12px` radius, `#F4F1FF` fill, uniform `1.5px solid #B7A8EF` border, `#221B4D` ink, `14px 16px` padding.
- **Metric Tile (`.ds-meter`):** `12px` radius, `#F7FAF8` fill (`#ECF7E3` with `#7BB569` border when highlighted via `.ds-meter-highlight`), `12px 14px` padding, `JetBrains Mono` with `tabular-nums`.

### Segmented View Toggle
- **Container (`.ds-segmented`):** `#F7FAF8` track, `1.5px solid #1C2620` border, `10px` radius, `4px` inner padding.
- **Active Item:** Solid `#18211C` fill with `#FFFFFF` text (`8px 14px` padding, `7px` radius); inactive items use `#3A4B41` ink on transparent background.

### Chips, Badges & Mask Layer Toggles
- **Status / Regime Badge (`.ds-badge`):** `8px` radius, `1.5px solid #1C2620`, `8px 12px` padding, `12px` bold mono, semantic pastel fill (`#FDD6DC` cutoff/fail, `#C6E6AB` linear/pass, `#FAD885` saturation/warn).
- **Mask Layer Toggle (`.ds-mask-toggle`):** `8px` radius, `8px 12px` padding, `#FFFFFF` fill with `9px` ink-bordered color swatch dot; `#1C2620` border when active, `#CBD7CE` border and `#3A4B41` ink when peeled off.

### Navigation
- **IC Stack Progression Rail:** Horizontal pill strip inside `#FFFFFF` container (`1.5px solid #CBD7CE`, `12px` radius, `8px 10px` padding) stepping through chip abstraction layers (`01 Transistor / 02 CMOS Gate / 03 Standard Cell / 04 Metal Stack / 05 Timing Signoff`). Active node uses Channel Mint (`#C6E6AB`), `1.5px solid #1C2620`, and `0 2px 0 #1C2620` elevation.
- **Page Rail:** The same pill strip at the top of every course page, labelled `Part / Topic` and listing that topic's pages. It is the only in-page navigation; there is no sidebar.
- **Topics Menu:** Two-level panel opened from the top bar. A left rail lists the parts and switches on click only, never on hover. The right side lists every topic of the selected part with its icon and its pages as direct links (or what a planned topic will cover), so any page is two clicks away.
- **Topic Icons:** Each topic has one Tabler outline icon (MIT), mapped by topic id in `src/components/course/TopicIcon.tsx` and drawn at stroke `1.9` in `currentColor`. It appears in two places only: at `20px` before the topic title in the Topics menu, and at `24px` inside a `44px` tile (`12px` radius) in the home page index. Ready topics use an ink-bordered Mint Tint tile; planned topics use a dashed `#CBD7CE` border on the draft fill with muted ink. Icons are decorative (`aria-hidden`), never the only label, and never tinted by part.

## Do's and Don'ts

### Do:
- **Do** use semantic Tailwind tokens (`bg-ds-canvas`, `bg-ds-sheet`, `border-ds-ink-line`, `bg-ds-mint`) or TypeScript constants from `src/design-system` for every new component and SVG.
- **Do** maintain at least `8px 12px` padding inside every bordered or filled pill, chip, button, and tile, and never drop UI text below `12px`.
- **Do** pair every 2.5D isometric cutaway diagram with a `Front Cross-Section` view toggle and interactive mask-layer visibility toggles, using `projectIso` from `src/design-system/isometric.ts` in strict painter's depth order.
- **Do** keep dark silicon layout viewports (`#0B0F17`) neatly framed inside a crisp `1.5px solid #1C2620` white card rather than turning whole pages dark.
- **Do** label provenance explicitly (`Flow Output`, `Physics Simulation`, or `Educational Model`) on every interactive panel.

### Don't:
- **Don't** use warm cream or beige page backgrounds (`#FAF9F6`, `#F3F1EC`) in revamped or new views; always use cool sage (`#EDF3EE`), pure white (`#FFFFFF`), and `#F7FAF8`.
- **Don't** add thick colored left accent stripes ("side-tab" borders) on callout cards; use uniform `1.5px` borders all around.
- **Don't** place tiny uppercase eyebrow pills directly above `<h1>`, or skip heading hierarchy levels (`h1 -> h3`).
- **Don't** use blurred colored glow shadows or generic SaaS course chrome (folder-tree sidebars, search boxes, gamified checklists).
- **Don't** use em dashes (Unicode U+2014) anywhere in copy, labels, documentation, or code comments.
