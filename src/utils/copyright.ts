// The footer's copyright line, worded as on after_works and sugidama.
//
// The site is static, so the year is the build's. It is taken in Japan time, where the site is
// built for: a build on a UTC machine (CI) before 09:00 on New Year's Day would otherwise still
// carry the old year.
const YEAR_IN_JAPAN = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Tokyo', year: 'numeric' })

export const getYearInJapan = (date: Date): number => Number(YEAR_IN_JAPAN.format(date))

export const getCopyright = (date: Date = new Date()): string =>
  `Copyright © ${getYearInJapan(date)} NiNE, All rights reserved.`
