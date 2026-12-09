import { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField,
  Typography, Box, IconButton, Divider, Alert, CircularProgress, Tooltip,
  List, ListItem, ListItemText, useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import RefreshIcon from '@mui/icons-material/Refresh';
import { ExchangeRates, Category, Expense } from '../types';
import { CATEGORY_PALETTE } from '../constants';
import { fetchLiveRates, isStale } from '../utils/currency';

interface Props {
  open: boolean;
  onClose: () => void;
  exchangeRates: ExchangeRates;
  onRatesChange: (r: ExchangeRates) => void;
  categories: Category[];
  expenses: Expense[];
  /** Removes the category AND all expenses belonging to it. */
  onDeleteCategory: (catId: string) => void;
  onAddCategory: (name: string) => void;
  onRenameCategory: (catId: string, name: string) => void;
}

export default function SettingsDialog({
  open, onClose, exchangeRates, onRatesChange,
  categories, expenses, onDeleteCategory, onAddCategory, onRenameCategory,
}: Props) {
  const [usdVal, setUsdVal] = useState(String(exchangeRates.perUnitMDL.USD));
  const [eurVal, setEurVal] = useState(String(exchangeRates.perUnitMDL.EUR));
  const [fetching, setFetching] = useState(false);
  const [fetchErr, setFetchErr] = useState<string | null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [warnCat, setWarnCat] = useState<Category | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });

  // The dialog stays mounted, so refill the fields from the current rates whenever it opens
  // (rates may have been refreshed at startup or reset since the last time).
  useEffect(() => {
    if (open) {
      setUsdVal(String(exchangeRates.perUnitMDL.USD));
      setEurVal(String(exchangeRates.perUnitMDL.EUR));
      setEditingId(null);
    }
  }, [open, exchangeRates]);

  function applyRate(currency: 'USD' | 'EUR', raw: string) {
    const val = parseFloat(raw);
    if (!isNaN(val) && val > 0) {
      onRatesChange({ ...exchangeRates, perUnitMDL: { ...exchangeRates.perUnitMDL, [currency]: val } });
    }
  }

  async function handleRefresh() {
    setFetching(true);
    setFetchErr(null);
    try {
      const { USD, EUR } = await fetchLiveRates();
      setUsdVal(String(USD));
      setEurVal(String(EUR));
      onRatesChange({ perUnitMDL: { MDL: 1, USD, EUR }, fetchedAt: new Date().toISOString() });
    } catch {
      setFetchErr('Could not reach exchange-rate API. Check your connection.');
    } finally {
      setFetching(false);
    }
  }

  function tryDelete(cat: Category) {
    const count = expenses.filter((e) => e.category === cat.id).length;
    if (count > 0) {
      setWarnCat(cat);
    } else {
      onDeleteCategory(cat.id);
    }
  }

  function confirmDelete() {
    if (warnCat) { onDeleteCategory(warnCat.id); setWarnCat(null); }
  }

  function startRename(cat: Category) {
    setEditingId(cat.id);
    setEditName(cat.name);
  }

  function saveRename() {
    if (editingId && editName.trim()) onRenameCategory(editingId, editName);
    setEditingId(null);
  }

  function addCategory() {
    const name = newCatName.trim();
    if (!name) return;
    onAddCategory(name);
    setNewCatName('');
  }

  const stale = isStale(exchangeRates.fetchedAt);

  return (
    <>
      <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth fullScreen={isPhone}>
        <DialogTitle>Settings</DialogTitle>

        <DialogContent dividers>
          {/* ── Exchange Rates ── */}
          <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 700 }}>Exchange Rates</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
            All amounts are stored in MDL. Rates control how EUR and USD are displayed and entered.
          </Typography>

          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', mb: 1 }}>
            <TextField
              label="1 USD = ? MDL"
              value={usdVal}
              size="small"
              type="number"
              slotProps={{ htmlInput: { min: 0.001, step: 0.001, inputMode: 'decimal' } }}
              onChange={(e) => setUsdVal(e.target.value)}
              onBlur={() => applyRate('USD', usdVal)}
              sx={{ width: { xs: '100%', sm: 170 } }}
            />
            <TextField
              label="1 EUR = ? MDL"
              value={eurVal}
              size="small"
              type="number"
              slotProps={{ htmlInput: { min: 0.001, step: 0.001, inputMode: 'decimal' } }}
              onChange={(e) => setEurVal(e.target.value)}
              onBlur={() => applyRate('EUR', eurVal)}
              sx={{ width: { xs: '100%', sm: 170 } }}
            />
            <Tooltip title={stale ? 'Rates may be outdated — click to refresh' : 'Rates are fresh'}>
              <Box component="span" sx={{ width: { xs: '100%', sm: 'auto' } }}>
                <Button
                  size="small"
                  variant={stale ? 'contained' : 'outlined'}
                  color={stale ? 'warning' : 'primary'}
                  startIcon={fetching ? <CircularProgress size={14} color="inherit" /> : <RefreshIcon />}
                  onClick={handleRefresh}
                  disabled={fetching}
                  fullWidth={isPhone}
                  sx={{ minHeight: { xs: 44, sm: 'auto' } }}
                >
                  {fetching ? 'Fetching…' : 'Refresh'}
                </Button>
              </Box>
            </Tooltip>
          </Box>

          {exchangeRates.fetchedAt && (
            <Typography variant="caption" color="text.secondary">
              Last refreshed: {new Date(exchangeRates.fetchedAt).toLocaleString()}
            </Typography>
          )}
          {!exchangeRates.fetchedAt && (
            <Typography variant="caption" color="text.disabled">
              Using default rates — click Refresh to fetch live rates.
            </Typography>
          )}
          {fetchErr && <Alert severity="error" sx={{ mt: 1 }}>{fetchErr}</Alert>}

          <Divider sx={{ my: 3 }} />

          {/* ── Categories ── */}
          <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 700 }}>Categories</Typography>
          <List dense disablePadding>
            {categories.map((cat) => {
              const palette = CATEGORY_PALETTE[cat.colorIndex % CATEGORY_PALETTE.length];
              const count = expenses.filter((e) => e.category === cat.id).length;
              const editing = editingId === cat.id;
              return (
                <ListItem
                  key={cat.id}
                  disablePadding
                  sx={{ mb: 0.5, px: 1, py: editing ? 0.75 : 0, borderRadius: 1, bgcolor: palette.headerBg, pr: editing ? 1 : 10 }}
                  secondaryAction={editing ? undefined : (
                    <>
                      <Tooltip title="Rename">
                        <IconButton size="small" onClick={() => startRename(cat)} aria-label={`Rename ${cat.name}`}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete">
                        <IconButton edge="end" size="small" color="error" onClick={() => tryDelete(cat)} aria-label={`Delete ${cat.name}`}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </>
                  )}
                >
                  <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: palette.pieFills[0], mr: 1.5, flexShrink: 0 }} />
                  {editing ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flex: 1 }}>
                      <TextField
                        size="small"
                        autoFocus
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveRename();
                          if (e.key === 'Escape') { e.stopPropagation(); setEditingId(null); }
                        }}
                        slotProps={{ htmlInput: { 'aria-label': 'Category name', maxLength: 60 } }}
                        sx={{ flex: 1, bgcolor: 'background.paper' }}
                      />
                      <IconButton size="small" color="primary" onClick={saveRename} disabled={!editName.trim()} aria-label="Save name">
                        <CheckIcon fontSize="small" />
                      </IconButton>
                      <IconButton size="small" onClick={() => setEditingId(null)} aria-label="Cancel rename">
                        <CloseIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  ) : (
                    <ListItemText
                      primary={cat.name}
                      secondary={count > 0 ? `${count} expense${count !== 1 ? 's' : ''}` : 'No expenses yet'}
                      onDoubleClick={() => startRename(cat)}
                      slotProps={{ primary: { sx: { fontWeight: 500, overflowWrap: 'anywhere' } } }}
                    />
                  )}
                </ListItem>
              );
            })}
          </List>

          <Box sx={{ display: 'flex', gap: 1, mt: 1.5, alignItems: 'center' }}>
            <TextField
              size="small"
              placeholder="New category name"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addCategory(); }}
              sx={{ flex: 1 }}
            />
            <Button
              size="small"
              variant="contained"
              startIcon={<AddIcon />}
              onClick={addCategory}
              disabled={!newCatName.trim()}
            >
              Add
            </Button>
          </Box>
        </DialogContent>

        <DialogActions sx={{ px: { xs: 2, sm: 1 }, py: { xs: 1.5, sm: 1 } }}>
          <Button onClick={onClose} variant="contained">Done</Button>
        </DialogActions>
      </Dialog>

      {/* Delete-with-expenses warning */}
      {warnCat && (
        <Dialog open onClose={() => setWarnCat(null)} maxWidth="xs">
          <DialogTitle>Remove "{warnCat.name}"?</DialogTitle>
          <DialogContent>
            <Alert severity="warning" sx={{ mb: 1 }}>
              This category has <strong>{expenses.filter((e) => e.category === warnCat.id).length}</strong> expense(s).
              Deleting it will permanently remove those entries too.
            </Alert>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setWarnCat(null)}>Cancel</Button>
            <Button color="error" variant="contained" onClick={confirmDelete}>Delete anyway</Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}
