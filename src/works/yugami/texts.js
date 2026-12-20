// The texts set behind the glass, one at a time. Each is the opening of a poem in the public
// domain, as Aozora Bunko gives it (old kana included). A line is set as one vertical column;
// `{base|reading}` is a word with its reading set beside it as ruby.
export const POEMS = [
  {
    lines: ['わたくしといふ現象は', '仮定された有機交流電燈の', 'ひとつの青い照明です'],
    credit: '宮沢賢治「春と修羅」序',
  },
  {
    lines: [
      '秋の夜は、はるかの{彼方|かなた}に、',
      '小石ばかりの、河原があつて、',
      'それに陽は、さらさらと',
      'さらさらと射してゐるのでありました。',
    ],
    credit: '中原中也「一つのメルヘン」',
  },
  {
    lines: [
      '光る地面に竹が生え、',
      '青竹が生え、',
      '地下には竹の根が生え、',
      '根がしだいにほそらみ、',
    ],
    credit: '萩原朔太郎「竹」',
  },
]

// The characters of a line, with the ruby that goes beside each run: [{ text, ruby }].
export const parseLine = (line) => {
  const runs = []
  const pattern = /\{([^|}]+)\|([^}]+)\}|([^{]+)/g
  for (const match of line.matchAll(pattern)) {
    if (match[3]) runs.push({ text: match[3], ruby: '' })
    else runs.push({ text: match[1], ruby: match[2] })
  }
  return runs
}

// Every character the piece draws, for the font subset.
export const allCharacters = () => {
  const text = POEMS.flatMap(({ lines, credit }) => [
    ...lines.flatMap((line) => parseLine(line).map(({ text, ruby }) => text + ruby)),
    credit,
  ]).join('')
  return [...new Set(text)].sort().join('')
}
