// Where the camera stands around the glass, as angles (radians): yaw about the vertical, and
// pitch above the horizontal. The one place a character is read from is such a pair too.

const TAU = Math.PI * 2

/** The turn from b to a, the short way round. */
export const turnBetween = (a, b) => {
  const turn = (((a - b) % TAU) + TAU) % TAU
  return turn > Math.PI ? turn - TAU : turn
}

/** The angle between the directions of two views. */
export const angleBetween = (a, b) => {
  const cos =
    Math.sin(a.pitch) * Math.sin(b.pitch) +
    Math.cos(a.pitch) * Math.cos(b.pitch) * Math.cos(a.yaw - b.yaw)
  return Math.acos(Math.min(Math.max(cos, -1), 1))
}

const smoothstep = (from, to, x) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1)
  return t * t * (3 - 2 * t)
}

// Within the first angle the character counts as in place; past the second it is broken.
const IN_PLACE = 0.01
const BROKEN = 0.17

/** How far the shards have come together: 1 at the one place, 0 away from it. */
export const alignment = (view, place) =>
  1 - smoothstep(IN_PLACE, BROKEN, angleBetween(view, place))

// Left alone, the camera swings from one side of the place to the other. The cube of the
// cosine is flat where it crosses zero, so it lingers where the character can be read.
const SWING_YAW = 1.25
const SWING_PITCH = 0.2
const SWING_SPEED = 0.26

/** The camera's offset from the place, `t` seconds into its swing. It starts at the far end. */
export const swing = (t, side) => {
  const wave = Math.cos(t * SWING_SPEED) ** 3
  return { yaw: side * SWING_YAW * wave, pitch: SWING_PITCH * wave * wave }
}
