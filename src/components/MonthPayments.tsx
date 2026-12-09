import { Paper, Typography, Box, Divider, Alert } from '@mui/material';
import { Expense, Category, CurrencyCode, ExchangeRates } from '../types';
import { CATEGORY_PALETTE } from '../constants';
import { formatAmt } from '../utils/currency';
import { MonthKey, formatMonth, isDueIn } from '../utils/months';

interface Props {
  month: MonthKey;
  /** 'this' | 'next' when `month` is the current or the upcoming month, for the title. */
  relative: 'this' | 'next' | null;
  salary: number; // MDL
  /** All expenses; the ones paid in `month` are picked here. */
  expenses: Expense[];
  categories: Category[];
  activeCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
}

/**
 * Cash view of one month: what is actually paid in it (full amounts, not spread over months),
 * so a yearly subscription shows up in full in its renewal month and not at all in the others.
 */
export default function MonthPayments({ month, relative, salary, expenses, categories, activeCurrency, exchangeRates }: Props) {
  const fmt = (mdl: number) => formatAmt(mdl, activeCurrency, exchangeRates);
  const catById = new Map(categories.map((c) => [c.id, c]));
  const catOrder = new Map(categories.map((c, i) => [c.id, i]));

  const due = expenses
    .filter((e) => isDueIn(e, month) === true && e.amount > 0)
    .sort((a, b) => (catOrder.get(a.category) ?? 0) - (catOrder.get(b.category) ?? 0) || b.amount - a.amount);
  const unknown = expenses.filter((e) => isDueIn(e, month) === null);
  const totalMDL = due.reduce((s, e) => s + e.amount, 0);
  const leftMDL = salary - totalMDL;
  const multiMonth = due.filter((e) => e.months > 1 || e.oneOff);

  const title = relative === 'next' ? 'Paid next month' : relative === 'this' ? 'Paid this month' : 'Paid in';

  return (
    <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 1.5, sm: 3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
        <Typography variant="h6" sx={{ flexGrow: 1 }}>
          {title} <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>· {formatMonth(month)}</Box>
        </Typography>
      </Box>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>
        Full amounts that leave your account in this month, including subscriptions that renew in it, compared with your salary.
      </Typography>

      <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', mb: multiMonth.length > 0 ? 1.5 : 0 }}>
        <Box>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>To pay</Typography>
          <Typography sx={{ fontWeight: 700, fontSize: '1.15rem' }}>{fmt(totalMDL)}</Typography>
        </Box>
        {salary > 0 && (
          <Box>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>Left from salary</Typography>
            <Typography sx={{ fontWeight: 700, fontSize: '1.15rem', color: leftMDL >= 0 ? 'success.main' : 'error.main' }}>
              {fmt(leftMDL)}
            </Typography>
          </Box>
        )}
        <Box>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>Payments</Typography>
          <Typography sx={{ fontWeight: 700, fontSize: '1.15rem' }}>{due.length}</Typography>
        </Box>
      </Box>

      {multiMonth.length > 0 && (
        <>
          <Typography variant="subtitle2" sx={{ mt: 1 }}>Renewals and one-off payments</Typography>
          <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
            {multiMonth.map((e, i) => {
              const cat = catById.get(e.category);
              const accent = cat ? CATEGORY_PALETTE[cat.colorIndex % CATEGORY_PALETTE.length].pieFills[0] : undefined;
              return (
                <Box component="li" key={e.id}>
                  {i > 0 && <Divider />}
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.75 }}>
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: accent, flexShrink: 0 }} />
                    <Typography sx={{ flexGrow: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                      {e.name || 'Unnamed'}
                      <Typography component="span" variant="caption" sx={{ color: 'text.secondary', ml: 1, whiteSpace: 'nowrap' }}>
                        {e.oneOff ? 'one-off' : `every ${e.months} mo`}
                      </Typography>
                    </Typography>
                    <Typography sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{fmt(e.amount)}</Typography>
                  </Box>
                </Box>
              );
            })}
          </Box>
        </>
      )}

      {unknown.length > 0 && (
        <Alert severity="info" sx={{ mt: 1.5 }}>
          {unknown.length} expense{unknown.length !== 1 ? 's' : ''} paid every few months
          {unknown.length !== 1 ? ' have' : ' has'} no payment month yet, so {unknown.length !== 1 ? "they aren't" : "it isn't"} counted
          here: {unknown.map((e) => e.name || 'Unnamed').join(', ')}. Set it with the calendar button next to the expense
          (or by tapping it on a phone).
        </Alert>
      )}
    </Paper>
  );
}
