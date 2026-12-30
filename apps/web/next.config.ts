import type { NextConfig } from 'next';

const config: NextConfig = {
  transpilePackages: ['@hopover/design-tokens'],
  poweredByHeader: false,
  async headers() {
    return [
      // Share pages are private links: never indexed, never cached, no referrer to other sites.
      { source: '/m/:token', headers: [
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'Cache-Control', value: 'no-store' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
      ] },
    ];
  },
};

export default config;
