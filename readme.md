# BriefReady

A clearer brief, before work begins.

BriefReady turns a vague client request into evidence-linked requirements, focused clarification questions and an editable brief. Scope Forks expose alternative meanings before they become accidental commitments.

**Status:** documentation and directory scaffold only. Application code, dependencies, tests and deployment are not yet implemented.

## Start here
- [Product plan](product.md): scope, acceptance criteria, architecture, demo and evaluation targets.
- [Agent guide](agent.md): implementation and evidence rules.
- [Build checklist](docs/build-checklist.md): initial execution order.

## Structure
```text
src/
  app/api/analyse/    # Planned server endpoint
  components/        # Source, findings, forks and export UI
  features/review/   # Session state and review actions
  lib/domain/        # Types, schemas, evidence and export logic
  lib/ai/            # Server-only provider adapter and prompts
  lib/server/        # Limits, timeout and rate-limit helpers
public/              # Static assets
fixtures/requests/   # Synthetic requests and expected labels
 tests/unit/         # Domain and validation tests
 tests/e2e/          # Browser workflows
 docs/               # Build checklist and evaluation evidence
```

## Planned development setup
Use Node.js LTS and npm in WSL. During the implementation phase, initialize Next.js with TypeScript and App Router in this directory without replacing these documents. Add Zod, Vitest and Playwright; pin dependencies and commit a lockfile. Configure dev, build, lint, typecheck, test and test:e2e scripts. These commands are not available yet.

Copy .env.example to .env.local when wiring inference. Set a server-only GROQ_API_KEY and verify the chosen GROQ_MODEL against provider availability. Never prefix secrets with NEXT_PUBLIC_. Do not commit .env.local.

## Demo fixture
Use fixtures/requests/booking.txt. The intended result preserves the website request, flags modern/quickly/booking as unclear and asks for scope, date, content ownership and acceptance decisions. No booking interpretation becomes a confirmed deliverable without supporting reviewed evidence.

## Team and provenance
The supplied BriefReady proposal names Binary Beans and lists Rwitabrato Hanpal and Anushka Ghosh. CodeEncoders is the workspace directory name. Product and implementation choices are plans until verified; no working product or evaluation result is claimed by this scaffold.