# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Single-page monthly expense tracker: React 19 + TypeScript 7 + Vite 8, UI in MUI v9, pie chart in Recharts 3, CSV via PapaParse. Needs Node 22.12+ (`.nvmrc` pins 24). No backend; all data lives in the browser's `localStorage`.

## Commands

```bash
npm install
npm run dev              # Vite dev server (.claude/launch.json runs it on port 5174)
npm run build            # tsc type-check (noEmit) then vite build to dist/
npm run preview          # serve the production build
npx tsc                  # type-check only
```

There is no test runner, linter, or formatter configured. `npm run build` (strict TypeScript) is the only automated check.

## Architecture

**Money is always stored in MDL.** `Expense.amount` and `AppData.salary` are in Moldovan lei regardless of the currency shown. The active currency (MDL/EUR/USD) is display-only: convert with `mdlToDisplay` / `displayToMDL` / `formatAmt` in `src/utils/currency.ts` at the UI edge, never store converted values. `ExchangeRates.perUnitMDL[X]` means "1 X = N MDL". CSV files also hold MDL (`amount_mdl` column).

**Amortised expenses.** Each expense has `months`; its monthly effective cost is `amount / months`. Totals, percentages, the chart and CSV `monthly_pct` all use the effective value, not the raw amount.

**State and persistence live in `App.tsx`.** It owns all state and passes it down; components (`ExpenseTable`, `ExpenseChart`, `SettingsDialog`) are controlled and report changes through callbacks. Every mutation calls `persist(overrides)`, which writes `snapshot()` (current render's state merged with `overrides`) to `localStorage`. Because React state updates aren't applied yet when `persist` runs, the new values must be passed in `overrides`, not read back from state.

**Storage schema** (`src/utils/storage.ts`): key `expense-tracker-v2`, holding the whole `AppData`. `loadData` migrates the old `expense-tracker-v1` key (no `months`, no categories). Changing `AppData` in a breaking way means bumping the key and adding a migration there.

**Exchange rates** come from `open.er-api.com` (no key). On load, rates older than 24h are refreshed silently; users can also refresh or edit them manually in Settings. `DEFAULT_EXCHANGE_RATES` in `src/constants.ts` is the offline fallback.

**Categories** are user-defined (`Category { id, name, colorIndex }`); defaults are `necessary` and `optional`. `colorIndex` points into `CATEGORY_PALETTE` (6 palettes), which supplies both the table section header colour and the per-expense pie slice shades. Categories can be renamed in Settings (the id never changes, so ids may hold an old name). Deleting a category also deletes its expenses. `repairCategoryName` (in `storage.ts`, applied on load and on CSV import) turns names that are just a timestamped id, like `Subscriptions-1733581234567`, back into `Subscriptions`; early imports produced those.

**CSV format** (`src/utils/csv.ts`): one row per expense (`name, amount_mdl, months, category, category_name, monthly_pct`) plus two special rows with an empty `category`: `__SALARY__` (salary) and `Remaining` (export only, skipped on import). Text cells starting with `= + - @` get a leading `'` on export (spreadsheet formula injection) and lose it on import. Import checks the header, asks before replacing existing data, and only replaces salary and expenses: existing categories, currency and rates are kept; unknown categories are added using `category_name` (or a name derived from the id for older files).

**Validation:** amounts and salary are clamped to >= 0 and months to 1..120 (`cleanAmount` / `cleanMonths` in `storage.ts`). `loadData` runs stored JSON through `normalizeData`, so missing or malformed fields fall back to defaults instead of crashing. `saveData` returns false when `localStorage` refuses the write; `App` shows a snackbar.

**MUI v9 conventions:** style values go in `sx` (component style props like `fontWeight`/`alignItems` are gone, and a `color` prop is ignored when `sx` is also set); `TextField` uses `slotProps.htmlInput` / `slotProps.input`; Grid uses `size={{ xs, md }}` (no `item`).
