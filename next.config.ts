import type { NextConfig } from 'next';

// The back office must never be framed by another site (clickjacking).
const securityHeaders = [
  { key: 'X-Frame-Options',         value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Content-Type-Options',  value: 'nosniff' },
  { key: 'Referrer-Policy',         value: 'strict-origin-when-cross-origin' },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  images: {
    qualities: [75, 90],   // menu photos use 90 so glass, ice and foam stay crisp
    formats: ['image/avif', 'image/webp'],   // AVIF is ~20-50% smaller: faster menu on slow phones
    // Menu photos are requested as /menu-photos/<slug>/<file>?v=<content hash>
    // (see scripts/gen-menu-images.mjs), so any ?v= is allowed there; other images take no query.
    localPatterns: [
      { pathname: '/menu-photos/**' },
      { pathname: '/**', search: '' },
    ],
  },
};

export default nextConfig;
