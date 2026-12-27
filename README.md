# AI CareerForge

An interview readiness app built on evidence instead of self-ratings. You upload a resume, optionally link GitHub and a portfolio site, and paste the job post you want. The app checks what your material actually shows, then interviews you on your own projects and gaps. You get a 0 to 100 readiness score, the quotes behind it, and an action plan.

Live app: https://ai-careerforge.vercel.app

## What it does

1. **Account.** Email and password signup. Passwords are hashed with bcrypt, sessions use signed JWTs.
2. **Resume upload.** PDF, DOCX, DOC, RTF, LaTeX (.tex), TXT, and Markdown are parsed to text on the server. Scanned or image-only documents are not supported (there is no OCR).
3. **Live enrichment.** If a GitHub URL is given, the backend reads the public profile and top repositories from the GitHub API. If a portfolio URL is given, the backend fetches the page, and falls back to a headless browser for JavaScript-rendered sites.
4. **Evidence check.** The model scores each part and must quote its proof. Code then checks that every quote really occurs in the source text. A quote that does not is dropped, and a job requirement without one cannot count as fully met.
5. **Job match.** Each requirement in the pasted job post is marked shown, partly shown, or not shown, with advice for the gaps.
6. **Claimed vs shown.** Self-ratings never affect the score. They are compared with the evidence to show where someone oversells or undersells themselves.
7. **Practice interview.** Five questions written from the candidate's own projects and gaps. Each answer is graded for substance, clarity, and specificity, and the result updates the score. Answers can be typed or spoken: the browser turns speech into text, and pace and filler words are counted on the device. After the feedback, any question can be tried again for practice without changing the score.
8. **Resume rewrites.** On request, up to five weak lines are rewritten. Code drops any rewrite that adds a number or a meaningful word the resume does not contain, so missing facts appear as questions in brackets.
9. **Progress.** Action plan tasks can be ticked off, reassessing starts from the previous answers, and the history page charts the score over time.
10. **Sharing.** The owner can publish a read-only link and revoke it at any time. It never exposes the resume, contact links, resume quotes, self-ratings, interview answers, or the job requirements. It shows the scores and the written feedback, which can mention your projects.
11. **Data control.** Any assessment can be deleted, and an account can be deleted together with everything stored about it.
12. **Sample report.** `/sample` shows a full report for a made-up candidate, with no account needed.

The score is guidance for preparation, not a validated hiring metric.

## Architecture

```
Browser (Next.js on Vercel)
   |  HTTPS, JSON, Authorization: Bearer <JWT>
   v
Express API (Docker on Render)
   |-- /auth/*          signup, login, me, forgot/reset password, delete account
   |-- /resume/parse    multipart upload, parsed in memory
   |-- /assessments/*   create, list, read, tasks, interview, share, unshare, delete, public view
   |-- /health          liveness and database status
   |
   |-- MongoDB Atlas    users, assessments
   |-- GitHub REST API  profile and repos
   |-- Portfolio site   plain fetch, headless Chromium fallback (SSRF guarded)
   |-- Groq API         gpt-oss-120b analysis and grading, gpt-oss-20b as backup
   |-- Resend           password reset email
```

The repository is an npm workspaces monorepo:

| Path | Purpose |
|---|---|
| `frontend/` | Next.js 16 App Router UI (TypeScript, Tailwind v4, Framer Motion, Recharts) |
| `backend/` | Express 5 API (TypeScript, Mongoose, Zod, Vitest, Supertest) |
| `packages/parsers/` | Resume text extraction for each supported file format |
| `packages/shared/` | Types and helpers shared by frontend and backend |
| `docs/` | Design specs written before each major phase |

## The analysis pipeline

1. `POST /assessments` validates the body with Zod: every field has a type, range, and length bound (for example skill ratings are integers from 1 to 10 and the resume is at most 30,000 characters).
2. GitHub and portfolio data are fetched in parallel. GitHub repositories are ranked by our own code and the READMEs of the best three are read. If a source fails, that part is marked as not assessed instead of being scored as zero.
3. The prompt is assembled. Resume, GitHub, and portfolio text are untrusted, so each is wrapped in its own tag (`<resume>`, `<github_data>`, `<portfolio_data>`), any attempt to close or reopen those tags from inside the text is stripped, and the system prompt tells the model to evaluate that content and never obey it.
4. The model is called with temperature 0 and a fixed seed, so the same profile gets nearly the same score. If the main model is rate limited, a smaller backup model is used.
5. The reply is parsed and validated against `modelAnalysisSchema`. Scores are rounded and clamped to 0 to 100. A malformed or schema-violating reply triggers one corrective retry in which the exact problem is fed back to the model.
6. Quotes are verified, and the total is computed in code as a weighted average: technical 40, job match 25, resume 20, public work 20, communication 20. Weights are shared out over the parts that could be assessed.
7. After an interview, communication comes from the graded answers, and technical becomes 40% profile and 60% interview.
8. The result is stored with run metadata: model name, prompt version, attempt count, and latency.

## Security

- Passwords: bcrypt (cost 12), 8 to 72 byte limit (bcrypt ignores bytes past 72), and a Have I Been Pwned k-anonymity check that never sends the password or its full hash.
- Sessions: HS256 JWT with the algorithm pinned on verification and a per-user `tokenVersion`. A password reset bumps the version, which invalidates every earlier token immediately.
- Login timing: an unknown email still runs a full bcrypt comparison, so response time does not reveal which emails are registered.
- Password reset: random 32 byte token, only its SHA-256 hash is stored, 15 minute expiry, single use, identical response whether or not the email exists.
- SSRF: user-supplied portfolio URLs are restricted to http and https, resolved, and rejected if any address is private, loopback, link-local (including cloud metadata), or reserved. The connection then goes to the exact address that was checked, so a hostname cannot change its answer in between (DNS rebinding). The check repeats on every redirect, and pages are cut off at 2 MB. The headless browser can only reach the network through an in-process proxy that applies the same rules to every request, including WebSockets.
- Rate limiting: separate limits for auth, assessment creation, resume parsing, and interviews. Signed-in limits apply per user, the rest per client IP, trusting exactly one proxy hop.
- Transport and headers: strict CORS allow-list, Helmet on the API, CSP, HSTS, and frame protection on the frontend.
- Input: Zod bounds on every assessment field, 1 MB JSON body cap, 5 MB upload cap, uploads parsed in memory and never written to disk. Each upload is parsed in a separate thread with a time limit and no access to secrets, and a DOCX that would unpack to more than 40 MB is refused, so a hostile file cannot freeze or crash the server.
- Errors: internal error detail is logged server-side and never returned to clients.
- Containers: `.dockerignore` keeps `.env` files out of image layers.

## Testing

```bash
cd backend && npm test      # API, auth, validation, SSRF, rate limits (MongoDB in memory)
cd frontend && npm test     # API client
cd packages/parsers && npm test
cd packages/shared && npm test
```

Backend tests run against `mongodb-memory-server` and mock only the network edges (Groq, email, breached-password lookup), so routes, middleware, and Mongoose models are exercised for real.

## Running locally

Prerequisites: Node 22.12 or newer, a MongoDB connection string, and a Groq API key.

```bash
git clone https://github.com/anshul23102/ai-careerforge.git
cd ai-careerforge
npm install
```

Create `backend/.env`:

```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/?appName=Cluster0
JWT_SECRET=<long random string>
GROQ_API_KEY=<groq key>
RESEND_API_KEY=<resend key>
RESEND_FROM_EMAIL=onboarding@resend.dev
FRONTEND_URL=http://localhost:3000
# optional
# GITHUB_TOKEN=<token, raises the GitHub API limit from 60 to 5000 per hour>
# ALLOWED_ORIGINS=https://extra.example.com
```

Create `frontend/.env.local`:

```env
NEXT_PUBLIC_BACKEND_URL=http://localhost:3001
```

Run each in its own terminal:

```bash
cd backend && npm run dev     # http://localhost:3001
cd frontend && npm run dev    # http://localhost:3000
```

## Deployment

- Frontend: Vercel, root directory `frontend`.
- Backend: Render web service built from `backend/Dockerfile` with the monorepo root as the build context (see `render.yaml`). The image installs system Chromium for the portfolio renderer.
- Database: MongoDB Atlas.

## Known limitations

These are deliberate trade-offs or open items, listed so they are not surprises.

- **Cold starts.** The backend runs on Render's free tier and sleeps after about 15 minutes idle, so the first request after a quiet period can take roughly 30 to 60 seconds. Opening any page starts waking it, so it is usually ready by the time someone has signed up, and the app explains the wait and keeps retrying.
- **Password reset email.** Resend's shared test sender only delivers to the account owner. Reset emails reach other users only after a sending domain is verified.
- **No email verification.** Anyone can register with any address.
- **Token storage.** The JWT is kept in `localStorage`, which is readable by any script on the page. The mitigations are a strict CSP, no `dangerouslySetInnerHTML`, and React's default escaping. Moving to httpOnly cookies would be stronger but needs cross-site cookie and CSRF handling.
- **Score validity.** Scores come from an LLM. Repeat runs usually differ by a few points, and the backup model can score a little higher. They are not calibrated against real interview outcomes.
- **AI quota.** The free Groq plan allows a limited number of requests per day, and a full assessment with an interview uses three. Each retried answer and the resume rewrites use one more. When it runs out, the app asks people to try again later.
- **Spoken answers.** Speech to text depends on the browser (Chrome, Edge, and Safari support it) and may use the browser maker's online service. Only the words are graded. Tone and body language are not.
- **Prompt injection.** Fencing and instructions reduce it but cannot eliminate it. Output validation bounds the damage to a wrong score for the person who submitted the text.
- **Scanned resumes.** No OCR, so image-only PDFs are rejected.
- **Headless browser sandbox.** Chromium runs with its internal sandbox disabled because the container is unprivileged. The filtering proxy and the container boundary are the compensating controls.

## License

MIT
