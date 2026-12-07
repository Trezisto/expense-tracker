import Papa from 'papaparse';
import { v4 as uuidv4 } from 'uuid';
import { Expense, AppData, CurrencyCode } from '../types';
import { DEFAULT_CATEGORIES, DEFAULT_EXCHANGE_RATES } from '../constants';

interface CsvRow {
  name: string;
  amount_mdl: string;
  months: string;
  category: string;
  monthly_pct: string;
}

/** All amounts in CSV are stored in MDL regardless of active display currency. */
export function exportToCsv(data: AppData): void {
  const effectiveMDL = (e: Expense) => e.amount / e.months;
  const totalEffective = data.expenses.reduce((s, e) => s + effectiveMDL(e), 0);
  const remaining = data.salary - totalEffective;
  const pct = (mdl: number) =>
    data.salary > 0 ? ((mdl / data.salary) * 100).toFixed(2) + '%' : '0.00%';

  const rows = [
    { name: '__SALARY__', amount_mdl: String(data.salary), months: '1', category: '', monthly_pct: '100.00%' },
    ...data.expenses.map((e) => ({
      name: e.name,
      amount_mdl: String(e.amount),
      months: String(e.months),
      category: e.category,
      monthly_pct: pct(effectiveMDL(e)),
    })),
    { name: 'Remaining', amount_mdl: String(remaining), months: '1', category: '', monthly_pct: pct(remaining) },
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
  URL.revokeObjectURL(url);
}

export function importFromCsv(file: File): Promise<Partial<AppData>> {
  return new Promise((resolve, reject) => {
    Papa.parse<CsvRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        let salary = 0;
        const expenses: Expense[] = [];
        const categoryIds = new Set<string>();

        for (const row of results.data) {
          if (row.name === '__SALARY__') {
            salary = parseFloat(row.amount_mdl) || 0;
          } else if (row.name && row.name !== 'Remaining' && row.category) {
            categoryIds.add(row.category);
            expenses.push({
              id: uuidv4(),
              name: row.name,
              amount: parseFloat(row.amount_mdl) || 0,
              months: Math.max(1, parseInt(row.months) || 1),
              category: row.category,
            });
          }
        }

        // Reconstruct minimal category list from what the CSV references
        const categories = [...categoryIds].map((id, i) => ({
          id,
          name: id.charAt(0).toUpperCase() + id.slice(1),
          colorIndex: i % 6,
        }));

        resolve({
          salary,
          expenses,
          categories: categories.length > 0 ? categories : DEFAULT_CATEGORIES,
          activeCurrency: 'MDL' as CurrencyCode,
          exchangeRates: DEFAULT_EXCHANGE_RATES,
        });
      },
      error: (err) => reject(err),
    });
  });
}
