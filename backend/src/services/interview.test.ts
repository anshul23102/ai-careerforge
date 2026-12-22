import { it, expect } from 'vitest'
import { withoutFillers } from './interview'

it('drops um and uh from an answer and nothing else', () => {
  expect(withoutFillers('Um, the queue uh needs an umbrella term. Uhm.')).toBe('the queue needs an umbrella term. ')
})
