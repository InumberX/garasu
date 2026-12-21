import { parseLine } from './texts.js'

// Vertical setting (tategaki): each line is a column, read top to bottom, and the columns run
// from right to left. Everything here is in CSS pixels with y down, and touches no DOM, so the
// tests can check it.

// The column pitch, in character sizes: the column itself, room for ruby beside it, and the gap.
export const COLUMN_PITCH = 1.9
// Ruby is set at this fraction of the character size.
export const RUBY_SCALE = 0.42
// The credit, set as a last, smaller column.
export const CREDIT_SCALE = 0.34
const MAX_SIZE = 96
const MIN_SIZE = 14

// Punctuation that sits in the top right of its cell when set vertically, instead of the bottom
// left it takes in horizontal text.
const CORNER = new Set(['、', '。', '，', '．'])
// Brackets and dashes that turn a quarter when set vertically.
const TURN = new Set(['「', '」', '『', '』', '（', '）', 'ー', '―', '…'])

/**
 * Lays a poem out in a box of `width` × `height` with `inset` covered at the bottom.
 * Returns `{ size, glyphs, bounds }`: the character size, every character to draw as
 * `{ ch, x, y, size, corner, turn }`, where (x, y) is the centre of its cell, and the box the
 * characters fill, `{ left, top, right, bottom }`.
 */
export const layoutPoem = (poem, width, height, inset = 0) => {
  const open = Math.max(height - Math.min(inset, height * 0.5), 1)
  const lines = poem.lines.map(parseLine)
  const lengthOf = (runs) => runs.reduce((n, { text }) => n + [...text].length, 0)
  const longest = Math.max(...lines.map(lengthOf), 1)
  const creditLength = [...poem.credit].length
  // as large as fits: the longest column in 78% of the open height, all the columns (and the
  // credit's narrow one) in 82% of the width
  const columns = lines.length * COLUMN_PITCH + CREDIT_SCALE * 2
  let size = Math.min((open * 0.78) / longest, (width * 0.82) / columns, MAX_SIZE)
  // the credit must fit too, beside the bottom of the block
  size = Math.max(Math.min(size, (open * 0.78) / (creditLength * CREDIT_SCALE)), MIN_SIZE)

  const blockWidth = (lines.length - 1) * COLUMN_PITCH * size + size + CREDIT_SCALE * size * 2.1
  const blockHeight = longest * size
  const right = (width + blockWidth) / 2 - size / 2
  const top = (open - blockHeight) / 2

  const glyphs = []
  const place = (ch, x, y, glyphSize) =>
    glyphs.push({ ch, x, y, size: glyphSize, corner: CORNER.has(ch), turn: TURN.has(ch) })

  lines.forEach((runs, column) => {
    const x = right - column * COLUMN_PITCH * size
    let index = 0
    for (const { text, ruby } of runs) {
      const chars = [...text]
      const start = top + index * size
      chars.forEach((ch, i) => place(ch, x, start + (i + 0.5) * size, size))
      if (ruby) {
        // the reading beside the word, centred on it, at its right
        const rubySize = size * RUBY_SCALE
        const readings = [...ruby]
        const middle = start + (chars.length * size) / 2
        const first = middle - (readings.length * rubySize) / 2
        const rx = x + size / 2 + rubySize * 0.6
        readings.forEach((ch, i) => place(ch, rx, first + (i + 0.5) * rubySize, rubySize))
      }
      index += chars.length
    }
  })

  // the credit: a narrow column left of the last line, ending at the bottom of the block
  const creditSize = size * CREDIT_SCALE
  const creditX = right - (lines.length - 1) * COLUMN_PITCH * size - size / 2 - creditSize * 1.6
  const creditTop = top + blockHeight - creditLength * creditSize
  ;[...poem.credit].forEach((ch, i) =>
    place(ch, creditX, creditTop + (i + 0.5) * creditSize, creditSize)
  )

  const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
  for (const { x, y, size: glyphSize } of glyphs) {
    bounds.left = Math.min(bounds.left, x - glyphSize / 2)
    bounds.right = Math.max(bounds.right, x + glyphSize / 2)
    bounds.top = Math.min(bounds.top, y - glyphSize / 2)
    bounds.bottom = Math.max(bounds.bottom, y + glyphSize / 2)
  }
  return { size, glyphs, bounds }
}
