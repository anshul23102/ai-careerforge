import { describe, it, expect } from 'vitest'
import { countWords, measureDelivery } from './delivery'
import { asSentence } from './useSpeech'

describe('measureDelivery', () => {
  const words = (n: number) => Array(n).fill('word').join(' ')

  it('says nothing until there is enough speech', () => {
    expect(measureDelivery('three short words', 5)).toBeNull()
    expect(measureDelivery(words(40), 2)).toBeNull()
  })

  it.each([[60, 'slow'], [130, 'comfortable'], [200, 'fast']])('%i words in a minute is %s', (n, note) => {
    const delivery = measureDelivery(words(n), 60)!
    expect(delivery.pace).toBe(n)
    expect(delivery.paceNote).toContain(note)
  })

  it('counts filler words but not lookalikes', () => {
    expect(measureDelivery(`Um so basically I mean the umbrella factually works you know ${words(10)}`, 20)!.fillers).toBe(4)
  })

  it('counts words', () => {
    expect(countWords('  two   words ')).toBe(2)
    expect(countWords('   ')).toBe(0)
  })
})

it('turns a spoken phrase into a sentence', () => {
  expect(asSentence('i used redis')).toBe('I used redis.')
  expect(asSentence('Why not?')).toBe('Why not?')
})
