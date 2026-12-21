// Ranking characters by how dark they look. A character set is drawn once, each glyph alone, and
// the ink it leaves (the sum of its coverage) decides its place: the shader then picks, for each
// cell, the glyph whose ink is closest to how dark the picture is there.

/**
 * Takes the ink of each glyph, in the order of the set, and returns the order to lay them out in
 * (lightest first) and each one's ink as a fraction of the darkest, in that order. A blank, with
 * no ink, is not among them: the shader adds it as step 0.
 */
export const rankGlyphs = (inks) => {
  const order = inks.map((_, index) => index).sort((a, b) => inks[a] - inks[b] || a - b)
  const darkest = Math.max(...inks, 0)
  const levels = order.map((index) => (darkest > 0 ? inks[index] / darkest : 0))
  return { order, levels }
}

/**
 * Index into the ranked glyphs (0 for a blank, 1 for the lightest glyph) whose ink is closest
 * to `darkness`, from 0 (white) to 1 (as dark as the darkest glyph). The shader does the same.
 */
export const pickLevel = (levels, darkness) => {
  let best = 0
  let bestDistance = darkness
  levels.forEach((level, index) => {
    const distance = Math.abs(level - darkness)
    if (distance < bestDistance) {
      best = index + 1
      bestDistance = distance
    }
  })
  return best
}

// How large a glyph is set in its cell.
export const GLYPH_SCALE = 0.94

// The size (CSS px) glyphs are measured at: large enough that the ink of thin strokes counts.
const MEASURE = 64

/** The ink of each character, set in `family`, measured on a canvas. */
export const measureInk = (characters, family) => {
  const surface = document.createElement('canvas')
  surface.width = MEASURE
  surface.height = MEASURE
  const ctx = surface.getContext('2d', { willReadFrequently: true })
  ctx.font = `${MEASURE * GLYPH_SCALE}px ${family}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  return [...characters].map((ch) => {
    ctx.clearRect(0, 0, MEASURE, MEASURE)
    ctx.fillText(ch, MEASURE / 2, MEASURE / 2)
    const { data } = ctx.getImageData(0, 0, MEASURE, MEASURE)
    let ink = 0
    for (let i = 3; i < data.length; i += 4) ink += data[i]
    return ink / 255
  })
}
