// Hopover "Obsidian Glass" tokens, copied from the design kit (layover.css :root, dark theme).
// Keep in step with the kit: change the kit first, then this file.
export const grey = {
  1000: '#000000', 950: '#07080a', 900: '#0c0d0f', 850: '#121316', 800: '#18191d', 750: '#1f2025',
  700: '#26282e', 600: '#373a42', 500: '#565a63', 400: '#8b909a', 300: '#b3b7bf', 200: '#d5d8dd', 100: '#eceef1',
} as const;

export const color = {
  bg: grey[950],
  text1: '#ffffff',
  text2: '#c9ccd2',
  text3: '#9a9fa8', // 7.0:1 on the background
  line1: 'rgba(255,255,255,0.08)',
  line2: 'rgba(255,255,255,0.14)',
  line3: 'rgba(255,255,255,0.28)',
  glass1: 'rgba(255,255,255,0.04)',
  glass2: 'rgba(255,255,255,0.07)',
  glass3: 'rgba(255,255,255,0.11)',
} as const;

/** The kit's silver: a 135° five-stop gradient used for accent words and progress. */
export const silver = {
  colors: ['#ffffff', '#a9aeb7', '#f2f3f5', '#7d828b', '#e6e8eb'] as const,
  locations: [0, 0.28, 0.52, 0.78, 1] as const,
  start: { x: 0, y: 0 },
  end: { x: 1, y: 1 },
};
/** The soft silver edge ("rim") drawn around glass cards. */
export const silverSoft = {
  colors: ['rgba(255,255,255,0.55)', 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0.02)', 'rgba(255,255,255,0.22)'] as const,
  locations: [0, 0.4, 0.6, 1] as const,
};

export const radius = { xs: 8, s: 12, m: 16, l: 22, xl: 30, pill: 999 } as const;
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48 } as const;

/** Font family names as registered by the app (Geist, Geist Mono, Instrument Serif). */
export const font = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
  mono: 'GeistMono_400Regular',
  monoMedium: 'GeistMono_500Medium',
  serifItalic: 'InstrumentSerif_400Regular_Italic',
} as const;

/** Type scale (px, line height as px, letter spacing as px = em × size). */
export const type = {
  display: { fontSize: 44, lineHeight: 45, letterSpacing: -1.54, fontFamily: font.semibold },
  h1: { fontSize: 32, lineHeight: 34.5, letterSpacing: -0.96, fontFamily: font.semibold },
  h2: { fontSize: 24, lineHeight: 27.6, letterSpacing: -0.48, fontFamily: font.semibold },
  h3: { fontSize: 18, lineHeight: 23.4, letterSpacing: -0.18, fontFamily: font.semibold },
  body: { fontSize: 16, lineHeight: 24, fontFamily: font.regular, color: color.text2 },
  small: { fontSize: 14, lineHeight: 20.3, fontFamily: font.regular, color: color.text2 },
  label: { fontSize: 13, lineHeight: 16.9, fontFamily: font.medium, color: color.text3 },
} as const;

export const motion = { fast: 140, base: 240, slow: 420, hero: 720 } as const;
export const layout = { screenPadding: 20, headerHeight: 44, controlHeight: 52, fieldHeight: 56 } as const;
