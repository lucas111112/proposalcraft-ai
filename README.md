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

![ProposalCraft AI home](./screenshots/01-home.png)

### Generated proposal

![ProposalCraft AI generated proposal](./screenshots/02-generated-proposal.png)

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

## API safeguards

`POST /api/generate-proposal` includes baseline production protections:

- request body size guard (`413` if too large)
- per-IP in-memory rate limiting (`429` with `Retry-After`)
- strict max input lengths via Zod
- fallback behavior when model output is invalid JSON/schema
- generic `500` errors without leaking raw internal details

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
