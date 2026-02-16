# ProposalCraft AI - Production Roadmap

## Objective

Ship ProposalCraft as a secure, scalable, and profitable SaaS for freelancers and agencies.

## What is implemented now

- API hardening: request size guard, strict validation, safe fallback behavior
- Rate limiting with pluggable storage
  - in-memory by default
  - Upstash Redis support for distributed deployments
- Security headers via Next.js config
- Dynamic model picker via `/api/models`
- Test suite + CI (lint, test, build)
- Improved UI with icons, guided intake flow, copy actions, and business-oriented dashboard cards

## Next production milestones

### M1 - Authentication and teams

- Add auth (Clerk/NextAuth)
- Multi-tenant data model: users, teams, workspaces, proposals
- RBAC roles: owner, manager, member

### M2 - Billing and usage controls

- Stripe subscriptions (Starter, Pro, Team)
- Metered usage overage billing
- Enforced quotas at API layer
- Usage dashboard and invoice history

### M3 - Data and analytics moat

- Proposal outcome tracking (won/lost/no-response)
- Win-rate analytics by vertical + pricing structure
- Template performance ranking per niche

### M4 - Reliability and observability

- Queue jobs for heavy generation workflows
- Background retry strategy with dead-letter handling
- Structured logs + alerts + latency/error SLOs

## Profit strategy

1. Land with solo freelancers using low-friction monthly plans
2. Expand into agencies via collaboration and approval workflows
3. Increase ARPU with analytics and vertical template packs
4. Reduce churn by tying product output directly to win-rate metrics

## Suggested pricing (initial)

- Starter: $19/mo (50 generations)
- Pro: $49/mo (300 generations + templates)
- Team: $129/mo (shared workspace + approvals + reporting)
