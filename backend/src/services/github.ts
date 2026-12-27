// Unauthenticated GitHub API calls share a 60 req/hr pool per IP across all
// users of this app. A token raises that to 5,000 req/hr. The app still works
// without GITHUB_TOKEN, just with the lower shared limit.
function githubHeaders(accept = 'application/vnd.github+json'): Record<string, string> {
  const headers: Record<string, string> = { Accept: accept, 'User-Agent': 'AI-CareerForge' }
  if (process.env.GITHUB_TOKEN) headers['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`
  return headers
}

interface GitHubRepo {
  fork: boolean
  archived?: boolean
  name: string
  description: string | null
  stargazers_count: number
  language: string | null
  forks_count: number
  size?: number
  topics?: string[]
  pushed_at?: string
}

interface GitHubUser {
  name: string | null
  bio: string | null
  public_repos: number
  followers: number
  created_at?: string
}

const TOP_REPOS = 6
const READMES = 3
const README_CHARS = 500
const README_BYTES = 20_000
const TIMEOUT_MS = 8000

// Accepts a profile link, a link to any page under it, or a bare username.
// Returns null for anything that is not a valid GitHub username, which also
// keeps crafted input from reaching other API paths.
export function parseGitHubUsername(input: string): string | null {
  const match = input.trim().match(/^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/|@)?([a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38})(?:[/?#].*)?$/i)
  return match ? match[1] : null
}

// GitHub cannot sort this list by stars, so rank it here: attention from
// others first, then signs that a repo is real, maintained work.
function rank(repo: GitHubRepo): number {
  const ageDays = repo.pushed_at ? (Date.now() - Date.parse(repo.pushed_at)) / 86_400_000 : 9999
  return (
    Math.log2(1 + repo.stargazers_count + 2 * repo.forks_count) * 2 +
    (repo.description ? 2 : 0) +
    Math.min(Math.log10(1 + (repo.size ?? 0)), 4) * 0.5 +
    (ageDays < 180 ? 2 : ageDays < 365 ? 1 : 0) -
    (repo.archived ? 1 : 0)
  )
}

function get(path: string, accept?: string): Promise<Response> {
  return fetch(`https://api.github.com${path}`, {
    headers: githubHeaders(accept),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
}

// A README can be any size. Only the start is needed, so only that is read.
async function readStart(res: Response, limit: number): Promise<string> {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of res.body ?? []) {
    chunks.push(chunk)
    size += chunk.length
    if (size >= limit) break
  }
  return Buffer.concat(chunks).subarray(0, limit).toString('utf8')
}

async function readmeExcerpt(username: string, repo: string): Promise<string> {
  try {
    const res = await get(`/repos/${username}/${encodeURIComponent(repo)}/readme`, 'application/vnd.github.raw+json')
    if (!res.ok) return ''
    return (await readStart(res, README_BYTES))
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^[\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^[\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<[^<>]+>/g, ' ')
      .replace(/[#*_`>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, README_CHARS)
  } catch {
    return ''
  }
}

// Returns a text summary for the model, or null if the profile is unreadable.
export async function fetchGitHubData(url: string): Promise<string | null> {
  const username = parseGitHubUsername(url)
  if (!username) return null

  try {
    const [userRes, reposRes] = await Promise.all([
      get(`/users/${username}`),
      get(`/users/${username}/repos?sort=pushed&per_page=100&type=owner`),
    ])
    if (!userRes.ok) return null

    const user = (await userRes.json()) as GitHubUser
    const repos = (reposRes.ok ? await reposRes.json() : []) as GitHubRepo[]
    const own = (Array.isArray(repos) ? repos : []).filter((r) => !r.fork)
    const top = [...own].sort((a, b) => rank(b) - rank(a)).slice(0, TOP_REPOS)
    const readmes = await Promise.all(top.slice(0, READMES).map((r) => readmeExcerpt(username, r.name)))

    const languages = new Map<string, number>()
    for (const { language } of own) if (language) languages.set(language, (languages.get(language) ?? 0) + 1)
    const languageLine = [...languages].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([l, n]) => `${l} (${n})`).join(', ')

    const lines = top.map((r, i) => {
      const facts = [
        r.language || 'no main language',
        `${r.stargazers_count} stars`,
        `${r.forks_count} forks`,
        r.pushed_at && `last updated ${r.pushed_at.slice(0, 7)}`,
      ].filter(Boolean).join(', ')
      return `- ${r.name}${r.description ? ': ' + r.description : ''} [${facts}]${
        r.topics?.length ? ` topics: ${r.topics.slice(0, 6).join(', ')}` : ''
      }${readmes[i] ? `\n  README: ${readmes[i]}` : ''}`
    })

    return `GitHub profile @${username}
Name: ${user.name || username}. Bio: ${user.bio || 'none'}
Public repos: ${user.public_repos}. Followers: ${user.followers}. Joined: ${user.created_at?.slice(0, 10) ?? 'unknown'}
Languages by number of repos: ${languageLine || 'none'}
Best repositories:
${lines.join('\n') || 'No original public repositories.'}`
  } catch {
    return null
  }
}
