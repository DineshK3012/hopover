import { color } from '@hopover/design-tokens';
import type { Metadata } from 'next';
import { Geist, Geist_Mono, Instrument_Serif } from 'next/font/google';

import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono' });
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: 'italic', variable: '--font-serif' });

// The kit's colours as CSS variables, from the same tokens the app uses (bg, text1 → --bg, --text-1 …).
const vars = Object.entries(color).map(([k, v]) => `--${k.replace(/(\d)/, '-$1')}:${v}`).join(';');

export const metadata: Metadata = { title: 'Hopover', robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${mono.variable} ${serif.variable}`}>
      <head><style>{`:root{${vars}}`}</style></head>
      <body>{children}</body>
    </html>
  );
}
