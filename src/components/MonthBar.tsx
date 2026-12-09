import { Paper, Typography, IconButton, ToggleButtonGroup, ToggleButton, Box, Tooltip } from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { MonthKey, addMonths, formatMonth } from '../utils/months';

interface Props {
  month: MonthKey;
  current: MonthKey;
  onChange: (m: MonthKey) => void;
}

/** Picks the month the page shows: arrows to browse, quick buttons for this and next month. */
export default function MonthBar({ month, current, onChange }: Props) {
  const next = addMonths(current, 1);
  const quick = month === current ? 'this' : month === next ? 'next' : null;

  return (
    <Paper
      sx={{
        p: { xs: 1, sm: 1.5 }, mb: { xs: 1.5, sm: 3 },
        display: 'flex', alignItems: 'center', gap: { xs: 0.5, sm: 1.5 }, flexWrap: 'wrap',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', flexGrow: 1, minWidth: 0 }}>
        <Tooltip title="Previous month">
          <IconButton aria-label="Previous month" onClick={() => onChange(addMonths(month, -1))}>
            <ChevronLeftIcon />
          </IconButton>
        </Tooltip>
        <Typography
          variant="h6"
          component="h2"
          aria-live="polite"
          sx={{ fontWeight: 600, textAlign: 'center', flexGrow: { xs: 1, sm: 0 }, minWidth: { sm: 190 } }}
        >
          {formatMonth(month)}
        </Typography>
        <Tooltip title="Next month">
          <IconButton aria-label="Next month" onClick={() => onChange(addMonths(month, 1))}>
            <ChevronRightIcon />
          </IconButton>
        </Tooltip>
      </Box>
      <ToggleButtonGroup
        value={quick}
        exclusive
        size="small"
        aria-label="Jump to month"
        onChange={(_, v: 'this' | 'next' | null) => { if (v) onChange(v === 'this' ? current : next); }}
        sx={{ flexGrow: { xs: 1, sm: 0 }, '& .MuiToggleButton-root': { flexGrow: 1, px: 1.5, minHeight: { xs: 40, sm: 'auto' } } }}
      >
        <ToggleButton value="this">This month</ToggleButton>
        <ToggleButton value="next">Upcoming month</ToggleButton>
      </ToggleButtonGroup>
    </Paper>
  );
}
