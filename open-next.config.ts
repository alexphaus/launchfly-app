import { defineCloudflareConfig } from '@opennextjs/cloudflare';

export default {
  ...defineCloudflareConfig(),
  // The flag tells next.config.ts this bundle is for Workers, where sharp cannot
  // load. A plain `npm run build` never sets it and keeps the real one.
  buildCommand: 'WORKERS_BUILD=1 npm run build',
};
