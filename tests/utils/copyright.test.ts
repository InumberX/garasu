import { describe, expect, it } from 'vitest'

import { getCopyright, getYearInJapan } from '../../src/utils/copyright'

describe('getYearInJapan', () => {
  it('takes the year in Japan time', () => {
    // 2026-12-31 15:00 UTC is already 2027-01-01 00:00 in Japan
    expect(getYearInJapan(new Date('2026-12-31T14:59:59Z'))).toBe(2026)
    expect(getYearInJapan(new Date('2026-12-31T15:00:00Z'))).toBe(2027)
  })
})

describe('getCopyright', () => {
  it('words the line as the sister sites do', () => {
    expect(getCopyright(new Date('2026-12-06T00:00:00+09:00'))).toBe(
      'Copyright © 2026 NiNE, All rights reserved.'
    )
  })
})
