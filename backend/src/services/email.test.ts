import { it, expect, vi } from 'vitest'

const send = vi.hoisted(() => vi.fn())
vi.mock('resend', () => ({ Resend: class { emails = { send } } }))
import { sendPasswordResetEmail } from './email'

it('reports a refused email instead of hiding it', async () => {
  send.mockResolvedValueOnce({ data: null, error: { message: 'domain not verified' } })
  await expect(sendPasswordResetEmail('a@example.com', 'https://x')).rejects.toThrow('domain not verified')
  send.mockResolvedValueOnce({ data: { id: '1' }, error: null })
  await expect(sendPasswordResetEmail('a@example.com', 'https://x')).resolves.toBeUndefined()
})
