/** A date as its day, `2026-12-04`. The works' dates are days, with no time of their own. */
export const formatDate = (date: Date) => date.toISOString().slice(0, 10)
