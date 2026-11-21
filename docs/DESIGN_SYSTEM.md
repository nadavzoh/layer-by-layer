# Layer by Layer - Design System ("Cleanroom Monograph")

## Aesthetic Direction

Light-first Technical Editorial paired with Dark Silicon Viewports.

- **Reading surfaces** take inspiration from Distill, Bartosz Ciechanowski, and fine scientific monographs: warm alabaster ground, high-contrast ink, generous whitespace, calm editorial hierarchy, zero SaaS-dashboard clutter.
- **Interactive Silicon Viewports** (2D Canvas/WebGL layout, 3D Three.js extruded metal stack, IR-drop heat maps) sit inside crisp deep-obsidian framed canvases with subtle micron coordinate grids and floating dark HUD controls so luminous semiconductor metal layers read like a modern EDA workstation.
- **No em dashes**: Use plain hyphens (`-`), colons, commas, or parentheses across all copy and code comments.

## Surface & Ink Tokens

| Token | Hex | Role |
| --- | --- | --- |
| `--bg-paper` | `#FAF9F6` | Primary warm alabaster reading ground |
| `--bg-surface` | `#FFFFFF` | Elevated cards, dossier strips, lab chrome |
| `--bg-subtle` | `#F3F1EC` | Recessed code blocks, table headers, tabs |
| `--border-hairline` | `#E5E2DC` | Structural hairlines and card rules |
| `--border-strong` | `#CFCBC2` | Interactive control borders and active frames |
| `--ink-primary` | `#17191C` | Headlines, body prose, primary values |
| `--ink-secondary` | `#525866` | Captions, metadata, axis labels |
| `--ink-muted` | `#7A8190` | Disabled states, subtle annotations |
| `--accent-cobalt` | `#1D5BFF` | Links, active controls, highlighted signal path |
| `--accent-cobalt-soft` | `#EDF2FF` | Tinted selection chips and focus rings |

## Semantic Signoff Status Tokens

Reserved strictly for verification verdicts (never decorative):

| Token | Hex | Soft Surface | Meaning |
| --- | --- | --- | --- |
| `--status-pass` | `#15803D` | `#ECFDF3` | Positive slack, DRC clean, LVS matched, equivalent |
| `--status-warn` | `#B45309` | `#FFFBEB` | Marginal slack, near-limit current density, high coupling |
| `--status-fail` | `#DC2626` | `#FEF2F2` | Timing violation, DRC/LVS error, equivalence counterexample |

## Dark Silicon Viewport & SKY130 Layer Palette

| Layer / Token | Hex | Notes |
| --- | --- | --- |
| `--silicon-bg` | `#0B0F17` | Deep obsidian substrate |
| `--silicon-grid` | `#1A2233` | Subtle micron gridlines |
| `--silicon-hud` | `rgba(15, 22, 36, 0.88)` | Floating HUD panels with `#27324A` hairline border |
| `poly` (66/20) | `#A78BFA` | Polysilicon transistor gates |
| `li1` (67/20) | `#F59E0B` | Local interconnect |
| `met1` (68/20) | `#38BDF8` | Metal 1 (horizontal/cell routing) |
| `met2` (69/20) | `#FB7185` | Metal 2 (vertical routing) |
| `met3` (70/20) | `#34D399` | Metal 3 |
| `met4` (71/20) | `#E879F9` | Metal 4 (power/clock straps) |
| `met5` (72/20) | `#FACC15` | Metal 5 (top-level power distribution) |
| `vias` (mcon/via..via4) | `#E2E8F0` | Vertical layer interconnects |
| `cell-outline` | `#334155` | Standard cell boundary frames |

## Typography

- **Display & Chapter Headings**: `Source Serif 4`, Georgia, serif - calm editorial authority, tight display tracking (`-0.02em`).
- **UI & Body Prose**: `IBM Plex Sans`, system-ui, sans-serif - `16.5px` base reading size, `1.65` line height, `66ch` max prose measure.
- **Technical Data & Code**: `JetBrains Mono`, ui-monospace, monospace - `font-variant-numeric: tabular-nums` on every timing slack, coordinate, capacitance, voltage, and file snippet.

## Layout Grammar

- **Top Navigation Bar**: Sticky `56px` hairline bar with Brand Home (`Layer by Layer`), **Chapter Switcher** dropdown (lifecycle order + local completion dots), direct link to **Silicon Explorer**, **Glossary** drawer trigger, and **Licenses** link.
- **Reading Column**: Centered `740px` prose column (`max-w-[68ch]`) for explanations.
- **Full-Bleed Interactive Lab Frames**: Break out to `1240px` (`max-w-7xl`) with a crisp frame header showing title, specimen selector (when applicable), and **Data Provenance Badge** (`Flow Output` | `Physics Simulation` | `Educational Model`) with tooltip citing the exact tool or model.
- **Domain Dossier Strip**: Consistent 5-field structured summary at the top of every Signoff / Extraction chapter:
  1. Question It Answers
  2. Where It Sits in the Flow
  3. Inputs, Outputs & File Formats
  4. Tool Category (Open-Source & Well-Known Industry Categories)
  5. What Real Results Look Like
- **Check-Yourself Challenge**: Interactive end-of-chapter verification card with instant plain-English explanation and local completion persistence in `localStorage`.
