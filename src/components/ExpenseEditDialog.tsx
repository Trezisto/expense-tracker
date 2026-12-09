import { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField,
  InputAdornment, Typography, Stack, Alert, FormControlLabel, Switch,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import { Expense, CurrencyCode, ExchangeRates, CURRENCY_SYMBOLS } from '../types';
import { mdlToDisplay, displayToMDL, formatAmt } from '../utils/currency';
import { cleanAmount, cleanMonths, MAX_MONTHS } from '../utils/storage';
import { cleanMonthKey, addMonths, formatMonth } from '../utils/months';

interface Props {
  /** The expense being edited, or null when the dialog is closed. */
  expense: Expense | null;
  /** True when the expense is not in the list yet (Save adds it, Cancel discards it). */
  isNew: boolean;
  categoryName: string;
  salary: number; // MDL
  activeCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
  onSave: (expense: Expense) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
  /** Full-screen on phones; a normal dialog on wider screens. Default true. */
  fullScreen?: boolean;
}

/**
 * Editor for one expense: the whole thing on phones (full-screen), and the schedule
 * (first payment month, one-off) on wider screens, where the table edits the rest inline.
 */
export default function ExpenseEditDialog({
  expense, isNew, categoryName, salary, activeCurrency, exchangeRates, onSave, onDelete, onClose, fullScreen = true,
}: Props) {
  const [name, setName] = useState('');
  const [amountVal, setAmountVal] = useState('');
  // amountVal as first shown, to tell a real edit from a rounded round-trip.
  const [amountInit, setAmountInit] = useState('');
  const [monthsVal, setMonthsVal] = useState('1');
  const [startVal, setStartVal] = useState('');
  const [oneOff, setOneOff] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!expense) return;
    const display = expense.amount > 0 ? mdlToDisplay(expense.amount, activeCurrency, exchangeRates).toFixed(2) : '';
    setName(expense.name);
    setAmountVal(display);
    setAmountInit(display);
    setMonthsVal(String(expense.months));
    setStartVal(expense.startMonth ?? '');
    setOneOff(expense.oneOff ?? false);
    setConfirmDelete(false);
  }, [expense, activeCurrency, exchangeRates]);

  if (!expense) return null;

  const sym = CURRENCY_SYMBOLS[activeCurrency];
  const amountMDL = amountVal === amountInit
    ? expense.amount
    : cleanAmount(displayToMDL(parseFloat(amountVal) || 0, activeCurrency, exchangeRates));
  const months = cleanMonths(parseInt(monthsVal, 10));
  const monthlyMDL = amountMDL / months;
  const startMonth = cleanMonthKey(startVal);

  function save() {
    const { startMonth: _s, oneOff: _o, ...rest } = expense!;
    onSave({
      ...rest,
      name: name.trim(),
      amount: amountMDL,
      months,
      ...(startMonth ? { startMonth } : {}),
      ...(oneOff ? { oneOff: true } : {}),
    });
  }

  let scheduleHint: string;
  if (!startMonth) scheduleHint = 'For a subscription you already have, pick a month it renewed in, not the next one. Empty: counted in every month.';
  else if (oneOff) scheduleHint = months > 1
    ? `Paid in ${formatMonth(startMonth, true)}, counted until ${formatMonth(addMonths(startMonth, months - 1), true)}.`
    : `Paid and counted in ${formatMonth(startMonth, true)} only.`;
  else scheduleHint = months > 1
    ? `Paid in ${formatMonth(startMonth, true)}, then every ${months} months. Not counted before ${formatMonth(startMonth, true)}.`
    : `Paid every month from ${formatMonth(startMonth, true)}.`;

  return (
    <Dialog open fullScreen={fullScreen} fullWidth maxWidth="xs" onClose={onClose}>
      <DialogTitle>{isNew ? `New ${categoryName.toLowerCase()} expense` : 'Edit expense'}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          <TextField
            label="Name"
            value={name}
            autoFocus={isNew}
            onChange={(e) => setName(e.target.value)}
            fullWidth
          />
          <TextField
            label="Total amount"
            value={amountVal}
            type="number"
            onChange={(e) => setAmountVal(e.target.value)}
            fullWidth
            slotProps={{
              htmlInput: { min: 0, step: 'any', inputMode: 'decimal' },
              input: { startAdornment: <InputAdornment position="start">{sym}</InputAdornment> },
            }}
          />
          <TextField
            label="Spread over (months)"
            value={monthsVal}
            type="number"
            onChange={(e) => setMonthsVal(e.target.value)}
            fullWidth
            helperText="Use 12 for a yearly payment, 1 for a monthly one."
            slotProps={{ htmlInput: { min: 1, max: MAX_MONTHS, step: 1, inputMode: 'numeric' } }}
          />
          <Typography sx={{ color: 'primary.main', fontWeight: 500 }}>
            = {formatAmt(monthlyMDL, activeCurrency, exchangeRates)} per month
            {salary > 0 && ` · ${((monthlyMDL / salary) * 100).toFixed(2)}% of salary`}
          </Typography>
          <TextField
            label="First payment month"
            value={startVal}
            type="month"
            onChange={(e) => setStartVal(e.target.value)}
            fullWidth
            helperText={scheduleHint}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { placeholder: 'YYYY-MM' } }}
          />
          <FormControlLabel
            control={<Switch checked={oneOff} onChange={(e) => setOneOff(e.target.checked)} />}
            label="One-off (doesn't renew)"
          />

          {confirmDelete && (
            <Alert
              severity="warning"
              action={
                <Button color="error" size="small" variant="contained" onClick={() => onDelete(expense.id)}>
                  Delete
                </Button>
              }
            >
              Delete "{expense.name || 'Unnamed'}"? This can't be undone.
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1.5 }}>
        {!isNew && (
          <Button color="error" startIcon={<DeleteIcon />} onClick={() => setConfirmDelete(true)} sx={{ mr: 'auto' }}>
            Delete
          </Button>
        )}
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}
