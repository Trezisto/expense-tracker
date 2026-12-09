import { useState } from 'react';
import {
  Paper, Typography, Box, Button, List, ListItemButton, Divider,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { v4 as uuidv4 } from 'uuid';
import { Expense, Category, CurrencyCode, ExchangeRates } from '../types';
import { CATEGORY_PALETTE } from '../constants';
import { formatAmt } from '../utils/currency';
import ExpenseEditDialog from './ExpenseEditDialog';
import { MonthKey, scheduleCaption } from '../utils/months';

interface Props {
  salary: number; // MDL
  expenses: Expense[];
  categories: Category[];
  activeCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
  /** The month being viewed; new expenses start in it. */
  month: MonthKey;
  onChange: (expenses: Expense[]) => void;
}

function pct(effectiveMDL: number, salaryMDL: number): string {
  if (salaryMDL <= 0 || effectiveMDL === 0) return '—';
  return `${((effectiveMDL / salaryMDL) * 100).toFixed(2)}%`;
}

/**
 * Phone layout of the expenses: one card per category with one tappable row per expense.
 * Editing happens in a full-screen dialog instead of inline. Wider screens use ExpenseTable.
 */
export default function ExpenseList({ salary, expenses, categories, activeCurrency, exchangeRates, month, onChange }: Props) {
  const [editing, setEditing] = useState<{ expense: Expense; isNew: boolean } | null>(null);

  const totalEffectiveMDL = expenses.reduce((s, e) => s + e.amount / e.months, 0);
  const remainingMDL = salary - totalEffectiveMDL;
  const fmt = (mdl: number) => formatAmt(mdl, activeCurrency, exchangeRates);

  function handleSave(exp: Expense) {
    if (editing?.isNew) onChange([...expenses, exp]);
    else onChange(expenses.map((e) => (e.id === exp.id ? exp : e)));
    setEditing(null);
  }

  function handleDelete(id: string) {
    onChange(expenses.filter((e) => e.id !== id));
    setEditing(null);
  }

  const editingCat = editing && categories.find((c) => c.id === editing.expense.category);

  return (
    <Paper sx={{ p: 1.5 }}>
      <Typography variant="h6" sx={{ px: 0.5, mb: 1 }}>Expenses</Typography>

      {categories.map((cat) => {
        const palette = CATEGORY_PALETTE[cat.colorIndex % CATEGORY_PALETTE.length];
        const accent = palette.pieFills[0];
        const catExpenses = expenses.filter((e) => e.category === cat.id);
        const catTotalMDL = catExpenses.reduce((s, e) => s + e.amount / e.months, 0);

        return (
          <Box key={cat.id} sx={{ mb: 2, border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>
            {/* Category header with its monthly subtotal */}
            <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, px: 1.5, py: 1, bgcolor: palette.headerBg }}>
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', flexGrow: 1, minWidth: 0, overflowWrap: 'anywhere' }}
              >
                {cat.name}
              </Typography>
              {catExpenses.length > 0 && (
                <>
                  <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{fmt(catTotalMDL)}</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600, color: accent, whiteSpace: 'nowrap' }}>
                    {pct(catTotalMDL, salary)}
                  </Typography>
                </>
              )}
            </Box>

            <List disablePadding>
              {catExpenses.map((exp, i) => {
                const effectiveMDL = exp.amount / exp.months;
                const caption = scheduleCaption(exp, month);
                return (
                  <Box key={exp.id}>
                    {i > 0 && <Divider component="div" />}
                    <ListItemButton
                      onClick={() => setEditing({ expense: exp, isNew: false })}
                      sx={{ minHeight: 56, px: 1.5, py: 1, gap: 1.5, alignItems: 'center' }}
                    >
                      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <Typography sx={{ color: exp.name ? 'text.primary' : 'text.disabled', overflowWrap: 'anywhere' }}>
                          {exp.name || 'Unnamed'}
                        </Typography>
                        {exp.months > 1 && (
                          <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                            {fmt(exp.amount)} ÷ {exp.months} mo
                          </Typography>
                        )}
                        {caption && (
                          <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }}>
                            {caption}
                          </Typography>
                        )}
                      </Box>
                      <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                        <Typography sx={{ fontWeight: 500, whiteSpace: 'nowrap', color: effectiveMDL > 0 ? 'text.primary' : 'text.disabled' }}>
                          {fmt(effectiveMDL)}{exp.months > 1 ? '/mo' : ''}
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 500 }}>
                          {pct(effectiveMDL, salary)}
                        </Typography>
                      </Box>
                    </ListItemButton>
                  </Box>
                );
              })}
            </List>

            <Button
              fullWidth
              startIcon={<AddIcon />}
              onClick={() => setEditing({
                expense: { id: uuidv4(), name: '', amount: 0, months: 1, category: cat.id, startMonth: month },
                isNew: true,
              })}
              sx={{ color: accent, minHeight: 44, borderTop: catExpenses.length > 0 ? 1 : 0, borderColor: 'divider', borderRadius: 0 }}
            >
              Add {cat.name.toLowerCase()}
            </Button>
          </Box>
        );
      })}

      {/* Remaining */}
      <Box
        sx={{
          display: 'flex', alignItems: 'baseline', gap: 1, px: 1.5, py: 1.5, borderRadius: 1,
          bgcolor: remainingMDL >= 0 ? '#e8f5e9' : '#ffebee',
        }}
      >
        <Typography sx={{ fontWeight: 700, flexGrow: 1 }}>Remaining</Typography>
        <Typography sx={{ fontWeight: 700, whiteSpace: 'nowrap', color: remainingMDL >= 0 ? 'success.main' : 'error.main' }}>
          {fmt(remainingMDL)}
        </Typography>
        <Typography sx={{ fontWeight: 700, whiteSpace: 'nowrap', color: remainingMDL >= 0 ? 'success.main' : 'error.main' }}>
          {pct(remainingMDL, salary)}
        </Typography>
      </Box>

      <ExpenseEditDialog
        expense={editing?.expense ?? null}
        isNew={editing?.isNew ?? false}
        categoryName={editingCat?.name ?? ''}
        salary={salary}
        activeCurrency={activeCurrency}
        exchangeRates={exchangeRates}
        onSave={handleSave}
        onDelete={handleDelete}
        onClose={() => setEditing(null)}
      />
    </Paper>
  );
}
