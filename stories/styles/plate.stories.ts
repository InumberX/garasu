import type { Meta, StoryObj } from '@storybook/html-vite'

// Glass that is read: a rectangle with no drop shadow.
const meta: Meta = {
  title: 'styles/Plate',
}
export default meta

type Story = StoryObj

const TEXT =
  'ゆっくり変形するガラスの塊が、周囲を巡る約九万個の粒子と光の輪を、色に分けながら屈折させます。'

export const Default: Story = {
  render: () => `
    <div class="plate" style="max-width: 420px; padding: 24px">
      <p class="mono muted">refraction</p>
      <p style="font-size: 14px; line-height: 1.9; margin-top: 10px">${TEXT}</p>
    </div>`,
}

// For body text: a little more opaque, so it stays readable over colour.
export const Text: Story = {
  render: () => `
    <section class="plate plate--text" style="max-width: 640px; padding: 40px">
      <h2 class="serif" style="font-size: 28px; letter-spacing: 0.08em">概要</h2>
      <p style="font-size: 16px; line-height: 2.1; margin-top: 24px">${TEXT}</p>
    </section>`,
}
