/** @type {import('tailwindcss').Config} */
// Design tokens. Theme: "range of motion" — navy on white, teal
// for action, amber only for what fell short or needs care. Soft,
// layered radii: big panels 28px, controls 16px, buttons fully round.
// CommonJS (.cjs) on purpose: Node 22 caches ES-module configs, so a running
// dev server would never see edits to this file without a restart.
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  safelist: [{ pattern: /^day-(dot|completed|partial|logged|stopped|skipped|unlogged|due|upcoming|rest|paused|none)$/ }], // named from data (program/Week.jsx)
  theme: {
    extend: {
      fontFamily: {
        // Bundled with the site (no third-party font request). Arabic falls to Plex Sans Arabic.
        sans: ['"Bricolage Grotesque Variable"', '"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
        mono: ['"Bricolage Grotesque Variable"', 'ui-monospace', 'monospace'],
      },
      colors: {
        // RehabVision 2.0 palette. Contrast on white: ink 14.5, body 10.4, muted 7.6, accent 4.9
        ink: '#102A43',     // headings, dark controls
        body: '#334155',    // running text
        muted: '#475569',   // secondary text
        rule: '#DCE5ED',    // decorative dividers (never the only edge of a control)
        paper: '#F3F7FC',   // alternate surface
        mist: '#FFFFFF',    // page background
        navy: '#0B2239',    // dark panels
        accent: { DEFAULT: '#087F73', hover: '#06685F', tint: '#E2F3F0', soft: '#A8DCCF' },
        info: { DEFAULT: '#2563EB', tint: '#EAF2FF' },
        amber: { DEFAULT: '#F2B33D', ink: '#854D0E', tint: '#FFF7E6' },
        danger: { DEFAULT: '#B4232C', tint: '#FEF2F2' },
        caution: { DEFAULT: '#854D0E', tint: '#FFF7E6' },
        success: { DEFAULT: '#16734B', tint: '#E4F4EB' },
      },
      borderRadius: {
        xl: '1rem',
        '2xl': '1.25rem',
        '3xl': '1.75rem',
      },
      boxShadow: {
        // tinted with the petrol ink, never neutral grey
        soft: '0 1px 2px rgb(16 42 67 / 0.06), 0 8px 24px -12px rgb(16 42 67 / 0.18)',
        lift: '0 2px 4px rgb(16 42 67 / 0.06), 0 22px 48px -20px rgb(16 42 67 / 0.35)',
        ring: '0 0 0 4px rgb(8 127 115 / 0.18)',
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
        spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'alert-in': {
          '0%': { opacity: '0', transform: 'translateY(-6px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        tick: {
          '0%': { transform: 'scale(1.25)', color: '#087F73' },
          '100%': { transform: 'none' },
        },
        'icon-in': {
          '0%': { opacity: '0', transform: 'rotate(-90deg) scale(0.6)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        'dialog-in': {
          '0%': { opacity: '0', transform: 'translateY(16px) scale(0.96)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        shimmer: {
          '0%': { backgroundPosition: '100% 0' },
          '100%': { backgroundPosition: '-100% 0' },
        },
        'rule-draw': {
          '0%': { transform: 'scaleX(0)' },
          '100%': { transform: 'scaleX(1)' },
        },
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '25%': { transform: 'translateX(-5px)' },
          '50%': { transform: 'translateX(4px)' },
          '75%': { transform: 'translateX(-2px)' },
        },
        pop: {
          '0%': { transform: 'scale(0.6)', opacity: '0' },
          '70%': { transform: 'scale(1.08)', opacity: '1' },
          '100%': { transform: 'scale(1)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.6s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'fade-in': 'fade-in 0.4s ease-out backwards',
        'alert-in': 'alert-in 0.35s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        tick: 'tick 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
        'icon-in': 'icon-in 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
        'dialog-in': 'dialog-in 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)',
        shimmer: 'shimmer 1.4s linear infinite',
        'rule-draw': 'rule-draw 0.7s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        shake: 'shake 0.35s ease-out',
        pop: 'pop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) backwards',
        float: 'float 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
