/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      // Same look as basego: Helvetica + Menlo, square corners, flat surfaces
      // with 1px lines instead of soft shadows.
      fontFamily: {
        sans: ['"Helvetica Neue"', 'Helvetica', 'Arial', 'system-ui', 'sans-serif'],
        mono: ['Menlo', '"SF Mono"', 'SFMono-Regular', 'Consolas', '"Liberation Mono"', 'monospace'],
      },
      borderRadius: {
        none: '0',
        sm: '0',
        DEFAULT: '0',
        md: '0',
        lg: '0',
        xl: '0',
        '2xl': '0',
        '3xl': '0',
      },
      // Flat brand: separation comes from 1px borders, not shadows or rings.
      boxShadow: {
        sm: 'none',
        DEFAULT: 'none',
        card: 'none',
        md: 'none',
        lg: 'none',
        xl: 'none',
        '2xl': 'none',
        toast: 'none',
      },
      colors: {
        primary: {
          DEFAULT: 'rgb(var(--color-primary-rgb) / <alpha-value>)',
          dark: 'rgb(var(--color-primary-dark-rgb) / <alpha-value>)',
        },
        sidebar: {
          bg: 'rgb(var(--c-sidebar-bg) / <alpha-value>)',
          text: 'rgb(var(--c-sidebar-text) / <alpha-value>)',
          active: 'rgb(var(--color-primary-rgb) / <alpha-value>)',
        },
        surface: {
          bg: 'rgb(var(--c-bg) / <alpha-value>)',
          card: 'rgb(var(--c-card) / <alpha-value>)',
          hover: 'rgb(var(--c-hover) / <alpha-value>)',
          border: 'rgb(var(--c-border) / <alpha-value>)',
          'border-hover': 'rgb(var(--c-border-hover) / <alpha-value>)',
        },
        // Form controls (inputs, selects, textareas): white in light mode, a
        // slightly deeper tone than the card in dark mode.
        field: 'rgb(var(--c-field) / <alpha-value>)',
        ide: { border: '#33322d', bar: '#1d1b17', muted: '#8c8b85' },
        text: {
          primary: 'rgb(var(--c-text) / <alpha-value>)',
          secondary: 'rgb(var(--c-text-2) / <alpha-value>)',
          tertiary: 'rgb(var(--c-text-3) / <alpha-value>)',
        },
        // Fixed brand accents (not affected by the Settings > Appearance color).
        ink: 'rgb(var(--c-ink) / <alpha-value>)',
        paper: 'rgb(var(--c-paper) / <alpha-value>)',
        accent: 'rgb(var(--c-accent) / <alpha-value>)',
        'on-primary': 'rgb(var(--c-on-primary) / <alpha-value>)',
        danger: 'rgb(var(--c-danger) / <alpha-value>)',
        'danger-bg': 'rgb(var(--c-danger-bg) / <alpha-value>)',
        success: 'rgb(var(--c-success) / <alpha-value>)',
        'success-bg': 'rgb(var(--c-success-bg) / <alpha-value>)',
        warning: 'rgb(var(--c-warning) / <alpha-value>)',
        'warning-bg': 'rgb(var(--c-warning-bg) / <alpha-value>)',
        info: 'rgb(var(--c-info) / <alpha-value>)',
        'info-bg': 'rgb(var(--c-info-bg) / <alpha-value>)',
      },
    },
  },
  plugins: [],
}
