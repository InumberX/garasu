// The tag vocabulary. A work may only use ids listed here; anything else fails the build
// (src/content.config.ts), so `particle` and `particles` cannot both exist.
export const TAGS = {
  glass: { label: 'glass' },
  optics: { label: 'optics' },
  particles: { label: 'particles' },
  physics: { label: 'physics' },
  raymarching: { label: 'raymarching' },
  simulation: { label: 'simulation' },
  typography: { label: 'typography' },
  water: { label: 'water' },
} as const

export type TagId = keyof typeof TAGS

export const TAG_IDS = Object.keys(TAGS) as [TagId, ...TagId[]]
