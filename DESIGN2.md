
**Direction:** Editorial Tech Wrapped. A premium annual report for sellers, not an ordinary dashboard.

**Principles:** hierarchy over decoration, numbers first, neutral background, green only for achievement and activity, lots of space.

## Tokens (`styles/tokens.css`)

```css
:root {
  --ivory: #F7F7F3;  --white: #FFFFFF;  --ink: #171918;
  --green: #168344;  --mint: #D0EBDD;   --grey: #E5E2D9;
  --blue: #347FC1;   --blue-dark: #34789D;
  --yellow: #F1DE56; --amber: #B87919;

  --radius-lg: 28px; --radius-md: 20px;
  --border: 1px solid var(--grey);
  --shadow: 0 12px 32px rgb(23 25 24 / 0.06);
  --gap: 20px;

  --font-head: 'Space Grotesk', Inter, system-ui, sans-serif;
  --font-mono: 'IBM Plex Mono', 'JetBrains Mono', monospace;
}
```

Dark cards use `--ink` background with `--white` or `--ivory` text. Load `Space Grotesk` and `IBM Plex Mono` via Google Fonts (or `@fontsource` if approved per `brain.md`). Currency is formatted in INR (`₹`, Indian digit grouping) from integer paise.

## Background

Ivory, a 20px micro-dot grid and very faint paper grain.

```css
body {
  background-color: var(--ivory);
  background-image: radial-gradient(rgb(23 25 24 / 0.07) 1px, transparent 1px);
  background-size: 20px 20px;
}
body::after {
  content: ""; position: fixed; inset: 0; pointer-events: none; opacity: 0.04;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.9'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E");
}
```

The radial gradient only draws the dots. There are no decorative gradients.

## Type

| Role | Font | Size / weight |
| --- | --- | --- |
| Key number | Space Grotesk | clamp(3rem, 9vw, 7rem) / 700, tabular figures |
| Headline | Space Grotesk | clamp(2rem, 5vw, 4rem) / 700 |
| Card title | Space Grotesk | 1.25rem / 600 |
| Body | Space Grotesk | 1rem / 400 |
| Section label | IBM Plex Mono | 0.75rem, uppercase, spacing 0.12em |
| Metadata, handles | IBM Plex Mono | 0.8125rem |

## Layout

12-column bento grid, max width 1200px, one column under 640px. Card padding 28px.

```
VENDOR DASHBOARD
(avatar) @handle                               {YEAR} IN REVIEW
Your year at the stall.

┌──────────────────────────────┬──────────────────┐
│ REVENUE (dark card)          │ ORDERS           │
│ ₹ 4,82,300                   │ 318              │
├───────────────┬──────────────┼──────────────────┤
│ UNITS (mint)  │ LOW STOCK    │ HELD NOW         │
│               │ (yellow)     │                  │
├───────────────┴──────────────┴──────────────────┤
│ DAILY ORDERS — heatmap                          │
├─────────────────────────────────────────────────┤
│ REVENUE BY PRODUCT — segmented bar + legend     │
└─────────────────────────────────────────────────┘
                                         kiri · {year}
```

The numbers above are placeholders. The app shows real data only.

## Pages

| Page | Focus |
| --- | --- |
| Auth (login, register) | Minimal centered card, role selection (`buyer` / `vendor` only) |
| Marketplace | Large headline, store cards, product grid |
| Storefront | Vendor identity (avatar, name, @handle), then products |
| Cart and checkout | Items grouped by store, countdown for the hold |
| Mock payment & order status | Order summary, hold countdown, "Pay" / "Fail" / "Send webhook twice" demo controls, and `paid` / `failed` / `expired` / `refund_required` states |
| Vendor dashboard | Layout above, then inventory and orders tables |
| Admin dashboard | Platform totals, store approval list, revenue by store |

## Components

- **StatCard:** label, huge number, one line of context. Variants: white, dark, mint, yellow.
- **SegmentBar:** 12px rounded bar, at most 5 segments (green, blue, yellow, dark blue, amber), legend with values.
- **Heatmap:** 12px square cells, 3px gap. Levels: `#E5E2D9`, `#D0EBDD`, `#8CCBA6`, `#4BA774`, `#168344`. Each cell has a text label such as "12 Mar: 4 orders". Wrap in a horizontal scroll container on mobile so a full year does not overflow `375px` viewports.
- **Table:** thin borders, monospace IDs, right-aligned amounts.
- **Button:** ink fill for the main action, outline for others.

## States

- Empty: say what to do next, such as "Add your first product".
- Loading: flat grey blocks in the card's shape.
- Error: what happened and how to fix it, such as "Only 2 left. Lower the quantity."

## Accessibility

- Ink text is safe on ivory, white, mint, yellow and grey.
- Dark cards (`--ink` background) use `--white` or `--ivory` text (>15:1 contrast).
- Green text reaches 4.8:1 on white but 4.48:1 on ivory, so use small green text only inside white cards.
- Blue `#347FC1` and amber are for shapes and large text, not small text.
- Never use colour alone: pair it with a label or number.
- Visible focus rings, and respect reduced motion.

## Avoid

Glassmorphism, neon or "AI" styling, extra icons, heavy shadows and clutter.
