"use client";

import { createTheme } from "@mui/material/styles";

// Palette taken from the FECG Trossingen website (Material 3 tokens).
export const colors = {
  primary: "#006780",
  accent: "#1eb1c6",
  accentLow: "#eaf3f5",
  secondary: "#655d56",
  tertiary: "#6a5d44",
  error: "#ba1a1a",
  surface: "#fafafa",
  surfaceLow: "#f3f3f3",
  surfaceContainer: "#e9e9eb",
  surfaceHigh: "#e0e0e3",
  onSurface: "#1c1c19",
  onSurfaceVariant: "#3d484e",
  outline: "#6d797e",
  outlineVariant: "#bcc8cf",
  footer: "#1a1a1a",
  // song synchronization: status dots and the rule between list rows
  statusConflict: "#ba1a1a",
  statusLocalChanged: "#d9730d",
  statusRemoteNewer: "#1eb1c6",
  statusRemoteOnly: "#6d797e",
  statusLocalOnly: "#655d56",
  statusInSync: "#2e7d32",
  rowDivider: "#eef0f1",
};

/** Keyboard focus ring for buttons and links (the ripple alone is not visible enough). */
// primary teal: about 6:1 on white and on the grey ground (the cyan accent is below the 3:1 a focus indicator needs)
const focusRing = { outline: `2px solid ${colors.primary}`, outlineOffset: 2 };

const fontFamily = 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

const theme = createTheme({
  cssVariables: true,
  palette: {
    primary: { main: colors.primary, contrastText: "#ffffff" },
    secondary: { main: colors.secondary },
    error: { main: colors.error },
    background: { default: colors.surfaceLow, paper: "#ffffff" },
    text: { primary: colors.onSurface, secondary: colors.onSurfaceVariant },
    divider: colors.outlineVariant,
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily,
    h1: { fontWeight: 700 },
    h2: { fontWeight: 700 },
    h3: { fontWeight: 700 },
    h4: { fontWeight: 700 },
    h5: { fontWeight: 700 },
    h6: { fontWeight: 700 },
    button: { textTransform: "none", fontWeight: 600 },
  },
  components: {
    MuiButtonBase: {
      styleOverrides: { root: { "&.Mui-focusVisible": focusRing } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 10, textTransform: "none", fontWeight: 600 },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { borderRadius: 12, backgroundImage: "none" } },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0, color: "inherit" },
      styleOverrides: {
        root: {
          backgroundColor: "rgba(255,255,255,0.6)",
          backdropFilter: "blur(12px)",
          color: colors.onSurface,
          borderBottom: "1px solid rgba(0,0,0,0.1)",
          borderRadius: 0,
        },
      },
    },
    MuiCheckbox: {
      styleOverrides: {
        root: {
          color: colors.outline,
          "&.Mui-checked, &.MuiCheckbox-indeterminate": { color: colors.accent },
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          "&.Mui-selected": {
            backgroundColor: colors.accentLow,
            boxShadow: `inset 3px 0 0 ${colors.accent}`,
          },
          "&.Mui-selected:hover": { backgroundColor: "#dcecef" },
        },
      },
    },
    MuiListSubheader: {
      styleOverrides: {
        root: {
          fontWeight: 700,
          color: colors.onSurface,
          backgroundColor: "transparent",
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          backgroundColor: "#ffffff",
          "& .MuiOutlinedInput-notchedOutline": { borderColor: colors.outlineVariant },
        },
      },
    },
    MuiLink: {
      defaultProps: { underline: "hover" },
      styleOverrides: { root: { "&.Mui-focusVisible, &:focus-visible": { ...focusRing, borderRadius: 2 } } },
    },
    MuiDivider: {
      styleOverrides: { root: { borderColor: colors.outlineVariant } },
    },
    MuiAlert: {
      styleOverrides: { root: { borderRadius: 8 } },
    },
  },
});

export default theme;
