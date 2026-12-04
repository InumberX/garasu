import type { Preview } from '@storybook/html-vite'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import '@fontsource/shippori-mincho/400.css'
import '@fontsource/zen-kaku-gothic-new/400.css'
import '@fontsource/zen-kaku-gothic-new/500.css'

// The site's own stylesheet, through the same PostCSS config (mixins, custom media, ress).
import '../src/styles/global.css'
import './preview.css'

const preview: Preview = {
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    // Glass needs something behind it to blur: a stand-in for the site's background.
    (story) => {
      const stage = document.createElement('div')
      stage.className = 'sb-stage'
      const content = story()
      if (typeof content === 'string') stage.innerHTML = content
      else stage.append(content)
      return stage
    },
  ],
}

export default preview
