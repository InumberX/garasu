// The scenes, in the order a click goes through them. Each pairs a moving picture (drawn by the
// shader, by the number in `source`) with the characters that redraw it. The characters are
// listed in any order: the piece measures how much ink each one puts on paper and ranks them
// itself, so a set can be changed without sorting it by hand. A blank cell is always added as
// the lightest step.
export const SCENES = [
  {
    id: 'ink',
    name: '墨流し',
    source: 0,
    characters: '丶・氵水汀沙泳波浪渦湧滝澪濁瀬瀧灘',
  },
  {
    id: 'beads',
    name: '硝子玉',
    source: 1,
    characters: '・ゝくしへつこいうとそちらろるさきあおぬめゆわを',
  },
  {
    id: 'rain',
    name: '雨の波紋',
    source: 2,
    characters: '、一二三士王圭雨雫雪雲零雷電霜霞霧露霰靄',
  },
]

// The most characters a set may hold; the shader keeps room for this many steps.
export const MAX_GLYPHS = 24

// Every character the piece draws, for the font subset.
export const allCharacters = () =>
  [...new Set(SCENES.map(({ characters }) => characters).join(''))].sort().join('')
