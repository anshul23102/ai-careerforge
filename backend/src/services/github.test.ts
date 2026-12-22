import { describe, it, expect, vi, afterEach } from 'vitest'
import { fetchGitHubData, parseGitHubUsername } from './github'

afterEach(() => {
  vi.restoreAllMocks()
  delete process.env.GITHUB_TOKEN
})

function mockFetchResponses(userBody: unknown, userOk: boolean, reposBody: unknown, reposOk: boolean) {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce({ ok: userOk, json: async () => userBody })
    .mockResolvedValueOnce({ ok: reposOk, json: async () => reposBody })
    .mockResolvedValue({ ok: false }))
}

describe('fetchGitHubData', () => {
  it('returns a formatted summary for a valid profile with repos', async () => {
    mockFetchResponses(
      { name: 'Ada Lovelace', bio: 'Engineer', public_repos: 10, followers: 5, following: 2, created_at: '2020-01-01T00:00:00Z' },
      true,
      [{ fork: false, name: 'repo1', description: 'A project', stargazers_count: 3, language: 'TypeScript', forks_count: 1 }],
      true
    )

    const result = await fetchGitHubData('https://github.com/ada')

    expect(result).toContain('Ada Lovelace')
    expect(result).toContain('repo1: A project [TypeScript, 3 stars, 1 forks')
  })

  it('excludes forked repos from the summary', async () => {
    mockFetchResponses(
      { name: 'Ada', bio: null, public_repos: 1, followers: 0, following: 0, created_at: '2020-01-01T00:00:00Z' },
      true,
      [{ fork: true, name: 'forked-repo', description: null, stargazers_count: 0, language: null, forks_count: 0 }],
      true
    )

    const result = await fetchGitHubData('https://github.com/ada')

    expect(result).not.toContain('forked-repo')
    expect(result).toContain('No original public repositories.')
  })

  it('returns null when the profile fetch fails', async () => {
    mockFetchResponses({}, false, [], true)

    const result = await fetchGitHubData('https://github.com/nobody')

    expect(result).toBeNull()
  })

  it('returns null on network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))

    const result = await fetchGitHubData('https://github.com/ada')

    expect(result).toBeNull()
  })

  it('sends an Authorization header when GITHUB_TOKEN is set', async () => {
    process.env.GITHUB_TOKEN = 'test-token'
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ name: 'Ada', public_repos: 0, followers: 0, following: 0 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
    vi.stubGlobal('fetch', fetchMock)

    await fetchGitHubData('https://github.com/ada')

    const [, options] = fetchMock.mock.calls[0]
    expect(options.headers['Authorization']).toBe('Bearer test-token')
  })
})

describe('repository ranking', () => {
  const repo = (name: string, stars: number) => ({ fork: false, name, description: null, stargazers_count: stars, language: 'Go', forks_count: 0 })

  // Regression: the old request used sort=stars, which GitHub silently ignores
  // for this endpoint, so the model judged the alphabetically first repos.
  it('puts the strongest repository first whatever order GitHub returns', async () => {
    mockFetchResponses({ name: 'Ada', public_repos: 8 }, true, [...'abcdefg'].map((n) => repo(n, 0)).concat(repo('zeta', 900)), true)
    const result = await fetchGitHubData('ada')
    expect(result!.indexOf('- zeta')).toBeGreaterThan(-1)
    expect(result!.indexOf('- zeta')).toBeLessThan(result!.indexOf('- a '))
  })

  it('includes a cleaned README excerpt', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ name: 'Ada', public_repos: 1 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => [repo('engine', 1)] })
      .mockResolvedValueOnce({ ok: true, text: async () => '# Engine\n![badge](x.svg)\n```sh\nrm -rf\n```\nA [fast](http://x) solver.' }))
    expect(await fetchGitHubData('ada')).toContain('README: Engine A fast solver.')
  })
})

describe('parseGitHubUsername', () => {
  it.each([
    ['https://github.com/ada', 'ada'],
    ['https://github.com/ada/', 'ada'],
    ['github.com/ada/some-repo', 'ada'],
    ['https://www.github.com/ada?tab=repositories', 'ada'],
    ['@ada', 'ada'],
    ['ada-l', 'ada-l'],
  ])('reads %s', (input, expected) => expect(parseGitHubUsername(input)).toBe(expected))

  it.each(['https://gitlab.com/ada', 'https://github.com/', '../orgs/x', 'a b', '-ada', 'https://evil.com/github.com/ada'])(
    'rejects %s', (input) => expect(parseGitHubUsername(input)).toBeNull())
})
