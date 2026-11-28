# DESIGN.md: visual and interaction design

SmartStock must not look like a generated dashboard. No gradient hero, no row of identical rounded cards with big numbers,
no purple-blue accent, no default Material look. Its look comes from the place it is used: a Malaysian restaurant kitchen
and storeroom, with wet hands, bright light, a phone in one hand and a tired person who needs the right answer in three taps.

## 1. Who and where

- Kak Aini counts the chiller every morning, Arif logs usage during service, Mr. Tan approves orders from home.
- Environment: steel prep tables, wall tile, enamel plates, marker pen on masking tape, thermal receipts, carbon-copy delivery orders.
- Primary job of every screen: show what needs doing and let it be done fast. The app is a work queue, not a report.

## 2. Principles

1. Color means status and nothing else. Most of the interface is ink on tile. Red, yellow, green appear only when something is out, low or fine.
2. Show quantity as a level, not just a number. One signature element (the level gauge) carries the identity. Everything around it stays quiet.
3. Order by urgency, not by data type. The home screen is today's to-do list, not a KPI board.
4. Big, plain, forgiving. 52px touch targets, no swipe-only actions, confirmation only where a mistake is costly.
5. Plain words in sentence case. No decoration in the copy.
6. Motion only to show what changed after a person's action. No entrance animations, no hover lifts.

## 3. Palette (named for what they are)

| Name | Hex | Use |
|---|---|---|
| Tile | #E8EDEC | App background (cool pale wall tile) |
| Paper | #FBFCFB | Sheets, dialogs, inputs, PO detail |
| Ballpoint | #162B4D | Text, primary buttons, rules, icons (blue-black pen ink) |
| Ballpoint soft | #4B5A70 | Secondary text, captions |
| Cili | #C8281E | Out of stock, errors, destructive actions |
| Kunyit | #F0B400 | Low stock, warnings; used as a fill with Ballpoint text, never as text color |
| Pandan | #2F7D4F | Stock is fine, success |
| Rule | rgba(22,43,77,0.14) | Dividers and borders |

Contrast checked for AA: Ballpoint on Tile and Paper, white on Ballpoint, white on Cili, white on Pandan, Ballpoint on Kunyit.
Do not introduce other accent colors. No gradients, no tinted shadows, no glass effects.

## 4. Typography

- Headings and numbers: Barlow Condensed (600, 700). It reads like kitchen tickets and road signs: narrow, sturdy, legible at a glance.
- Text and UI: Source Sans 3 (400, 600). Humanist, comfortable for long lists, full Latin coverage for Malay.
- Self-host with @fontsource/barlow-condensed and @fontsource/source-sans-3. Provide fallbacks (system-ui, Arial Narrow / sans-serif).
- Scale (phone / desktop): h1 32/36, h2 24/28, h3 20/22 in Barlow Condensed; body 17/16 in Source Sans 3, line-height 1.45;
  caption 14. Quantities in lists are Barlow Condensed 600 at 28 so numbers are the first thing the eye lands on.
- Always `font-variant-numeric: tabular-nums` so columns of quantities and prices line up.
- Sentence case everywhere. No ALL CAPS labels, no letter-spacing tricks, no accenting one word of a heading in another style.
- Line length for paragraphs under 70 characters. Left aligned. Never justified, never centered except empty states.

## 5. Shape, depth, spacing

- 8px base grid. Page gutters: 16px phone, 32px desktop. Max content width 1100px, left aligned (not floating in the center).
- Radius by role, not one value for everything: rows 0, inputs and buttons 6px, dialogs 12px, phone bottom sheets 16px on top corners only.
- No shadows on content. Separation comes from background steps (Tile vs Paper) and 1px Rule lines.
  A single shadow is allowed on dialogs and bottom sheets so they read as above the page.
- Section headings sit on a 2px Ballpoint rule (like a ledger heading). Rows are separated by 1px Rule lines.
- Do not wrap everything in cards. Use rows, lists and plain sections. Use a bordered Paper panel only for forms and the PO sheet.

## 6. The signature: level gauge

A horizontal gauge that shows how much is on the shelf compared with when to reorder. It replaces status chips as the main stock signal.

```
Chicken / Ayam                              30 kg
[#########################|....:::::::.......]   Low. Reorder at 37 kg
                          ^ reorder notch        hatched = 50 kg on order
```

Spec:
- Track: Rule color, 12px tall (10px on desktop), square ends. Scale runs from 0 to target level (or 1.5 x reorder point if no target).
- Fill = current quantity. Color: Pandan above the reorder point, Kunyit between safety stock and reorder point, Cili below safety stock or zero.
- Reorder notch: 2px Ballpoint vertical line crossing the track, 4px taller than the track on both sides. Safety stock notch: same but 1px.
- On-order quantity: diagonal-hatched segment continuing after the fill (Ballpoint at 35% on Paper). It shows incoming stock so nobody orders twice.
- Beside it, always words: "Fine", "Low", "Out". Never rely on color alone. Under it, if perishable and expiring within 3 days: "Expires in 2 days" with a 2px Kunyit underline.
- Accessibility: `role="meter"` with aria-valuemin, aria-valuenow, aria-valuemax and an aria-label that says the quantity, unit and state.
- Motion: after a stock entry is saved, the fill animates from the old level to the new one over 250ms. This is the only decorative motion in the app.
- Build as one React component `LevelGauge` plus `StockStateText`. Pure SVG or a div with CSS variables; no chart library.

## 7. Layout concept

Phone: top bar (page title left, language switch, account right) on Paper with a 1px bottom rule. Bottom navigation with always-visible text labels:
Today, Stock, Items, Orders, More. Staff sees Today, Stock, Items, History.
Desktop: a left rail of plain text links (no icon-only rail), content left aligned beside it.
Icons: one set (Phosphor Icons, regular weight, 1.75 stroke), used only for navigation and states, always with text.

### Screens

**Today (Manager and Owner).** A work queue in four plain sections, each hidden when empty:
1. Order today: items below their reorder point, each with its gauge, the suggested quantity and supplier. Row action "Add to order".
2. Use first: perishables expiring within 3 days.
3. Waiting on you: purchase orders to approve (Owner), deliveries due today.
4. Then one sentence of facts, not tiles: "Stock on hand is worth RM 45,300. Waste so far this month: RM 612."
Charts live in Reports, not here.

**Today (Staff).** Three full-width plain buttons: Record usage, Record waste, Receive delivery. Below: your last five entries.

**Items.** A ledger list sorted by urgency by default (out, low, fine). Each row: name in English with Malay name below in muted text,
quantity in Barlow Condensed on the right, gauge underneath the full row width. Search field on top accepts SKU, English or Malay names.
Filters as a single row of plain text toggles (All, Low, Expiring). Add and edit use a full page on phone, a side sheet on desktop.

**Stock entry.** One screen, three tabs (Usage, Waste, Receive). Search item, big quantity field with minus and plus, Save.
Waste adds reason choices as large radio rows (Spoiled, Expired, Prep loss, Dropped, Other). Receive asks for expiry date only for perishables.
After saving, the same screen shows the result in place: "Chicken: 30 kg to 25 kg" with the gauge animating, and two buttons:
Record another (keeps the item) and Done. Stock count (Manager) shows system quantity, asks for the counted quantity and reason,
and states the difference before confirming: "This will reduce Chicken by 2 kg."

**Reorder.** Items grouped under their supplier name with a subtotal per supplier. Checkboxes on rows.
A sticky bottom bar states the result in words: "3 items from Kumar Foods, RM 595.00" with the button Create order.
Items with too little usage data appear in a separate group, "Not enough data yet", with the reason.

**Purchase order.** Laid out like the printed chit it becomes: Paper panel, dashed top and bottom rules, supplier and dates at the top,
table of lines with tabular numbers, total at the bottom right. Status shown as a plain written history ("Created by Aisha 12/11, sent 13/11"),
not a stepper graphic. Actions at the bottom, only the ones allowed for that status and role.

**Reports.** One chart per report, drawn in Ballpoint with Kunyit or Cili only to mark the thing being discussed. Always a table underneath.
No donut charts. Date range picker as two plain date fields.

**Login.** Left aligned on Tile, wordmark "SmartStock" in Barlow Condensed 700, one sentence ("Sign in to check stock"), two fields, one button.
No illustration, no stock photo, no feature list.

## 8. Components (rules)

- Buttons: primary = Ballpoint fill, white text, 52px high, 6px radius; secondary = 1.5px Ballpoint outline; destructive = Cili fill.
  One primary button per screen. Text only, no arrows or icons inside buttons. Disabled while saving, with a spinner replacing the label.
- Inputs: Paper fill, 1.5px Ballpoint-soft border, 56px high, label always visible above (not floating). Error: Cili border plus message below.
- Quantity field: decimal keypad, unit shown as suffix inside the field, minus/plus steppers 52px.
- Lists and rows: no cards, no hover lift. Pressed state darkens the row slightly. Rows are fully tappable.
- Dialogs: only for confirming costly actions (count adjustment, cancel order, deactivate user) and quick forms on desktop.
- Feedback: confirmations appear in place (see Stock entry). Use a snackbar only when the page changes after the action.
- Avatars: none. Show the person's name as text.
- Loading: simple placeholder rows in Rule color, no shimmer. Empty states: one plain sentence and one button.

## 9. Voice and copy

Write for a busy kitchen. Say what happened and what to do. No apologies, no jokes, no exclamation marks. Same word for the same thing everywhere.

| Situation | English | Bahasa Malaysia |
|---|---|---|
| Save usage | Save usage | Simpan penggunaan |
| Saved | Saved. Chicken is now 25 kg. | Disimpan. Ayam kini 25 kg. |
| Not enough stock | Only 4 kg left. Lower the amount, or do a stock count if the shelf says otherwise. | Hanya 4 kg tinggal. Kurangkan jumlah, atau buat kiraan stok jika rak berbeza. |
| Empty orders | No orders yet. Orders you create will appear here. | Tiada pesanan lagi. Pesanan yang anda buat akan dipaparkan di sini. |
| Needs data | Not enough usage data yet. Record usage for 7 days to get a suggestion. | Data penggunaan belum cukup. Rekod penggunaan selama 7 hari untuk dapatkan cadangan. |
| Sign-in failed | Email or password is wrong. | E-mel atau kata laluan salah. |

Buttons name the action and the success message repeats it ("Send order" then "Order sent"). Have a Malay speaker review all ms.json text before the user test.
Demo and seed data use real local names: ayam, ikan bilis, santan, cili kering, beras, telur, minyak masak, kotak makan, sabun tangan; suppliers like a local wet-market wholesaler.
Never ship placeholder text, "John Doe", lorem ipsum or sample photos.

## 10. Purchase order PDF and WhatsApp

PDF (jsPDF + autotable), A4, black on white, built like a delivery order: restaurant name top left, "Purchase order" and number top right,
dashed rule, supplier block, table (item in English and Malay, quantity, unit, unit price RM, line total RM), total, notes,
"Prepared by <name>" and a signature line. Source Sans 3 if embedded, otherwise Helvetica. Tabular numerals right aligned.
WhatsApp text: restaurant name, PO number, delivery date, one line per item ("Chicken 50 kg"), "Please confirm." Nothing else.

## 11. Implementation notes (MUI)

MUI is a toolkit, not the look. Override the theme so nothing reads as default Material:

```ts
import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    primary: { main: '#162B4D', contrastText: '#FFFFFF' },
    error: { main: '#C8281E' },
    warning: { main: '#F0B400', contrastText: '#162B4D' },
    success: { main: '#2F7D4F' },
    background: { default: '#E8EDEC', paper: '#FBFCFB' },
    text: { primary: '#162B4D', secondary: '#4B5A70' },
    divider: 'rgba(22,43,77,0.14)',
  },
  shape: { borderRadius: 6 },
  typography: {
    fontFamily: '"Source Sans 3", system-ui, sans-serif',
    h1: { fontFamily: '"Barlow Condensed", "Arial Narrow", sans-serif', fontWeight: 600, fontSize: '2rem', lineHeight: 1.12 },
    h2: { fontFamily: '"Barlow Condensed", "Arial Narrow", sans-serif', fontWeight: 600, fontSize: '1.5rem', lineHeight: 1.17 },
    h3: { fontFamily: '"Barlow Condensed", "Arial Narrow", sans-serif', fontWeight: 600, fontSize: '1.25rem', lineHeight: 1.2 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { minHeight: 52 } } },
    MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiAppBar: { defaultProps: { elevation: 0, color: 'inherit' } },
    MuiOutlinedInput: { styleOverrides: { root: { minHeight: 56, backgroundColor: '#FBFCFB' } } },
  },
});
```
Also: set `theme.shadows` to 'none' except the dialog entries; global CSS `font-variant-numeric: tabular-nums` on numbers;
avoid MUI Card, Chip and Fab; build Row, Section, LevelGauge and StockStateText as small own components; set `<html lang>` from the active language.

## 12. Review checklist (reject the screen if any answer is yes)

- Does it use a gradient, glass effect, or a purple/blue accent?
- Is there a row of identical rounded cards with a big number and an icon?
- Is there a tracked-out ALL CAPS label above a heading, or a spaced em dash label, or an arrow in a button?
- Does anything fade or slide in on page load or lift on hover?
- Is color used for decoration rather than status?
- Could this screen belong to any other app after a find-and-replace of the name?
- Is any text placeholder, vague ("Something went wrong") or written in a cheerful marketing voice?
- Is any control smaller than 52px on phone, or is information shown only by color?

Quality floor: works at 360px wide without horizontal scroll, readable in bright light, visible keyboard focus (2px Ballpoint ring with a Paper gap),
respects prefers-reduced-motion, every input has a visible label, every list has loading, empty and error states.
