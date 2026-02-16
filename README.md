# ProposalCraft AI

AI-powered proposal generation app for freelancers and agencies.

Paste an inbound lead message and get:

- lead qualification score
- pricing/package options
- statement of work bullets
- risk flags and next actions
- ready-to-send response email draft

## Screenshots

### Home

![ProposalCraft AI home](./screenshots/05-home-v2-prod.png)

### Generated proposal

![ProposalCraft AI generated proposal](./screenshots/06-generated-proposal-v2-prod.png)

## Stack

- Next.js 16 (App Router)
- React 19 + TypeScript
- Tailwind CSS v4
- OpenAI API (with fallback mode if no API key)
- Zod schema validation

## Local Development

```bash
npm install
npm run dev
```

Open http://localhost:3000

## Environment Variables

Create `.env.local`:

```bash
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=gpt-4o-mini
OPENAI_ALLOWED_MODELS=gpt-4o-mini,gpt-4o,gpt-4.1-mini

# Optional for distributed/scalable rate limit storage
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=

# Optional: trust proxy headers for real client IPs behind Vercel/proxy
# true | false (auto-detects Vercel when unset)
TRUST_PROXY_HEADERS=
```

If `OPENAI_API_KEY` is missing, the app still works using a deterministic fallback generator (useful for demo/testing).

## Scripts

```bash
npm run dev
npm run lint
npm run test
npm run build
npm run start
```

## API

### `POST /api/generate-proposal`

Body:

```json
{
  "businessName": "Lumen Studio",
  "businessType": "Web design agency",
  "targetMarket": "Local service businesses",
  "leadMessage": "Lead text...",
  "budgetContext": "$2k - $5k monthly",
  "desiredOutcome": "Increase bookings by 30%",
  "tone": "consultative"
}
```

Response:

```json
{
  "data": {
    "businessSummary": "...",
    "leadSummary": "...",
    "qualificationScore": 78,
    "discoveredNeeds": ["..."],
    "offerOptions": [
      {
        "name": "Starter Validation Sprint",
        "price": "$790",
        "timeline": "7 days",
        "deliverables": ["..."]
      }
    ],
    "responseEmailDraft": "...",
    "statementOfWork": ["..."],
    "risks": ["..."],
    "nextActions": ["..."],
    "followUpPlan": ["..."]
  },
  "source": "openai"
}
```

### `GET /api/models`

Returns available OpenAI text models for the UI model picker.

- Uses OpenAI model listing when `OPENAI_API_KEY` exists
- Falls back to configured/default model list if unavailable
- Caches model list server-side for 10 minutes

## API safeguards

`POST /api/generate-proposal` includes production protections:

- request body size guard (`413` if too large)
- per-IP rate limiting (`429` with `Retry-After`)
- strict max input lengths via Zod
- optional `OPENAI_ALLOWED_MODELS` allowlist enforcement
- fallback behavior when model output is invalid JSON/schema
- generic `500` errors without leaking raw internal details

Rate limiting storage:

- default: in-memory (simple deployments)
- optional: Upstash Redis for distributed/scalable deployments

## Market Positioning

See `docs/market-thesis.md` for trend rationale and monetization strategy.

## Deployment (Vercel)

```bash
vercel
vercel --prod
```

Then set environment variables in Vercel project settings:

- `OPENAI_API_KEY`
- `OPENAI_MODEL` (optional)
