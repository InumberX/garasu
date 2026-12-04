import type { Meta, StoryObj } from '@storybook/html-vite'

// The three faces: Mincho for titles, mono for numbers and techniques, Gothic for text.
const meta: Meta = {
  title: 'styles/Typography',
}
export default meta

type Story = StoryObj

export const Faces: Story = {
  render: () => `
    <div>
      <p class="sb-label">.serif</p>
      <p class="serif" style="font-size: 56px; letter-spacing: 0.06em">硝子 MYRIAD</p>
    </div>
    <div>
      <p class="sb-label">.mono</p>
      <p class="mono">No.001 · 2026 · refraction / particles</p>
      <p class="mono muted">.mono.muted</p>
    </div>
    <div>
      <p class="sb-label">body</p>
      <p style="font-size: 16px; line-height: 2.1; max-width: 40em">
        光を通し、曲げ、色に分ける。garasu は、ブラウザの中でその場で描かれる 3DCG とシェーダー作品の展示室です。
      </p>
    </div>`,
}
