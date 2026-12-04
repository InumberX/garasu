import type { Meta, StoryObj } from '@storybook/html-vite'

// Glass that is pressed: it casts a shadow, rises on hover and sinks when pressed.
const meta: Meta = {
  title: 'styles/Button',
}
export default meta

type Story = StoryObj

export const Default: Story = {
  render: () =>
    `<a class="button lift" href="#">すべての作品を見る <span aria-hidden="true">→</span></a>`,
}

export const Primary: Story = {
  render: () =>
    `<a class="button button--primary lift" href="#">作品を見る <span aria-hidden="true">↓</span></a>`,
}

export const Arrow: Story = {
  render: () => `<span class="arrow" aria-hidden="true">→</span>`,
}

// Pressed and read side by side: only the pieces that can be pressed have a shadow.
export const BesideAPlate: Story = {
  render: () => `
    <div class="sb-row">
      <div class="plate" style="padding: 16px 24px">読むだけの板</div>
      <a class="button lift" href="#">押せるボタン</a>
      <a class="button button--primary lift" href="#">主要なボタン</a>
    </div>`,
}
