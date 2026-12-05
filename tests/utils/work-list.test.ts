import { describe, expect, it } from 'vitest'

import { toWorkList } from '../../src/utils/work-list'

const work = (id: string, date: string, title = id) => ({
  id,
  data: { title, publishedAt: new Date(date), tags: ['glass'] },
})
const WORKS = [
  work('second', '2026-02-01'),
  work('third', '2026-03-01'),
  work('first', '2026-01-01'),
]
const EN = [
  { id: 'first', data: { title: 'First' } },
  { id: 'third', data: { title: 'Third' } },
]

describe('toWorkList', () => {
  it('lists every work in Japanese, newest first, numbered from the oldest', () => {
    const list = toWorkList(WORKS, EN, 'ja')
    expect(list.map((item) => [item.id, item.number])).toEqual([
      ['third', '003'],
      ['second', '002'],
      ['first', '001'],
    ])
    expect(list[0].data.title).toBe('third')
    expect(list[0].content).toBe(WORKS[1])
  })

  it('lists only the works with an English version in English, with the same numbers', () => {
    const list = toWorkList(WORKS, EN, 'en')
    expect(list.map((item) => [item.id, item.number])).toEqual([
      ['third', '003'],
      ['first', '001'],
    ])
  })

  it('puts the English fields over the work and keeps the rest', () => {
    const [third] = toWorkList(WORKS, EN, 'en')
    expect(third.data.title).toBe('Third')
    expect(third.data.tags).toEqual(['glass'])
    expect(third.data.publishedAt).toEqual(new Date('2026-03-01'))
    expect(third.content).toBe(EN[1])
  })

  it('orders works published on the same day by id', () => {
    const list = toWorkList([work('b', '2026-01-01'), work('a', '2026-01-01')], [], 'ja')
    expect(list.map((item) => [item.id, item.number])).toEqual([
      ['b', '002'],
      ['a', '001'],
    ])
  })
})
