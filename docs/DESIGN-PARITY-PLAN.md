# Design parity plan: make the built app look and feel like the original mock-up

Status: 2026-12-06. P0, P1, P2, P4 and P5 built and deployed; P3 (Plan) got P0's restyle and still needs a screen-by-screen check against the mock; P6 polish remains. Reference: `design/money-app-prototype.html` (the original mock, invented data; the
design doc is `tiller-cashflow/docs/MONEY-PHONE-APP-DESIGN-2026-12.md`). Screenshots at 390 px of the mock's five tabs are in `design/mock/`.
Screenshots of the built app hold real figures, so they live only in the git-ignored `.local/built-2026-12-06/`. Re-shoot with
`tools/shoot-mock.mjs` and `tools/shoot-built.mjs` (headless Chromium over CDP; the built one needs `npx vite preview --port 4181` and a
`MONEY_JSON` file).

**Rule for conflicts (Wade, 12-06):** recent guidance beats the mock on content; the mock sets the overall look and feel. Recent guidance
that overrides the mock's content: the 12-05 build focus (insights, short vs long term, top line to net, Plan), the 12-03 "bills page is fine
but doesn't need to be front and center on Home Screen", NCPT totals only, one monthly series everywhere, and the Plan tab sections
(Spend, Balance, Tax, Mix, Outlook), which already match the mock.

## What drifted (side by side)

| Area | Mock | Built today |
|---|---|---|
| Palette | Navy `#22345a`/`#33518c` hero and primary buttons; series blue `#2a78d6`, orange `#eb6834`, teal `#008a6e`; paper `#f3f3f0`, ink `#171d2b`; full light and dark sets | Sage-green accent everywhere (`#1e5a43` theme, mint buttons), grey bars |
| Type | Serif headings (Georgia; 27 px screen titles, 17 px sentence-case section heads); big serif numerals (38 hero, 21 tile); system sans body 15 px | Serif only on the app name and a few numbers; section heads are small UPPERCASE caps |
| Shell | Screen title left with "Through Dec 16" right; **bottom tab bar** with icons, active pill and orange badge (Overview, Spending, Invest, Plan, Activity) | App name plus subtitle, refresh and gear buttons, **top pill tabs** (four: no Invest) |
| Top of Overview | Navy gradient hero card: "Net worth ›", big total, 12-month change, sparkline; tap opens balance sheet by group | No net worth at all; four tiles first |
| Status noise | One quiet "Through Dec 16" line | A paragraph ("Offline copy, data through, built") plus a red banner and a chip |
| Tiles | Four 2x2 tiles: serif value, small label, sub-line; red or green delta | Same four in content, flat, no delta colour |
| Insights | One grouped card; each row a pill (Look / Good) over a bold title and a grey explanation | One card; pill beside a single run-on sentence, no title line |
| Bills, cash, businesses | Not on Overview (bills live in Activity > Bills; cash in Plan) | Three extra cards on Overview |
| Segmented controls | One rounded trough with a raised white pill for the selected option | Separate outlined buttons; selected is solid mint |
| Spending | Two tiles; "Where the top line goes" with six coloured bars, a cents-per-dollar line, a compact 30 d / 3 mo / 12 mo table | Same sections but grey-sage bars, five rows (no 401(k)/HSA row), no tiles, and a long Categories list the mock does not have |
| Invest | A whole tab: four tiles, 13-month balance trend with crosshair, holdings by asset class, by account type | Missing (only an "Investments to check" tile) |
| Plan | Same five sub-tabs; big "Left to spend" figure over a progress bar, stepper for savings target, plan rows with month steppers, compact add row | Same sub-tabs and content; style drift only |
| Activity | Segmented Review (n) / All charges / Bills; review cards with a reason chip (New merchant, Large charge, Possible duplicate), amount, why, **Change category** and **Looks fine**; search | One list (empty when the activity file is missing) |
| Settings | A bottom sheet | Header gear opens a panel |

## Principles

1. **Restyle through tokens, not per-screen hacks.** Replace the colour and type variables in `src/index.css` and `src/moneyApp.css` with the
   mock's (light and dark) so every screen moves at once. Keep the mock's class vocabulary (`.hero`, `.tiles/.tile`, `.card`, `.row`, `.seg`,
   `.chip`, `.track`, `nav`, `.sheet`) so its CSS (lines 9-95 of the prototype, about 70 lines) ports nearly verbatim.
2. **Port the mock's CSS first, then adapt components to it**, not the other way round.
3. **Content from the live data; layout and look from the mock.** No screen invents data. Where the mock shows something the data file lacks,
   add the field to `money.json` on the desk side (`tiller-cashflow/src/phone_export.py`, validated by Bench) rather than computing in the app.
4. **Screens ship on their own (standing go); write paths wait.** Each phase is screens-only except where marked.

## Phases (each independently shippable; each ends with side-by-side screenshots)

**P0. Tokens and shell (biggest visual win; screens only).** Port the palette (light and dark), type scale, 14 px page padding, 16 px radius
cards, segmented control, chips, tracks. Replace the header and top tabs with the mock's title row ("Through <date>" right-aligned, serif 27 px)
and the **bottom tab bar** with icons and an orange badge for items to review. Move refresh and settings out of the header: pull-to-refresh
plus a link in Settings; Settings opens as a bottom sheet from a gear on Overview's title row. Collapse the offline/built/login block to one
muted line and show the red reconnect prompt only when the data is actually stale. Acceptance: all screens show the new frame; no NaN or
overflow at 360-430 px; light and dark.

**P1. Overview.** Navy hero card (net worth, 12-month change, sparkline; tap opens the balance sheet by group), 2x2 tiles with serif values and
coloured deltas, Insights as one grouped card with pill, bold title and grey explanation (needs a `title` on each insight: add it in the desk's
insight rules and keep `text` as the explanation). Remove Upcoming bills, Cash and Businesses from Overview: bills move to Activity > Bills,
cash stays in Plan > Outlook, NCPT and AWT totals go under Plan > Balance. Acceptance: matches `design/mock/home.png` in structure; every
figure ties to `money.json`.

**P2. Spending.** Two tiles (last 30 days vs usual, saved of regular pay), the six-bar "Where the top line goes" in the series colours with the
mock's wording ("Of each gross dollar, about 28 cents is saved"), the 30 d / 3 mo / 12 mo table, and the long Categories list folded into the
table's rows or a "See all categories" sheet. The "401(k) and HSA from pay" row needs the payslip settings the desk lists as a known gap
(registry `household`): show the row only when the value exists. Acceptance: matches `design/mock/spend.png`.

**P3. Plan.** Style only: the mock's Left-to-spend card, savings-target stepper, plan rows (checkbox, month stepper, remove), compact add
row, calendar as drawn. Content already follows the 12-05 guidance. Acceptance: matches `design/mock/fc.png` per sub-tab.

**P4. Activity (screens plus one small write path).** Segmented Review / All charges / Bills; review cards with reason chips and the two buttons
(Change category opens the mock's sheet; Looks fine dismisses). The recategorization write (`money_recat`, Bench `mirror_inbox.py`) stays as is.
"Looks fine" and a dismissed-review store are new write paths, and the desk must define the review rules (new merchant, large charge, possible
duplicate) in the activity file first: ship the desk side first.

**P5. Invest tab (new tab; needs data from the desk).** Tiles (total invested, 12-month change, tax-advantaged year to date, dividends year to
date), 13-month balance trend with crosshair, holdings by asset class, by account type. `money.json` has the allocation (classes, accounts) but
not the 13-month series, tax-advantaged YTD or dividends: add `investments` to the export from the sources the desk dashboard's Investments tab
already uses (no new calculation), bump the file schema, let Bench's `money_file` validate it. Acceptance: ties to the desk's Investments tab to
the cent.

**P6. Polish and parity check.** Dark and light, 360/390/430 px, reduced motion, 44 px tap targets, the mock's chart crosshair and tooltip, empty
and error states, and a final screenshot diff of every mock screen against the build.

## Order and size
P0 (about a day) carries most of the "looks like the mock" effect; P1 and P2 follow as the home screens; P3 is cosmetic; P4 and P5 each need a
desk-side change first. For the autoship pipeline: one branch per phase, before and after screenshots with each (kept local, never committed).

## Decisions (Wade, 2026-12-06)
- **Follow the mock** (navy hero, blue/orange/teal series). The green icon and manifest colour should move to navy too: still to do.
- **Business totals stay, as an overview.** They sit on Overview under Insights ("Businesses, totals only"). Revisit placement after P4.
- **Insights must stay active.** Today they are fixed rules in `tiller-cashflow/src/phone_export.py` (`insights()`), each with a `title` and `text`.
  Next: Bench's weekly housekeeping run reviews which rules fire and proposes new or retired rules, and the daily haiku pass can write the
  insight text eventually. Those are Bench-side jobs; the app only displays what the file carries.

## Built so far (2026-12-06)
- **P0 shell and look:** `src/theme.css` (the mock's tokens and component styles, light and dark), `src/Chrome.tsx` (title row, bottom tab bar,
  icons), settings as a bottom sheet from the gear.
- **P1 Overview:** navy hero with net worth, 12-month change and sparkline (desk adds `net_worth` to `money.json`; Bench's `money_file` SPEC
  allows it), tiles, grouped insights with pill, bold title and explanation (desk adds `title`), Businesses totals, Upcoming bills (to move to
  Activity > Bills in P4).
- **P2 Spending:** two tiles, series-colour bars, the short-term table, spending per month, categories collapsed under "All categories".
  Still open: the 401(k)/HSA row (needs payslip settings).
- **P4 Activity:** Review (n) / All charges / Bills, as the mock draws it. Review cards come from the desk's existing "what changed" rows
  (`snapshot.money.today`: new merchant, large charge, ...); **Looks fine is remembered on the device only** (no write path, so no desk change);
  Change category jumps to All charges with the merchant searched; the tab badge counts what is left. Bills moved here from Overview.
- **P5 Invest:** the desk adds an `investments` block (totals, 13-month trend; Bench's `money_file` SPEC allows it); four tiles, balance trend
  chart, holdings by asset class (top 8 plus Other) and by account type.
- **Icon and theme colour:** navy.
- **Not yet:** the 401(k)/HSA row; a "Same amount on Dec 15 and Dec 16" explanation for possible duplicates (needs the desk to send the
  matching date); P3 and P6 checks.

## Resolved questions (kept for the record)
- Colour identity: the mock is navy; the standalone app's icon and manifest are green (chosen to tell it apart from Bench Mirror, also navy).
  Recommendation: follow the mock (navy hero, blue series); keep the green icon only if the two apps must be distinguishable on the home screen.
- Businesses totals (NCPT, AWT): under Plan > Balance, or dropped from the phone (they are on the desk dashboard)?
- Insight titles: write them in the desk rules (deterministic, no model), as in the mock.


## Round 3 (2026-12-07): clarity, planner scope, drill-downs

Wade: data looked wrong (####, income totals), LTIP out of the spending planner, 3-mo vs 12-mo only make sense as monthly averages with an
annualized option, more tappable drill-downs.
- **####**: Bench's label mask turned every 4+ digit run into ####, including years ("LTIP arrives ####-03"). Now only non-year runs.
- **Income**: one-off pay is judged on the wage line (gross less NCPT's pay-out and AWT), months above 1.35 x the median. May and October
  each carried about $10k extra, which made 3-month regular-pay savings read 13% when it was about 2%. Spending > Month by month shows all
  12 months with the wages / NCPT / AWT split, tax, spending and what was left; tap a month for the detail.
- **Planner**: Plan > Spend runs on regular pay only (`year.lump_net`, `current.lump_net` from the desk). Bonus, LTIP and one-off pay, and the
  month-by-month cash calendar, moved to Plan > Outlook.
- **Units**: Spending has Monthly average | Annualized (x12). Columns say 3-mo avg and 12-mo avg; the month table shows totals and says so.
- **Drill-downs**: insights, Overview tiles, "Running above usual", category rows and the short/long table go somewhere; a category opens a
  sheet (30 days, usual, both averages, 12-month total, annualized pace, 12 monthly bars, recent charges); a month opens its waterfall.
- **Correction (same day)**: May and October are third-paycheck months (the biweekly payroll lands three times), regular pay and not
  one-off. The desk counts payroll deposits (`monthly[].paychecks`); the planner keeps third paychecks in the year's income, the
  typical-month figures leave them out, and the chip says "3 paychecks". Only bonus and LTIP are one-off.

## Round 4 (2026-12-07): mix, links, bills, band, merchant rule, year-end pack

Built on Wade's answers to the round-4 review (`tiller-cashflow/docs/MONEY-APP-REVIEW-ROUND4-2026-12-06.md`): Invest and Mix roll the asset
classes up by type (targets per type); All charges can link a charge to a Bench project (suggestions from vendor rules and the daily
Haiku) and shows each project's spend; Activity > Bills lists the recurring bills with monthly and yearly totals (no payment tracking);
the Outlook cash chart has a 1-in-10 band; Change category can also set a rule for the merchant's other and future charges; Notes has a
year-end pack (AWT mileage at the IRS rate for each trip's date) and a CSV download. The 30-day arrow now means above or below usual.
