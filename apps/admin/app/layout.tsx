import { color } from '@hopover/design-tokens';
import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';

import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono' });

// The kit's colours as CSS variables, from the same tokens the app uses.
const vars = Object.entries(color).map(([k, v]) => `--${k.replace(/(\d)/, '-$1')}:${v}`).join(';');

export const metadata: Metadata = { title: 'Hopover Admin', robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${mono.variable}`}>
      <head><style>{`:root{${vars}}`}</style></head>
      <body>{children}</body>
    </html>
  );
}
