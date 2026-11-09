import type { NextConfig } from 'next';
const config: NextConfig = {
  output: process.env.NEXT_STANDALONE === '1' ? 'standalone' : undefined,
  poweredByHeader: false,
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
