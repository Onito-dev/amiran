import type { NextConfig } from 'next';
const isDev = process.env.NODE_ENV !== 'production';
// Next's runtime injects inline scripts, so script-src keeps 'unsafe-inline'
// (a nonce setup would remove it). Everything else is locked to this origin.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self' https://payment.zarinpal.com https://sandbox.zarinpal.com",
  "object-src 'none'",
].join('; ');
const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ...(isDev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]),
];
const config: NextConfig = {
  output: process.env.NEXT_STANDALONE === '1' ? 'standalone' : undefined,
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  webpack(config) {
    config.resolve.extensionAlias = { '.js': ['.ts', '.tsx', '.js'] };
    // Windows can keep node_modules on another drive via a directory junction.
    // Next prefixes these absolute client entries with './'; restore the drive path.
    if (process.platform === 'win32') {
      const entry = config.entry;
      const normalize = (value: unknown): unknown => {
        if (typeof value === 'string') return value.replace(/^\.\/([A-Za-z]:[\\/])/, '$1');
        if (Array.isArray(value)) return value.map(normalize);
        if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalize(item)]));
        return value;
      };
      config.entry = async () => normalize(typeof entry === 'function' ? await entry() : entry);
    }
    return config;
  },
};
export default config;
