import { getViteConfig } from 'astro/config'
// Brings in the `test` field of the Vite config, which vitest adds to Vite's own type.
import type {} from 'vitest/config'

// Astro's own Vite config, so a test can import what the site imports (astro: modules,
// .astro components). The tests mirror the source tree under tests/.
export default getViteConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})
