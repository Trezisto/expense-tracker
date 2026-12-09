import { useState, useEffect, useRef } from 'react';
import {
  Container, Paper, Typography, TextField, Box, Button,
  AppBar, Toolbar, Stack, InputAdornment, Grid,
  ToggleButtonGroup, ToggleButton, IconButton, Tooltip, Snackbar, Alert,
  Menu, MenuItem, ListItemIcon, ListItemText, LinearProgress, useMediaQuery, CircularProgress,
} from '@mui/material';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import DownloadIcon from '@mui/icons-material/Download';
import SavingsIcon from '@mui/icons-material/Savings';
import SettingsIcon from '@mui/icons-material/Settings';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import RefreshIcon from '@mui/icons-material/Refresh';

import ExpenseTable from './components/ExpenseTable';
import ExpenseList from './components/ExpenseList';
import ExpenseChart from './components/ExpenseChart';
import SettingsDialog from './components/SettingsDialog';

import { Expense, Category, CurrencyCode, ExchangeRates, CURRENCY_SYMBOLS, CURRENCIES, AppData, DayRates } from './types';
import { DEFAULT_CATEGORIES, DEFAULT_EXCHANGE_RATES } from './constants';
import { saveData, loadData, cleanAmount } from './utils/storage';
import { exportToCsv, importFromCsv, CsvImportError } from './utils/csv';
import { formatAmt, isStale, fetchLiveRates, fetchRatesOn } from './utils/currency';
import {
  currentSalaryMonth, salaryRateDateFor, salaryRate, salaryToMDL, withDayRates, formatRateDate, formatMonth,
} from './utils/salary';

const theme = createTheme({
  palette: {
    primary: { main: '#1976d2' },
    secondary: { main: '#f57c00' },
    background: { default: '#f0f2f5' },
  },
  typography: { fontFamily: 'Roboto, sans-serif' },
});

export default function App() {
  // Expenses are stored in MDL. Salary is stored as paid (amount + currency) and converted to
  // MDL at the rate of the 5th of the following month; see utils/salary.ts.
  const [salaryAmount, setSalaryAmount] = useState(0);
  const [salaryCurrency, setSalaryCurrency] = useState<CurrencyCode>('MDL');
  const [salaryRates, setSalaryRates] = useState<Record<string, DayRates>>({});
  const [salaryInput, setSalaryInput] = useState('');
  const [rateInput, setRateInput] = useState('');
  const [rateLoading, setRateLoading] = useState(false);
  const rateRequest = useRef<string | null>(null);
  // The salary shown is the latest one whose conversion date has passed (on 9 Dec: November's,
  // at the 5 Dec rate).
  const salaryMonth = currentSalaryMonth();
  const rateDate = salaryRateDateFor(salaryMonth);

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [activeCurrency, setActiveCurrency] = useState<CurrencyCode>('MDL');
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates>(DEFAULT_EXCHANGE_RATES);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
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
      setSalaryAmount(stored.salaryAmount);
      setSalaryCurrency(stored.salaryCurrency);
      setSalaryRates(stored.salaryRates);
      setSalaryInput(stored.salaryAmount > 0 ? String(stored.salaryAmount) : '');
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
            save(snapshot({ ...(latestRef.current ?? stored), exchangeRates: fresh }));
          })
          .catch(() => { /* silent — user can refresh manually in Settings */ });
      }
    }
  }, []);

  // ── helpers ──────────────────────────────────────────────────────
  /** State merged with `overrides`; `salary` (MDL) is always recomputed from the merged fields. */
  function snapshot(overrides: Partial<AppData> = {}): AppData {
    const merged = {
      salaryAmount, salaryCurrency, salaryRates, expenses, categories, activeCurrency, exchangeRates, ...overrides,
    };
    return {
      ...merged,
      salary: salaryToMDL(merged.salaryAmount, merged.salaryCurrency, rateDate, merged.salaryRates, merged.exchangeRates),
    };
  }
  function save(data: AppData) {
    if (!saveData(data)) setNotice('Could not save: browser storage is full or unavailable. Changes will be lost on reload.');
  }
  function persist(overrides: Partial<AppData> = {}) { save(snapshot(overrides)); }

  // ── salary ───────────────────────────────────────────────────────
  const { rate: salaryRateValue, exact: salaryRateExact } = salaryRate(salaryCurrency, rateDate, salaryRates, exchangeRates);
  const salaryMDL = salaryToMDL(salaryAmount, salaryCurrency, rateDate, salaryRates, exchangeRates);

  function handleSalaryInput(raw: string) {
    setSalaryInput(raw);
    const amount = cleanAmount(parseFloat(raw) || 0);
    setSalaryAmount(amount);
    persist({ salaryAmount: amount });
  }

  function handleSalaryCurrency(cur: CurrencyCode) {
    // The number stays as typed: the user is saying which currency they're paid in.
    setSalaryCurrency(cur);
    persist({ salaryCurrency: cur });
  }

  /** Fetch the rates for the conversion date and save them on top of the latest state. */
  function loadSalaryRate(date: string, force = false) {
    if (rateRequest.current === date) return;
    rateRequest.current = date;
    setRateLoading(true);
    fetchRatesOn(date)
      .then(({ USD, EUR }) => {
        const latest = latestRef.current ?? snapshot();
        if (!force && latest.salaryRates[date]) return; // typed in by the user meanwhile
        const nextRates = withDayRates(latest.salaryRates, date, { USD, EUR });
        setSalaryRates(nextRates);
        save(snapshot({ ...latest, salaryRates: nextRates }));
      })
      .catch(() => {
        if (force) setNotice(`Could not fetch the ${formatRateDate(date)} rate. You can type it in instead.`);
      })
      .finally(() => {
        rateRequest.current = null;
        setRateLoading(false);
      });
  }

  // A foreign-currency salary needs the rate of its conversion date; fetch it once and keep it.
  useEffect(() => {
    if (salaryCurrency !== 'MDL' && !salaryRates[rateDate]) loadSalaryRate(rateDate);
  }, [salaryCurrency, rateDate, salaryRates]);

  // Keep the rate field in step with the rate in use, without fighting the user's typing.
  useEffect(() => {
    if (salaryCurrency !== 'MDL' && parseFloat(rateInput) !== salaryRateValue) setRateInput(String(salaryRateValue));
  }, [salaryCurrency, salaryRateValue]);

  function handleRateInput(raw: string) {
    setRateInput(raw);
    const val = parseFloat(raw);
    if (salaryCurrency === 'MDL' || !(val > 0 && Number.isFinite(val))) return;
    const base = salaryRates[rateDate] ?? { USD: exchangeRates.perUnitMDL.USD, EUR: exchangeRates.perUnitMDL.EUR };
    const next = withDayRates(salaryRates, rateDate, { ...base, [salaryCurrency]: val, manual: true });
    setSalaryRates(next);
    persist({ salaryRates: next });
  }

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
      const next: AppData = snapshot({
        salaryAmount: imported.salaryAmount,
        salaryCurrency: imported.salaryCurrency,
        expenses: imported.expenses,
        categories: imported.categories,
      });
      setSalaryAmount(next.salaryAmount);
      setSalaryCurrency(next.salaryCurrency);
      setSalaryInput(next.salaryAmount > 0 ? String(next.salaryAmount) : '');
      setExpenses(next.expenses);
      setCategories(next.categories);
      save(next);
    } catch (err) {
      setNotice(err instanceof CsvImportError ? err.message : 'Failed to import CSV — please check the file format.');
    }
  }

  // ── derived ──────────────────────────────────────────────────────
  const totalEffectiveMDL = expenses.reduce((s, e) => s + e.amount / e.months, 0);
  const remainingMDL = salaryMDL - totalEffectiveMDL;
  const salarySym = CURRENCY_SYMBOLS[salaryCurrency];

  const salaryCurrencyPicker = (
    <TextField
      select
      value={salaryCurrency}
      onChange={(e) => handleSalaryCurrency(e.target.value as CurrencyCode)}
      size={isPhone ? 'medium' : 'small'}
      aria-label="Salary currency"
      slotProps={{ htmlInput: { 'aria-label': 'Salary currency' } }}
      sx={{ width: 96, flexShrink: 0 }}
    >
      {CURRENCIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
    </TextField>
  );

  // For a foreign-currency salary: what it's worth in MDL, and the editable rate behind it.
  const salaryRateLine = salaryCurrency !== 'MDL' && (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {formatMonth(salaryMonth)} salary at the {formatRateDate(rateDate)} rate: 1 {salarySym} =
      </Typography>
      <TextField
        value={rateInput}
        onChange={(e) => handleRateInput(e.target.value)}
        type="number"
        size="small"
        slotProps={{
          htmlInput: { min: 0, step: 'any', inputMode: 'decimal', 'aria-label': `MDL per ${salaryCurrency} on ${rateDate}` },
          input: { endAdornment: <InputAdornment position="end">L</InputAdornment> },
        }}
        sx={{ width: 130 }}
      />
      <Tooltip title={`Fetch the ${formatRateDate(rateDate)} rate again`}>
        <span>
          <IconButton size="small" aria-label="Fetch salary rate" disabled={rateLoading} onClick={() => loadSalaryRate(rateDate, true)}>
            {rateLoading ? <CircularProgress size={18} /> : <RefreshIcon fontSize="small" />}
          </IconButton>
        </span>
      </Tooltip>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        = {formatAmt(salaryMDL, 'MDL', exchangeRates)}
        {!salaryRateExact && ` (today's rate until the ${formatRateDate(rateDate)} rate loads)`}
      </Typography>
    </Box>
  );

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
        {/* Salary bar */}
        {isPhone ? (
          <Paper sx={{ p: 1.5, mb: 1.5 }}>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <TextField
                label="Monthly salary"
                value={salaryInput}
                onChange={(e) => handleSalaryInput(e.target.value)}
                type="number"
                placeholder="0"
                fullWidth
                slotProps={{
                  htmlInput: { min: 0, step: 'any', inputMode: 'decimal' },
                  input: { startAdornment: <InputAdornment position="start">{salarySym}</InputAdornment> },
                }}
              />
              {salaryCurrencyPicker}
            </Box>
            {salaryRateLine && <Box sx={{ mt: 1 }}>{salaryRateLine}</Box>}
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
            <Box sx={{ display: 'flex', gap: 1 }}>
              <TextField
                value={salaryInput}
                onChange={(e) => handleSalaryInput(e.target.value)}
                type="number"
                size="small"
                placeholder="0"
                slotProps={{
                  htmlInput: { min: 0, step: 100, inputMode: 'decimal', 'aria-label': 'Monthly salary' },
                  input: { startAdornment: <InputAdornment position="start">{salarySym}</InputAdornment> },
                }}
                sx={{ maxWidth: 220 }}
              />
              {salaryCurrencyPicker}
            </Box>
            {salaryRateLine}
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
            <ExpenseChart
              salary={salaryMDL}
              expenses={expenses}
              categories={categories}
              activeCurrency={activeCurrency}
              exchangeRates={exchangeRates}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 7 }} sx={{ order: { xs: 1, sm: 0 } }}>
            {isPhone ? (
              <ExpenseList
                salary={salaryMDL}
                expenses={expenses}
                categories={categories}
                activeCurrency={activeCurrency}
                exchangeRates={exchangeRates}
                onChange={handleExpensesChange}
              />
            ) : (
              <ExpenseTable
                salary={salaryMDL}
                expenses={expenses}
                categories={categories}
                activeCurrency={activeCurrency}
                exchangeRates={exchangeRates}
                onChange={handleExpensesChange}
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
