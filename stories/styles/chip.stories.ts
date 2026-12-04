import type { Meta, StoryObj } from '@storybook/html-vite'

// A tag. As a filter it is a toggle: selected, it loses its shadow and stays sunk.
const meta: Meta = {
  title: 'styles/Chip',
}
export default meta

type Story = StoryObj

export const Link: Story = {
  render: () => `<a class="chip lift" href="#">glass</a>`,
}

export const Filter: Story = {
  render: () => {
    const group = document.createElement('div')
    group.className = 'sb-row'
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', 'タグで絞り込む')
    for (const [label, pressed] of [
      ['glass', true],
      ['particles', false],
    ] as const) {
      const chip = document.createElement('button')
      chip.type = 'button'
      chip.className = 'chip lift'
      chip.textContent = label
      chip.setAttribute('aria-pressed', String(pressed))
      chip.addEventListener('click', () => {
        chip.setAttribute('aria-pressed', String(chip.getAttribute('aria-pressed') !== 'true'))
      })
      group.append(chip)
    }
    return group
  },
}
