import { createTheme } from '@mui/material/styles';
import type { Shadows } from '@mui/material/styles';

// Only dialogs and bottom sheets may cast a shadow (DESIGN.md section 5).
const shadows = Array.from({ length: 25 }, (_, level) =>
  level === 8 || level === 16 || level === 24 ? '0 8px 24px rgba(22, 43, 77, 0.16)' : 'none',
) as Shadows;

const condensed = '"Barlow Condensed", "Arial Narrow", sans-serif';
const text = '"Source Sans 3", system-ui, sans-serif';

export const theme = createTheme({
  palette: {
    primary: { main: '#162B4D', contrastText: '#FFFFFF' },
    error: { main: '#C8281E' },
    warning: { main: '#F0B400', contrastText: '#162B4D' },
    success: { main: '#2F7D4F' },
    background: { default: '#E8EDEC', paper: '#FBFCFB' },
    text: { primary: '#162B4D', secondary: '#4B5A70' },
    divider: 'rgba(22,43,77,0.14)',
  },
  shape: { borderRadius: 6 },
  shadows,
  typography: {
    fontFamily: text,
    h1: { fontFamily: condensed, fontWeight: 600, fontSize: '2rem', lineHeight: 1.12 },
    h2: { fontFamily: condensed, fontWeight: 600, fontSize: '1.5rem', lineHeight: 1.17 },
    h3: { fontFamily: condensed, fontWeight: 600, fontSize: '1.25rem', lineHeight: 1.2 },
    body1: { fontSize: '1.0625rem', lineHeight: 1.45 },
    body2: { fontSize: '0.9375rem', lineHeight: 1.45 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          minHeight: 52,
          borderRadius: 6,
          textTransform: 'none',
          fontWeight: 600,
          boxShadow: 'none',
          '&:hover': { boxShadow: 'none' },
        },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: 'none' } },
    },
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: '#E8EDEC',
          color: '#162B4D',
        },
        '*:focus-visible': {
          outline: '2px solid #162B4D',
          outlineOffset: '2px',
        },
      },
    },
  },
});
