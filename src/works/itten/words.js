// The characters the piece hides, in the order they come. `tints` are the colours of the glass
// (sRGB) across the character, from its left edge to its right; `from` is where its one place
// is: how high above the floor the eye stands (degrees).
export const WORDS = [
  { character: '虹', tints: ['#e5484d', '#f2a02e', '#37a862', '#2f7fd6', '#7a4fc4'], from: 9 },
  { character: '花', tints: ['#f0607a', '#d8327c', '#a43a9e'], from: 16 },
  { character: '海', tints: ['#27a7a0', '#1c7fc0', '#2b4fb0'], from: 5 },
  { character: '灯', tints: ['#f5b52e', '#ee7a26', '#d9402f'], from: 13 },
  { character: '森', tints: ['#9bb52f', '#3f9d4e', '#12796a'], from: 7 },
  { character: '月', tints: ['#5f6fd0', '#3f4fae', '#2c2f7a'], from: 20 },
]

export const allCharacters = () => WORDS.map(({ character }) => character).join('')

// Every character breaks its own way, the same on every visit.
export const seedOf = (index) => 11 + index * 17
