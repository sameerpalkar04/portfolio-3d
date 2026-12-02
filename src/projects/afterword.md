# Afterword — The Recap Journal

A React and Express app that writes spoiler-free TV recaps up to exactly the episode you've watched. It supports email and Google accounts, guest recaps, saved and shareable recaps, a narrated story mode, Redis caching, PostgreSQL storage and horizontal scaling.

## What it does

- **Exact show matching**: shows are identified by their TMDB id and matched to TVmaze episode guides through IMDb and TheTVDB ids, so two shows with the same title never get mixed up.
- **Real episode pickers**: seasons and episodes come from TMDB, and episodes that haven't aired yet are disabled.
- **Catch-up recaps**: recap just a range, such as "from S2E3 to S2E8", instead of the whole show.
- **Detail levels**: brief, standard or detailed.
- **Story recaps**: the model returns structured chapters (one per season) with plot beats tagged by episode, a "where things stand" summary and the key characters. The page shows them as a timeline with episode stills and cast photos.
- **Story mode**: a full-screen, page-by-page version of the recap (arrow keys, autoplay with `P`, `Esc` to close).
- **Narration**: "Listen" reads the story aloud and turns the pages like an audiobook. Two narrators use natural Gemini voices, cached in Redis; if AI voices are unavailable, the browser's own voices take over.
- **Ask about the show**: questions are answered using only the episodes up to where you are, so the answer can't spoil what's next.
- **Continue watching**: shows you're part-way through, with how many new episodes have aired since your place.
- **Library and sharing**: signed-in recaps are saved, and any saved recap can be shared through a private link that shows the show's image and title as a preview in WhatsApp, iMessage and Slack.

## Accounts

- Sign up with email and password, or continue with Google (OAuth 2.0). Accounts with the same email are joined.
- Passwords are hashed with scrypt, and logins and sign-ups are rate limited.
- Each session carries a version stored on the account, so changing the password, linking Google or deleting the account signs out every other session.
- Settings cover appearance (system, light or dark), the narrator and speed, password, sign out and account deletion.
- Guests can make one recap before signing in.

## Reliability

- If the main Gemini model is overloaded or out of quota, the next model in a fallback list takes over, and a backup AI service (Groq) steps in if every Gemini model is unavailable.
- Rate limits count only recaps that call the model: cached recaps are free and failed attempts are given back. There are per-user limits every 10 minutes and every day, plus an optional site-wide daily cap. Users see what's left under the recap button.
- Show search tolerates typos, ranking results from a catalogue of roughly 800 to 900 well-known shows.

## Architecture

| Layer | What it does |
|---|---|
| Frontend | React and TypeScript on Vite, with light and dark themes |
| Backend | Express API for search, recaps, questions, narration, auth, history and sharing |
| Cache | Redis: the shared recap cache, TMDB and TVmaze response caches, rate limits and per-recap locks |
| Database | PostgreSQL for accounts, saved recaps, share links and watch progress |
| Gateway | Traefik routes requests and load-balances across healthy backend containers |

## Scaling

Every backend replica is stateless:

- Sessions are signed cookies, so any replica can serve any request.
- Recaps are cached by show, episode range, detail level and model, so every user benefits from the shared cache.
- A per-recap lock in Redis means two replicas never generate the same recap at once; the second waits for the first's result.
- The backend starts without Redis or PostgreSQL and reconnects in the background, and `/health` reports both so Traefik only routes to healthy replicas.
- Schema migrations take a PostgreSQL advisory lock so replicas can start together.

## Running it

With Docker Desktop and Node.js installed, and `backend/.env` filled in:

```bash
npm start
```

This starts PostgreSQL and Redis in Docker, then runs the backend (port 3001) and the frontend (port 5173).

To run the whole stack in containers, behind Traefik, and scale the API:

```bash
docker compose up --build --scale backend=3
```

## Deployment

- **Vercel**: the frontend is served as static files and the Express backend runs as one Vercel Function, with hosted PostgreSQL (Neon) and Redis (Upstash), all on free tiers.
- **Your own server**: a second Compose file adds HTTPS with Let's Encrypt certificates through Traefik.

## Key environment variables

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Recap, question and narration generation |
| `GEMINI_FALLBACK_MODELS` | Models to try, in order, when the main one is unavailable |
| `GROQ_API_KEY` | Optional backup AI service |
| `TMDB_API_KEY` | Show search, posters and episode lists |
| `REDIS_URL` | Shared caches, rate limits and locks |
| `DATABASE_URL` | Accounts, saved recaps and watch progress |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google sign-in |
| `AUTH_SESSION_SECRET` | Signing key for session and OAuth cookies |
