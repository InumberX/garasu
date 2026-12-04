import type { StorybookConfig } from '@storybook/html-vite'

// The stories show the shared surfaces of src/styles/global.css (plates, buttons, chips, type).
// The .astro components are not here: Astro compiles a component for the server only, so the
// browser build Storybook makes gets nothing to render (see CLAUDE.md).
const config: StorybookConfig = {
  stories: ['../stories/**/*.stories.ts'],
  addons: ['@storybook/addon-docs'],
  framework: { name: '@storybook/html-vite', options: {} },
  staticDirs: ['../public'],
}

export default config
