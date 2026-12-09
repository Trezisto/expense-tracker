import { useState, useEffect, useRef } from 'react';
import {
  Container, Paper, Typography, TextField, Box, Button,
  AppBar, Toolbar, Stack, InputAdornment, Grid,
  ToggleButtonGroup, ToggleButton, IconButton, Tooltip, Snackbar, Alert,
  Menu, MenuItem, ListItemIcon, ListItemText, LinearProgress, useMediaQuery,
} from '@mui/material';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import DownloadIcon from '@mui/icons-material/Download';
import SavingsIcon from '@mui/icons-material/Savings';
import SettingsIcon from '@mui/icons-material/Settings';
import MoreVertIcon from '@mui/icons-material/MoreVert';

import ExpenseTable from './components/ExpenseTable';
import ExpenseList from './components/ExpenseList';
import ExpenseChart from './components/ExpenseChart';
import SettingsDialog from './components/SettingsDialog';
import MonthBar from './components/MonthBar';
import MonthPayments from './components/MonthPayments';
import { MonthKey, currentMonth, addMonths, isActiveIn } from './utils/months';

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
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  // Month being viewed. Not saved: the page always opens on the current month.
  const [thisMonth] = useState<MonthKey>(currentMonth);
  const [viewMonth, setViewMonth] = useState<MonthKey>(thisMonth);
  // Phones (< 600px) get the compact header, the card list and full-screen dialogs.
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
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

  // The table and list only see the expenses of the viewed month. Merge their edits back into
  // the full list, keeping the hidden ones and the original order.
  function handleMonthExpensesChange(nextVisible: Expense[]) {
    const byId = new Map(nextVisible.map((e) => [e.id, e]));
    const known = new Set(expenses.map((e) => e.id));
    const merged = expenses.flatMap((e) => {
      if (!isActiveIn(e, viewMonth)) return [e];
      const updated = byId.get(e.id);
      return updated ? [updated] : []; // missing = deleted
    });
    handleExpensesChange([...merged, ...nextVisible.filter((e) => !known.has(e.id))]);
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
  const monthExpenses = expenses.filter((e) => isActiveIn(e, viewMonth));
  const totalEffectiveMDL = monthExpenses.reduce((s, e) => s + e.amount / e.months, 0);
  const relative = viewMonth === thisMonth ? 'this' : viewMonth === addMonths(thisMonth, 1) ? 'next' : null;
  const remainingMDL = salaryMDL - totalEffectiveMDL;
  const sym = CURRENCY_SYMBOLS[activeCurrency];

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />

      <AppBar position="sticky" elevation={1}>
        <Toolbar sx={{ gap: 1, flexWrap: { xs: 'nowrap', sm: 'wrap' }, px: { xs: 1.5, sm: 3 } }}>
          <SavingsIcon sx={{ mr: 0.5 }} />
          <Typography variant="h6" noWrap sx={{ fontWeight: 600, flexGrow: 1, minWidth: 0 }}>
            {isPhone ? 'Expenses' : 'Monthly Expense Tracker'}
          </Typography>

          {/* Currency switcher */}
          <ToggleButtonGroup
            value={activeCurrency}
            exclusive
            onChange={handleCurrencyChange}
            size="small"
            aria-label="Display currency"
            sx={{
              bgcolor: 'rgba(255,255,255,0.15)',
              flexShrink: 0,
              '& .MuiToggleButton-root': {
                color: 'white', borderColor: 'rgba(255,255,255,0.3)',
                px: { xs: 1, sm: 1.5 }, py: 0.4, minHeight: { xs: 36, sm: 'auto' },
              },
              '& .Mui-selected': { bgcolor: 'rgba(255,255,255,0.3) !important', color: 'white !important' },
            }}
          >
            {(['MDL', 'EUR', 'USD'] as CurrencyCode[]).map((c) => (
              <ToggleButton key={c} value={c}>{c}</ToggleButton>
            ))}
          </ToggleButtonGroup>

          {isPhone ? (
            <>
              <IconButton color="inherit" edge="end" aria-label="More actions" onClick={(e) => setMenuAnchor(e.currentTarget)}>
                <MoreVertIcon />
              </IconButton>
              <Menu
                anchorEl={menuAnchor}
                open={menuAnchor !== null}
                onClose={() => setMenuAnchor(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              >
                <MenuItem onClick={() => { setMenuAnchor(null); fileRef.current?.click(); }}>
                  <ListItemIcon><UploadFileIcon fontSize="small" /></ListItemIcon>
                  <ListItemText>Import CSV</ListItemText>
                </MenuItem>
                <MenuItem onClick={() => { setMenuAnchor(null); exportToCsv(snapshot()); }}>
                  <ListItemIcon><DownloadIcon fontSize="small" /></ListItemIcon>
                  <ListItemText>Export CSV</ListItemText>
                </MenuItem>
                <MenuItem onClick={() => { setMenuAnchor(null); setSettingsOpen(true); }}>
                  <ListItemIcon><SettingsIcon fontSize="small" /></ListItemIcon>
                  <ListItemText>Settings</ListItemText>
                </MenuItem>
              </Menu>
            </>
          ) : (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              <Button color="inherit" size="small" startIcon={<UploadFileIcon />} onClick={() => fileRef.current?.click()}>
                Import
              </Button>
              <Button color="inherit" size="small" startIcon={<DownloadIcon />} onClick={() => exportToCsv(snapshot())}>
                Export
              </Button>
              <Tooltip title="Settings — exchange rates & categories">
                <IconButton color="inherit" size="small" aria-label="Settings" onClick={() => setSettingsOpen(true)}>
                  <SettingsIcon />
                </IconButton>
              </Tooltip>
            </Stack>
          )}
          <input ref={fileRef} type="file" accept=".csv" hidden onChange={handleImport} />
        </Toolbar>
      </AppBar>

      <Container maxWidth="xl" sx={{ py: { xs: 1.5, sm: 3 }, px: { xs: 1, sm: 3 } }}>
        <MonthBar month={viewMonth} current={thisMonth} onChange={setViewMonth} />

        {/* Salary bar */}
        {isPhone ? (
          <Paper sx={{ p: 1.5, mb: 1.5 }}>
            <TextField
              label="Monthly salary"
              value={salaryInput}
              onChange={(e) => handleSalaryInput(e.target.value)}
              type="number"
              placeholder="0"
              fullWidth
              slotProps={{
                htmlInput: { min: 0, step: 'any', inputMode: 'decimal' },
                input: { startAdornment: <InputAdornment position="start">{sym}</InputAdornment> },
              }}
            />
            {salaryMDL > 0 && (
              <Box sx={{ mt: 1.5 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    Spent <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>{formatAmt(totalEffectiveMDL, activeCurrency, exchangeRates)}</Box>
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    Left{' '}
                    <Box component="span" sx={{ fontWeight: 600, color: remainingMDL >= 0 ? 'success.main' : 'error.main' }}>
                      {formatAmt(remainingMDL, activeCurrency, exchangeRates)}
                    </Box>
                  </Typography>
                </Box>
                <LinearProgress
                  variant="determinate"
                  value={Math.min(100, (totalEffectiveMDL / salaryMDL) * 100)}
                  color={remainingMDL >= 0 ? 'primary' : 'error'}
                  aria-label="Share of salary spent"
                  sx={{ mt: 0.75, height: 8, borderRadius: 4 }}
                />
              </Box>
            )}
          </Paper>
        ) : (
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
                htmlInput: { min: 0, step: 100, inputMode: 'decimal' },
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
        )}

        {/* Two-column layout on desktop; on phones the list comes before the chart */}
        <Grid container spacing={{ xs: 1.5, sm: 3 }} sx={{ alignItems: 'flex-start' }}>
          <Grid size={{ xs: 12, md: 5 }} sx={{ order: { xs: 2, sm: 0 } }}>
            <MonthPayments
              month={viewMonth}
              relative={relative}
              salary={salaryMDL}
              expenses={expenses}
              categories={categories}
              activeCurrency={activeCurrency}
              exchangeRates={exchangeRates}
            />
            <ExpenseChart
              salary={salaryMDL}
              expenses={monthExpenses}
              categories={categories}
              activeCurrency={activeCurrency}
              exchangeRates={exchangeRates}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 7 }} sx={{ order: { xs: 1, sm: 0 } }}>
            {isPhone ? (
              <ExpenseList
                salary={salaryMDL}
                expenses={monthExpenses}
                categories={categories}
                activeCurrency={activeCurrency}
                exchangeRates={exchangeRates}
                month={viewMonth}
                onChange={handleMonthExpensesChange}
              />
            ) : (
              <ExpenseTable
                salary={salaryMDL}
                expenses={monthExpenses}
                categories={categories}
                activeCurrency={activeCurrency}
                exchangeRates={exchangeRates}
                month={viewMonth}
                onChange={handleMonthExpensesChange}
              />
            )}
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
