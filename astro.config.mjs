import { defineConfig } from 'astro/config'

export default defineConfig({
  site: 'https://garasu.afterworks.jp',
  trailingSlash: 'never',
  build: { format: 'file' },
})
