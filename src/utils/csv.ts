import Papa from 'papaparse';
import { v4 as uuidv4 } from 'uuid';
import { Expense, AppData, Category, CurrencyCode, CURRENCIES } from '../types';
import { CATEGORY_PALETTE } from '../constants';
import { cleanAmount, cleanMonths } from './storage';

interface CsvRow {
  name?: string;
  amount_mdl?: string;
  months?: string;
  category?: string;
  category_name?: string;
  monthly_pct?: string;
}

const SALARY_ROW = '__SALARY__';
const REMAINING_ROW = 'Remaining';
const REQUIRED_COLUMNS = ['name', 'amount_mdl', 'category'] as const;

/** Thrown for files that aren't an expense-tracker CSV; `message` is safe to show the user. */
export class CsvImportError extends Error {}

/**
 * Text cells starting with = + - @ (or tab/CR) get a leading quote on export so spreadsheets
 * don't run them as formulas (numbers are left alone, so negative amounts stay numeric).
 */
function escapeFormula(v: string): string {
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}

function unescapeFormula(v: string | undefined): string {
  const s = v ?? '';
  return /^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s;
}

/** All amounts in CSV are stored in MDL regardless of active display currency. */
export function exportToCsv(data: AppData): void {
  const effectiveMDL = (e: Expense) => e.amount / e.months;
  const totalEffective = data.expenses.reduce((s, e) => s + effectiveMDL(e), 0);
  const remaining = data.salary - totalEffective;
  const pct = (mdl: number) =>
    data.salary > 0 ? ((mdl / data.salary) * 100).toFixed(2) + '%' : '0.00%';
  const catName = new Map(data.categories.map((c) => [c.id, c.name]));

  const rows = [
    // category_name on the salary row carries the salary as paid, e.g. "EUR 1500".
    { name: SALARY_ROW, amount_mdl: String(data.salary), months: '1', category: '', category_name: `${data.salaryCurrency} ${data.salaryAmount}`, monthly_pct: '100.00%' },
    ...data.expenses.map((e) => ({
      name: escapeFormula(e.name),
      amount_mdl: String(e.amount),
      months: String(e.months),
      category: escapeFormula(e.category),
      category_name: escapeFormula(catName.get(e.category) ?? ''),
      monthly_pct: pct(effectiveMDL(e)),
    })),
    { name: REMAINING_ROW, amount_mdl: String(remaining), months: '1', category: '', category_name: '', monthly_pct: pct(remaining) },
  ];

  const csv = Papa.unparse(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'expenses.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Revoking synchronously can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface CsvImportResult {
  salary: number;
  salaryAmount: number;
  salaryCurrency: CurrencyCode;
  expenses: Expense[];
  /** `existing` plus any category the file references that isn't there yet. */
  categories: Category[];
}

/**
 * Parse an exported CSV. Only salary and expenses are taken from the file; categories already
 * in the app are kept, and currency and exchange rates are left alone.
 */
export function importFromCsv(file: File, existing: Category[]): Promise<CsvImportResult> {
  return new Promise((resolve, reject) => {
    Papa.parse<CsvRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const fields = results.meta.fields ?? [];
        const missing = REQUIRED_COLUMNS.filter((c) => !fields.includes(c));
        if (missing.length > 0) {
          reject(new CsvImportError(`This doesn't look like an expenses file: missing column(s) ${missing.join(', ')}.`));
          return;
        }
        const badRow = results.errors.find((e) => e.type !== 'FieldMismatch');
        if (badRow) {
          reject(new CsvImportError(`Could not read the file${badRow.row != null ? ` (row ${badRow.row + 2})` : ''}: ${badRow.message}`));
          return;
        }

        let salary = 0;
        let salaryAmount = 0;
        let salaryCurrency: CurrencyCode = 'MDL';
        const expenses: Expense[] = [];
        const fileCatNames = new Map<string, string>();

        for (const row of results.data) {
          const name = unescapeFormula(row.name);
          const category = unescapeFormula(row.category).trim();
          if (!category) {
            // Special rows have no category; anything else without one can't be placed.
            if (name === SALARY_ROW) {
              salary = cleanAmount(parseFloat(row.amount_mdl ?? ''));
              // Older files have no "EUR 1500" here: their salary is fixed in MDL.
              const m = /^([A-Z]{3}) +([0-9.eE+-]+)$/.exec((row.category_name ?? '').trim());
              if (m && (CURRENCIES as readonly string[]).includes(m[1])) {
                salaryCurrency = m[1] as CurrencyCode;
                salaryAmount = cleanAmount(parseFloat(m[2]));
              } else {
                salaryCurrency = 'MDL';
                salaryAmount = salary;
              }
            }
            continue;
          }
          if (!fileCatNames.has(category)) {
            fileCatNames.set(category, unescapeFormula(row.category_name).trim());
          }
          expenses.push({
            id: uuidv4(),
            name,
            amount: cleanAmount(parseFloat(row.amount_mdl ?? '')),
            months: cleanMonths(parseInt(row.months ?? '', 10)),
            category,
          });
        }

        // Keep the app's categories; add the ones the file references that we don't have.
        const categories = [...existing];
        const usedColors = new Set(categories.map((c) => c.colorIndex));
        for (const [id, fileName] of fileCatNames) {
          if (categories.some((c) => c.id === id)) continue;
          let colorIndex = 0;
          while (usedColors.has(colorIndex) && colorIndex < CATEGORY_PALETTE.length) colorIndex++;
          colorIndex %= CATEGORY_PALETTE.length;
          usedColors.add(colorIndex);
          categories.push({ id, name: fileName || categoryNameFromId(id), colorIndex });
        }

        resolve({ salary, salaryAmount, salaryCurrency, expenses, categories });
      },
      error: (err) => reject(err),
    });
  });
}

/** Older exports have no category_name column: "groceries-1733581234567" → "Groceries". */
function categoryNameFromId(id: string): string {
  const base = id.replace(/-\d{10,}$/, '').replace(/-/g, ' ');
  return base.charAt(0).toUpperCase() + base.slice(1);
}
