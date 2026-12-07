import { useState, useEffect, useRef } from 'react';
import {
  Container, Paper, Typography, TextField, Box, Button,
  AppBar, Toolbar, Stack, InputAdornment, Grid,
  ToggleButtonGroup, ToggleButton, IconButton, Tooltip, Snackbar, Alert,
} from '@mui/material';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import DownloadIcon from '@mui/icons-material/Download';
import SavingsIcon from '@mui/icons-material/Savings';
import SettingsIcon from '@mui/icons-material/Settings';

import ExpenseTable from './components/ExpenseTable';
import ExpenseChart from './components/ExpenseChart';
import SettingsDialog from './components/SettingsDialog';

import { Expense, Category, CurrencyCode, ExchangeRates, CURRENCY_SYMBOLS, AppData } from './types';
import { DEFAULT_CATEGORIES, DEFAULT_EXCHANGE_RATES } from './constants';
import { saveData, loadData, cleanAmount } from './utils/storage';
import { exportToCsv, importFromCsv, CsvImportError } from './utils/csv';
import { mdlToDisplay, displayToMDL, formatAmt, isStale, fetchLiveRates } from './utils/currency';

const theme = createTheme({
  palette: {
    primary: { main: '#1976d2' },
    secondary: { main: '#f57c00' },
    background: { default: '#f0f2f5' },
  },
  typography: { fontFamily: 'Roboto, sans-serif' },
});

export default function App() {
  // All monetary values stored internally in MDL
  const [salaryMDL, setSalaryMDL] = useState(0);
  const [salaryInput, setSalaryInput] = useState('');
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [activeCurrency, setActiveCurrency] = useState<CurrencyCode>('MDL');
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates>(DEFAULT_EXCHANGE_RATES);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Latest committed state, for async callbacks that outlive the render they started in.
  const latestRef = useRef<AppData | null>(null);
  // Declared before the bootstrap effect so that, on mount, bootstrap's value wins.
  useEffect(() => { latestRef.current = snapshot(); });

  // ── bootstrap ────────────────────────────────────────────────────
  useEffect(() => {
    const stored = loadData();
    if (stored) {
      setSalaryMDL(stored.salary);
      const displayVal = mdlToDisplay(stored.salary, stored.activeCurrency, stored.exchangeRates);
      setSalaryInput(stored.salary > 0 ? displayVal.toFixed(2) : '');
      setExpenses(stored.expenses);
      setCategories(stored.categories);
      setActiveCurrency(stored.activeCurrency);
      setExchangeRates(stored.exchangeRates);

      latestRef.current = stored;

      // Auto-refresh stale rates silently on load
      if (isStale(stored.exchangeRates.fetchedAt)) {
        fetchLiveRates()
          .then(({ USD, EUR }) => {
            const fresh: ExchangeRates = { perUnitMDL: { MDL: 1, USD, EUR }, fetchedAt: new Date().toISOString() };
            setExchangeRates(fresh);
            // Save on top of the latest state, not the page-load snapshot, so edits made
            // while the request was in flight aren't overwritten.
            save({ ...(latestRef.current ?? stored), exchangeRates: fresh });
          })
          .catch(() => { /* silent — user can refresh manually in Settings */ });
      }
    }
  }, []);

  // ── helpers ──────────────────────────────────────────────────────
  function snapshot(overrides: Partial<AppData> = {}): AppData {
    return { salary: salaryMDL, expenses, categories, activeCurrency, exchangeRates, ...overrides };
  }
  function save(data: AppData) {
    if (!saveData(data)) setNotice('Could not save: browser storage is full or unavailable. Changes will be lost on reload.');
  }
  function persist(overrides: Partial<AppData> = {}) { save(snapshot(overrides)); }

  // ── salary ───────────────────────────────────────────────────────
  function handleSalaryInput(raw: string) {
    setSalaryInput(raw);
    const newMDL = cleanAmount(displayToMDL(parseFloat(raw) || 0, activeCurrency, exchangeRates));
    setSalaryMDL(newMDL);
    persist({ salary: newMDL });
  }

  // Re-express salary in new currency whenever currency or rates change
  useEffect(() => {
    if (salaryMDL > 0) {
      setSalaryInput(mdlToDisplay(salaryMDL, activeCurrency, exchangeRates).toFixed(2));
    }
  }, [activeCurrency, exchangeRates]);

  // ── currency ─────────────────────────────────────────────────────
  function handleCurrencyChange(_: React.MouseEvent, val: CurrencyCode | null) {
    if (!val) return;
    setActiveCurrency(val);
    persist({ activeCurrency: val });
  }

  // ── rates ────────────────────────────────────────────────────────
  function handleRatesChange(rates: ExchangeRates) {
    setExchangeRates(rates);
    persist({ exchangeRates: rates });
  }

  // ── expenses ─────────────────────────────────────────────────────
  function handleExpensesChange(next: Expense[]) {
    setExpenses(next);
    persist({ expenses: next });
  }

  // ── categories ───────────────────────────────────────────────────
  function handleAddCategory(name: string) {
    const usedIndices = new Set(categories.map((c) => c.colorIndex));
    let idx = 0;
    while (usedIndices.has(idx) && idx < 6) idx++;
    const newCat: Category = {
      id: name.toLowerCase().replace(/\s+/g, '-') + '-' + Date.now(),
      name,
      colorIndex: idx % 6,
    };
    const next = [...categories, newCat];
    setCategories(next);
    persist({ categories: next });
  }

  function handleDeleteCategory(catId: string) {
    const nextCats = categories.filter((c) => c.id !== catId);
    const nextExps = expenses.filter((e) => e.category !== catId);
    setCategories(nextCats);
    setExpenses(nextExps);
    persist({ categories: nextCats, expenses: nextExps });
  }

  // ── CSV ──────────────────────────────────────────────────────────
  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    input.value = ''; // allow re-selecting the same file
    if (!file) return;
    try {
      const imported = await importFromCsv(file, categories);
      const hasData = salaryMDL > 0 || expenses.length > 0;
      if (hasData && !window.confirm(
        `Replace your current salary and ${expenses.length} expense(s) with ${imported.expenses.length} expense(s) from "${file.name}"?`,
      )) return;
      // Currency and exchange rates are kept; only salary, expenses and categories change.
      const next: AppData = { ...snapshot(), ...imported };
      setSalaryMDL(next.salary);
      setSalaryInput(next.salary > 0 ? mdlToDisplay(next.salary, next.activeCurrency, next.exchangeRates).toFixed(2) : '');
      setExpenses(next.expenses);
      setCategories(next.categories);
      save(next);
    } catch (err) {
      setNotice(err instanceof CsvImportError ? err.message : 'Failed to import CSV — please check the file format.');
    }
  }

  // ── derived ──────────────────────────────────────────────────────
  const totalEffectiveMDL = expenses.reduce((s, e) => s + e.amount / e.months, 0);
  const sym = CURRENCY_SYMBOLS[activeCurrency];

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />

      <AppBar position="sticky" elevation={1}>
        <Toolbar sx={{ gap: 1, flexWrap: 'wrap' }}>
          <SavingsIcon sx={{ mr: 0.5 }} />
          <Typography variant="h6" sx={{ fontWeight: 600, flexGrow: 1 }}>
            Monthly Expense Tracker
          </Typography>

          {/* Currency switcher */}
          <ToggleButtonGroup
            value={activeCurrency}
            exclusive
            onChange={handleCurrencyChange}
            size="small"
            sx={{
              bgcolor: 'rgba(255,255,255,0.15)',
              '& .MuiToggleButton-root': { color: 'white', borderColor: 'rgba(255,255,255,0.3)', px: 1.5, py: 0.4 },
              '& .Mui-selected': { bgcolor: 'rgba(255,255,255,0.3) !important', color: 'white !important' },
            }}
          >
            {(['MDL', 'EUR', 'USD'] as CurrencyCode[]).map((c) => (
              <ToggleButton key={c} value={c}>{c}</ToggleButton>
            ))}
          </ToggleButtonGroup>

          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            <Button color="inherit" size="small" startIcon={<UploadFileIcon />} onClick={() => fileRef.current?.click()}>
              Import
            </Button>
            <Button color="inherit" size="small" startIcon={<DownloadIcon />} onClick={() => exportToCsv(snapshot())}>
              Export
            </Button>
            <Tooltip title="Settings — exchange rates & categories">
              <IconButton color="inherit" size="small" onClick={() => setSettingsOpen(true)}>
                <SettingsIcon />
              </IconButton>
            </Tooltip>
          </Stack>
          <input ref={fileRef} type="file" accept=".csv" hidden onChange={handleImport} />
        </Toolbar>
      </AppBar>

      <Container maxWidth="xl" sx={{ py: 3 }}>
        {/* Salary bar */}
        <Paper sx={{ p: 2, mb: 3, display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, minWidth: 140 }}>
            Monthly Salary
          </Typography>
          <TextField
            value={salaryInput}
            onChange={(e) => handleSalaryInput(e.target.value)}
            type="number"
            size="small"
            placeholder="0"
            slotProps={{
              htmlInput: { min: 0, step: 100 },
              input: { startAdornment: <InputAdornment position="start">{sym}</InputAdornment> },
            }}
            sx={{ maxWidth: 220 }}
          />
          {salaryMDL > 0 && (
            <Box sx={{ ml: 'auto', textAlign: 'right' }}>
              <Typography variant="caption" color="text.secondary">Monthly total spent</Typography>
              <Typography sx={{ fontWeight: 600 }}>
                {formatAmt(totalEffectiveMDL, activeCurrency, exchangeRates)}
                &nbsp;/&nbsp;
                {formatAmt(salaryMDL, activeCurrency, exchangeRates)}
              </Typography>
            </Box>
          )}
        </Paper>

        {/* Two-column layout */}
        <Grid container spacing={3} sx={{ alignItems: 'flex-start' }}>
          <Grid size={{ xs: 12, md: 5 }}>
            <ExpenseChart
              salary={salaryMDL}
              expenses={expenses}
              categories={categories}
              activeCurrency={activeCurrency}
              exchangeRates={exchangeRates}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 7 }}>
            <ExpenseTable
              salary={salaryMDL}
              expenses={expenses}
              categories={categories}
              activeCurrency={activeCurrency}
              exchangeRates={exchangeRates}
              onChange={handleExpensesChange}
            />
          </Grid>
        </Grid>
      </Container>

      <Snackbar open={notice !== null} autoHideDuration={8000} onClose={() => setNotice(null)}>
        <Alert severity="error" onClose={() => setNotice(null)} variant="filled">{notice}</Alert>
      </Snackbar>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        exchangeRates={exchangeRates}
        onRatesChange={handleRatesChange}
        categories={categories}
        expenses={expenses}
        onDeleteCategory={handleDeleteCategory}
        onAddCategory={handleAddCategory}
      />
    </ThemeProvider>
  );
}
