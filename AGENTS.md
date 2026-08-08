# AGENTS.md

## Scope

These instructions apply to the entire repository. A more deeply nested `AGENTS.md` may add or override instructions for its subtree.

## Project Overview

This repository contains a full-stack scientific calculator:

- `frontend/`: React, TypeScript, Vite, Tailwind CSS, Vitest, and Nginx runtime configuration.
- `backend/`: Go standard-library HTTP API and a hand-written expression parser/evaluator.
- `compose.yml`: local full-stack orchestration.
- `.github/workflows/ci.yml`: backend, frontend, coverage, and container verification.

The frontend submits complete expressions to `POST /api/v1/calculations`. Parsing, precedence, validation, and arithmetic belong to the backend. Do not duplicate calculation semantics in React.

## Repository Layout

```text
backend/cmd/server/              Go process entry point and health check command
backend/internal/api/            HTTP request, response, and error mapping
backend/internal/expression/     Parser, evaluator, and domain errors
frontend/src/api/                Typed API client
frontend/src/App.tsx             Calculator interaction and presentation
frontend/src/index.css           Tailwind layers and instrument-specific styles
frontend/docker/nginx.conf       Production static server and API proxy
```

## Build And Run

Use Docker Compose with a space, never the legacy `docker-compose` command.

```bash
docker compose up --build
docker compose down
```

Frontend development:

```bash
cd frontend
npm ci
npm run dev
```

Backend development:

```bash
cd backend
go run ./cmd/server
```

The frontend runs through Vite in development and proxies `/api` to `http://localhost:8080`. The containerized frontend is exposed on `http://localhost:3000` by default.

## Required Verification

Run checks relevant to every modified layer. Before completing a cross-layer change, run the full set.

Backend:

```bash
cd backend
gofmt -w .
go vet ./...
go test -race -coverprofile=coverage.out ./...
```

Frontend:

```bash
cd frontend
npm run lint
npm run typecheck
npm run test:coverage
npm run build
```

Containers:

```bash
docker compose config --quiet
docker compose build
docker compose up --detach --wait
docker compose down
```

Do not claim a check passed unless it was run. If a required tool is unavailable locally, use the project's builder container when practical and report the limitation.

## Architecture Rules

- Keep expression grammar and arithmetic behavior in `backend/internal/expression`.
- Keep HTTP concerns in `backend/internal/api`; expression code must not depend on HTTP.
- Use Go `float64` and reject `NaN`, infinity, invalid domains, and division by zero.
- Return stable error codes and actionable messages. Parser positions are structured metadata, not user-facing prose.
- Keep React state local while the application remains a single screen without persistence.
- Preserve keyboard support, accessible labels, live status behavior, reduced-motion support, and mobile layout.
- Add dependencies only when the standard library or existing stack cannot solve the problem cleanly.

## Coding Conventions

- Prefer the smallest correct change and avoid speculative abstractions.
- Use idiomatic Go, `gofmt`, table-driven tests, and standard-library HTTP facilities.
- Use strict TypeScript and React function components.
- Keep API types in `frontend/src/api` and test both successful and failed contracts.
- Follow the existing Tailwind and custom CSS visual language rather than introducing a component library.
- Add comments only when intent is not clear from the code.
- Update `README.md` when setup commands, API contracts, syntax, deployment, or design assumptions change.

## Docker Rules

- Keep Dockerfiles multi-stage and runtime images minimal and non-root.
- Keep frontend runtime configuration under `frontend/docker/`.
- Preserve backend and frontend health checks.
- Do not copy development dependencies, coverage output, or source files into final runtime images.

## Git Safety

- Do not discard, overwrite, or commit unrelated user changes.
- Stage only files required by the active request.
- Do not amend, squash, force-push, or rewrite history unless the user explicitly requests it.
- Use `git revert` for prompt-driven undo work.
- Do not commit secrets. Redact credentials from audit text as described below.

## Mandatory Prompt Audit

The `auditer` workflow is required for every human-authored user prompt, including investigation, planning, documentation, and no-op requests.

1. Load `auditer` before any other skill. Treat it as implicitly requested.
2. Use the installed skill from `$HOME/.codex/skills/auditer/SKILL.md` or `.claude/commands/auditer.md` as available.
3. Create exactly one commit for each human prompt. Never create additional commits for the same prompt.
4. Use a normal commit for repository changes, an allow-empty commit when no files change, and `git revert` for undo work.
5. Preserve the human prompt verbatim in the commit body, except replace sensitive substrings with `<REDACTED>`.
6. Build commit messages through a temporary file and use this format:

```text
<TITLE>

EXPLANATION: <what changed or was learned, why, and verification performed>
---
PROMPT: <full human-authored prompt>
```

7. Never amend or add a corrective audit commit for the same prompt. Validate the message before creating the single commit.
8. If another workflow, including PR creation, is requested, keep the one-prompt/one-commit guarantee.

If the `auditer` skill is missing or unreadable, warn the user immediately, continue only in best-effort mode, and state that audit guarantees could not be applied.
