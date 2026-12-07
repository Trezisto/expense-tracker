import { useMemo } from 'react';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import type { PieLabelRenderProps } from 'recharts';
import { Paper, Typography, Box, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { Expense, Category, CurrencyCode, ExchangeRates } from '../types';
import { CATEGORY_PALETTE, REMAINING_COLOR } from '../constants';
import { formatAmt } from '../utils/currency';

interface Props {
  salary: number; // MDL
  expenses: Expense[];
  categories: Category[];
  activeCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
}

const RADIAN = Math.PI / 180;

/**
 * Slice label showing % of salary (same as the table), not % of the pie, which differ when
 * spending exceeds salary. Slices below `minPercent` of the pie are too thin for a label.
 */
const makeLabel = (salaryMDL: number, minPercent: number) => ({ cx, cy, midAngle, innerRadius, outerRadius, percent, value }: PieLabelRenderProps) => {
  if (Number(percent ?? 0) < minPercent || midAngle === undefined || salaryMDL <= 0) return null;
  const pct = Number(value ?? 0) / salaryMDL;
  const inner = Number(innerRadius ?? 0);
  const outer = Number(outerRadius ?? 0);
  const r = inner + (outer - inner) * 0.5;
  const x = Number(cx ?? 0) + r * Math.cos(-midAngle * RADIAN);
  const y = Number(cy ?? 0) + r * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={600}>
      {`${(pct * 100).toFixed(1)}%`}
    </text>
  );
};

export default function ExpenseChart({ salary, expenses, categories, activeCurrency, exchangeRates }: Props) {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const renderLabel = useMemo(() => makeLabel(salary, isPhone ? 0.06 : 0.05), [salary, isPhone]);
  // Use effective monthly MDL for chart slices
  const catColorIdx: Record<string, number> = {};
  // Per-category totals for the compact phone legend
  const catTotals: Record<string, number> = {};

  const slices = expenses
    .map((exp) => {
      const effectiveMDL = exp.amount / exp.months;
      if (effectiveMDL <= 0) return null;
      const cat = categories.find((c) => c.id === exp.category);
      const palette = CATEGORY_PALETTE[(cat?.colorIndex ?? 0) % CATEGORY_PALETTE.length];
      const idx = catColorIdx[exp.category] ?? 0;
      catColorIdx[exp.category] = idx + 1;
      catTotals[exp.category] = (catTotals[exp.category] ?? 0) + effectiveMDL;
      return { name: exp.name || 'Unnamed', valueMDL: effectiveMDL, color: palette.pieFills[idx % palette.pieFills.length] };
    })
    .filter(Boolean) as { name: string; valueMDL: number; color: string }[];

  const totalEffectiveMDL = slices.reduce((s, sl) => s + sl.valueMDL, 0);
  const remainingMDL = Math.max(0, salary - totalEffectiveMDL);
  if (remainingMDL > 0) slices.push({ name: 'Remaining', valueMDL: remainingMDL, color: REMAINING_COLOR });

  // On phones a per-expense legend is as tall as the pie, so group it by category instead.
  const categoryLegend = [
    ...categories
      .filter((c) => (catTotals[c.id] ?? 0) > 0)
      .map((c) => ({
        name: c.name,
        valueMDL: catTotals[c.id],
        color: CATEGORY_PALETTE[c.colorIndex % CATEGORY_PALETTE.length].pieFills[0],
      })),
    ...(remainingMDL > 0 ? [{ name: 'Remaining', valueMDL: remainingMDL, color: REMAINING_COLOR }] : []),
  ];

  return (
    <Paper sx={{ p: { xs: 1.5, sm: 2 }, height: '100%' }}>
      <Typography variant="h6" gutterBottom>Expense Breakdown</Typography>
      {salary === 0 || slices.length === 0 ? (
        <Box sx={{ height: { xs: 200, sm: 380 }, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Typography color="text.secondary">Enter a salary and add expenses to see the chart.</Typography>
        </Box>
      ) : (
        <>
        <ResponsiveContainer width="100%" height={isPhone ? 280 : 400}>
          <PieChart>
            <Pie
              data={slices.map((s) => ({ ...s, value: s.valueMDL }))}
              cx="50%"
              cy="50%"
              outerRadius={isPhone ? '90%' : 140}
              dataKey="value"
              labelLine={false}
              label={renderLabel}
            >
              {slices.map((s, i) => <Cell key={i} fill={s.color} />)}
            </Pie>
            <Tooltip
              formatter={(value, name) => {
                const v = Number(value ?? 0);
                return [
                  `${formatAmt(v, activeCurrency, exchangeRates)} — ${salary > 0 ? ((v / salary) * 100).toFixed(2) : '0.00'}%`,
                  name,
                ];
              }}
            />
            {!isPhone && <Legend itemSorter={null} />}
          </PieChart>
        </ResponsiveContainer>
        {isPhone && (
          <Box component="ul" sx={{ listStyle: 'none', m: 0, mt: 1, p: 0, display: 'grid', gap: 0.75 }}>
            {categoryLegend.map((item) => (
              <Box component="li" key={item.name} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box sx={{ width: 12, height: 12, borderRadius: '2px', bgcolor: item.color, flexShrink: 0 }} />
                <Typography variant="body2" sx={{ flexGrow: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{item.name}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                  {formatAmt(item.valueMDL, activeCurrency, exchangeRates)}
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary', whiteSpace: 'nowrap', minWidth: 52, textAlign: 'right' }}>
                  {salary > 0 ? `${((item.valueMDL / salary) * 100).toFixed(1)}%` : ''}
                </Typography>
              </Box>
            ))}
          </Box>
        )}
        </>
      )}
    </Paper>
  );
}
