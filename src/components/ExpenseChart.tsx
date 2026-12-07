import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Paper, Typography, Box } from '@mui/material';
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

const renderLabel = ({
  cx, cy, midAngle, innerRadius, outerRadius, percent,
}: {
  cx: number; cy: number; midAngle: number;
  innerRadius: number; outerRadius: number; percent: number;
}) => {
  if (percent < 0.04) return null;
  const r = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + r * Math.cos(-midAngle * RADIAN);
  const y = cy + r * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={600}>
      {`${(percent * 100).toFixed(1)}%`}
    </text>
  );
};

export default function ExpenseChart({ salary, expenses, categories, activeCurrency, exchangeRates }: Props) {
  // Use effective monthly MDL for chart slices
  const catColorIdx: Record<string, number> = {};

  const slices = expenses
    .map((exp) => {
      const effectiveMDL = exp.amount / exp.months;
      if (effectiveMDL <= 0) return null;
      const cat = categories.find((c) => c.id === exp.category);
      const palette = CATEGORY_PALETTE[(cat?.colorIndex ?? 0) % CATEGORY_PALETTE.length];
      const idx = catColorIdx[exp.category] ?? 0;
      catColorIdx[exp.category] = idx + 1;
      return { name: exp.name || 'Unnamed', valueMDL: effectiveMDL, color: palette.pieFills[idx % palette.pieFills.length] };
    })
    .filter(Boolean) as { name: string; valueMDL: number; color: string }[];

  const totalEffectiveMDL = slices.reduce((s, sl) => s + sl.valueMDL, 0);
  const remainingMDL = Math.max(0, salary - totalEffectiveMDL);
  if (remainingMDL > 0) slices.push({ name: 'Remaining', valueMDL: remainingMDL, color: REMAINING_COLOR });

  return (
    <Paper sx={{ p: 2, height: '100%' }}>
      <Typography variant="h6" gutterBottom>Expense Breakdown</Typography>
      {salary === 0 || slices.length === 0 ? (
        <Box sx={{ height: 380, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Typography color="text.secondary">Enter a salary and add expenses to see the chart.</Typography>
        </Box>
      ) : (
        <ResponsiveContainer width="100%" height={400}>
          <PieChart>
            <Pie
              data={slices.map((s) => ({ ...s, value: s.valueMDL }))}
              cx="50%"
              cy="50%"
              outerRadius={140}
              dataKey="value"
              labelLine={false}
              label={renderLabel}
            >
              {slices.map((s, i) => <Cell key={i} fill={s.color} />)}
            </Pie>
            <Tooltip
              formatter={(v: number, name: string) => [
                `${formatAmt(v, activeCurrency, exchangeRates)} — ${salary > 0 ? ((v / salary) * 100).toFixed(2) : '0.00'}%`,
                name,
              ]}
            />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      )}
    </Paper>
  );
}
