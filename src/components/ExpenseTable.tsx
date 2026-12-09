import { useState, useEffect, Fragment } from 'react';
import {
  Paper, Typography, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, IconButton, Button, Box, InputAdornment, Tooltip,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import ExpenseEditDialog from './ExpenseEditDialog';
import { MonthKey, scheduleCaption } from '../utils/months';
import { Expense, Category, CurrencyCode, ExchangeRates, CURRENCY_SYMBOLS } from '../types';
import { CATEGORY_PALETTE } from '../constants';
import { mdlToDisplay, displayToMDL, formatAmt } from '../utils/currency';
import { v4 as uuidv4 } from 'uuid';
import { cleanAmount, cleanMonths, MAX_MONTHS } from '../utils/storage';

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

interface EditState {
  id: string;
  field: 'name' | 'amount';
  nameVal: string;
  amountVal: string; // display currency string
  /** amountVal as first shown, to tell a real edit from a rounded round-trip. */
  amountInit: string;
  monthsVal: string;
}

function pct(effectiveMDL: number, salaryMDL: number): string {
  if (salaryMDL <= 0 || effectiveMDL === 0) return '—';
  return `${((effectiveMDL / salaryMDL) * 100).toFixed(2)}%`;
}

function SectionHeader({ label, bg }: { label: string; bg: string }) {
  return (
    <TableRow>
      <TableCell colSpan={4} sx={{ py: 0.75, px: 2, bgcolor: bg, borderBottom: 'none' }}>
        <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase' }}>
          {label}
        </Typography>
      </TableCell>
    </TableRow>
  );
}

export default function ExpenseTable({ salary, expenses, categories, activeCurrency, exchangeRates, month, onChange }: Props) {
  const [edit, setEdit] = useState<EditState | null>(null);
  // Expense whose schedule (first payment month, one-off) is open in the dialog.
  const [scheduling, setScheduling] = useState<Expense | null>(null);

  // Close amount editing when currency changes (values in the input would be stale)
  useEffect(() => {
    if (edit?.field === 'amount') setEdit(null);
  }, [activeCurrency]);

  const totalEffectiveMDL = expenses.reduce((s, e) => s + e.amount / e.months, 0);
  const remainingMDL = salary - totalEffectiveMDL;
  const sym = CURRENCY_SYMBOLS[activeCurrency];

  // ── mutations ────────────────────────────────────────────────────
  function add(categoryId: string) {
    const newExp: Expense = { id: uuidv4(), name: '', amount: 0, months: 1, category: categoryId, startMonth: month };
    onChange([...expenses, newExp]);
    setTimeout(() => setEdit({ id: newExp.id, field: 'name', nameVal: '', amountVal: '', amountInit: '', monthsVal: '1' }), 0);
  }

  function remove(id: string) {
    onChange(expenses.filter((e) => e.id !== id));
    if (edit?.id === id) setEdit(null);
  }

  // ── editing helpers ───────────────────────────────────────────────
  function startNameEdit(exp: Expense) {
    setEdit({ id: exp.id, field: 'name', nameVal: exp.name, amountVal: '', amountInit: '', monthsVal: String(exp.months) });
  }

  function startAmountEdit(exp: Expense) {
    const displayVal = exp.amount > 0 ? mdlToDisplay(exp.amount, activeCurrency, exchangeRates).toFixed(2) : '';
    setEdit({ id: exp.id, field: 'amount', nameVal: exp.name, amountVal: displayVal, amountInit: displayVal, monthsVal: String(exp.months) });
  }

  function commitName() {
    if (!edit) return;
    onChange(expenses.map((e) => e.id === edit.id ? { ...e, name: edit.nameVal } : e));
    setEdit(null);
  }

  function commitAmount() {
    if (!edit) return;
    const { id, amountVal, amountInit, monthsVal } = edit;
    const newMonths = cleanMonths(parseInt(monthsVal, 10));
    onChange(expenses.map((e) => {
      if (e.id !== id) return e;
      // The box shows the amount rounded to 2 decimals in the display currency; converting that
      // back would drift the stored MDL value, so keep it unless the user actually typed.
      const amount = amountVal === amountInit
        ? e.amount
        : cleanAmount(displayToMDL(parseFloat(amountVal) || 0, activeCurrency, exchangeRates));
      return { ...e, amount, months: newMonths };
    }));
    setEdit(null);
  }

  // ── row renderer ─────────────────────────────────────────────────
  function renderRows(list: Expense[]) {
    return list.map((exp) => {
      const effectiveMDL = exp.amount / exp.months;
      const editingName = edit?.id === exp.id && edit.field === 'name';
      const editingAmt = edit?.id === exp.id && edit.field === 'amount';
      const caption = scheduleCaption(exp, month);

      return (
        <TableRow key={exp.id} hover>
          {/* Name */}
          <TableCell sx={{ py: 0.5, width: '35%' }}>
            {editingName ? (
              <TextField
                autoFocus size="small" fullWidth
                value={edit.nameVal}
                onChange={(e) => setEdit((s) => s ? { ...s, nameVal: e.target.value } : s)}
                onBlur={commitName}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Tab') commitName(); }}
                placeholder="Expense name"
              />
            ) : (
              <Box onClick={() => startNameEdit(exp)} sx={{ cursor: 'pointer', minHeight: 32, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <Typography sx={{ color: exp.name ? 'text.primary' : 'text.disabled' }}>
                  {exp.name || 'Click to name…'}
                </Typography>
                {caption && (
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>{caption}</Typography>
                )}
              </Box>
            )}
          </TableCell>

          {/* Amount + Months */}
          <TableCell sx={{ py: 0.5, width: '35%' }} align="right">
            {editingAmt ? (
              // onBlur lives on the container: only commit when focus moves
              // *outside* this group (relatedTarget not inside the Box).
              <Box
                onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) commitAmount(); }}
                sx={{ display: 'flex', alignItems: 'center', gap: 0.5, justifyContent: 'flex-end' }}
              >
                <TextField
                  autoFocus size="small" type="number"
                  value={edit.amountVal}
                  onChange={(e) => setEdit((s) => s ? { ...s, amountVal: e.target.value } : s)}
                  onKeyDown={(e) => { if (e.key === 'Enter') commitAmount(); }}
                  slotProps={{
                    htmlInput: { min: 0, step: 1 },
                    input: { startAdornment: <InputAdornment position="start">{sym}</InputAdornment> },
                  }}
                  sx={{ width: 120 }}
                />
                <Typography sx={{ color: 'text.secondary', mx: 0.3 }}>÷</Typography>
                <TextField
                  size="small" type="number"
                  slotProps={{ htmlInput: { min: 1, max: MAX_MONTHS, step: 1 } }}
                  value={edit.monthsVal}
                  onChange={(e) => setEdit((s) => s ? { ...s, monthsVal: e.target.value } : s)}
                  onKeyDown={(e) => { if (e.key === 'Enter') commitAmount(); }}
                  sx={{ width: 60 }}
                />
                <Typography color="text.secondary">mo</Typography>
              </Box>
            ) : (
              <Box onClick={() => startAmountEdit(exp)} sx={{ cursor: 'pointer', minHeight: 32, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center' }}>
                {exp.months > 1 ? (
                  <>
                    <Typography color={exp.amount > 0 ? 'text.primary' : 'text.disabled'}>
                      {exp.amount > 0 ? formatAmt(exp.amount, activeCurrency, exchangeRates) : `${sym}0`}
                    </Typography>
                    <Tooltip title={`Total ÷ ${exp.months} months`}>
                      <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 500 }}>
                        = {formatAmt(effectiveMDL, activeCurrency, exchangeRates)}/mo
                      </Typography>
                    </Tooltip>
                  </>
                ) : (
                  <Typography color={exp.amount > 0 ? 'text.primary' : 'text.disabled'}>
                    {exp.amount > 0 ? formatAmt(exp.amount, activeCurrency, exchangeRates) : `${sym}0`}
                  </Typography>
                )}
              </Box>
            )}
          </TableCell>

          {/* % of salary — always based on effective monthly */}
          <TableCell sx={{ py: 0.5, width: '20%' }} align="right">
            <Typography sx={{ color: effectiveMDL > 0 && salary > 0 ? 'primary.main' : 'text.disabled', fontWeight: effectiveMDL > 0 ? 500 : 400 }}>
              {pct(effectiveMDL, salary)}
            </Typography>
          </TableCell>

          {/* Schedule + delete */}
          <TableCell sx={{ py: 0.5, width: 80, whiteSpace: 'nowrap' }} align="center">
            <Tooltip title="Payment month">
              <IconButton size="small" aria-label="Payment month" onClick={() => setScheduling(exp)}>
                <EventRepeatIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <IconButton size="small" color="error" aria-label="Delete" onClick={() => remove(exp.id)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </TableCell>
        </TableRow>
      );
    });
  }

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom>Expenses</Typography>
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 600 }}>Expense</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600 }}>Amount (÷ months)</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600 }}>% of Salary</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {categories.map((cat) => {
              const palette = CATEGORY_PALETTE[cat.colorIndex % CATEGORY_PALETTE.length];
              const catExpenses = expenses.filter((e) => e.category === cat.id);
              const btnColor = palette.pieFills[0];
              const catTotalMDL = catExpenses.reduce((s, e) => s + e.amount / e.months, 0);
              return (
                <Fragment key={cat.id}>
                  <SectionHeader label={cat.name} bg={palette.headerBg} />
                  {renderRows(catExpenses)}

                  {/* Category subtotal — only when there's at least one entry */}
                  {catExpenses.length > 0 && (
                    <TableRow sx={{ bgcolor: palette.headerBg, borderTop: `1px solid ${palette.pieFills[0]}44` }}>
                      <TableCell sx={{ py: 0.5, pl: 2, fontStyle: 'italic', fontSize: '0.8rem', color: 'text.secondary' }}>
                        {cat.name} total
                      </TableCell>
                      <TableCell align="right" sx={{ py: 0.5, fontWeight: 600, fontSize: '0.85rem' }}>
                        {formatAmt(catTotalMDL, activeCurrency, exchangeRates)}
                      </TableCell>
                      <TableCell align="right" sx={{ py: 0.5, fontWeight: 600, fontSize: '0.85rem', color: btnColor }}>
                        {pct(catTotalMDL, salary)}
                      </TableCell>
                      <TableCell />
                    </TableRow>
                  )}

                  <TableRow>
                    <TableCell colSpan={4} sx={{ border: 0, py: 0.5, pl: 1 }}>
                      <Button size="small" startIcon={<AddIcon />} onClick={() => add(cat.id)} sx={{ color: btnColor }}>
                        Add {cat.name.toLowerCase()}
                      </Button>
                    </TableCell>
                  </TableRow>
                </Fragment>
              );
            })}

            {/* Remaining */}
            <TableRow sx={{ bgcolor: remainingMDL >= 0 ? '#e8f5e9' : '#ffebee' }}>
              <TableCell sx={{ fontWeight: 700 }}>Remaining</TableCell>
              <TableCell align="right">
                <Typography sx={{ color: remainingMDL >= 0 ? 'success.main' : 'error.main', fontWeight: 700 }}>
                  {formatAmt(remainingMDL, activeCurrency, exchangeRates)}
                </Typography>
              </TableCell>
              <TableCell align="right">
                <Typography sx={{ color: remainingMDL >= 0 ? 'success.main' : 'error.main', fontWeight: 700 }}>
                  {pct(remainingMDL, salary)}
                </Typography>
              </TableCell>
              <TableCell />
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>

      <ExpenseEditDialog
        expense={scheduling}
        isNew={false}
        categoryName={categories.find((c) => c.id === scheduling?.category)?.name ?? ''}
        salary={salary}
        activeCurrency={activeCurrency}
        exchangeRates={exchangeRates}
        fullScreen={false}
        onSave={(exp) => { onChange(expenses.map((e) => (e.id === exp.id ? exp : e))); setScheduling(null); }}
        onDelete={(id) => { remove(id); setScheduling(null); }}
        onClose={() => setScheduling(null)}
      />
    </Paper>
  );
}
