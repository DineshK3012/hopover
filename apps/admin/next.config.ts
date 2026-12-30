import type { NextConfig } from 'next';

// The staff console: never indexed, never framed, no referrer to other sites.
const config: NextConfig = {
  transpilePackages: ['@hopover/design-tokens'],
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Cache-Control', value: 'no-store' },
    ] }];
  },
};

export default config;
