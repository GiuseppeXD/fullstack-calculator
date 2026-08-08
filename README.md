# Full-Stack Calculator

A responsive scientific calculator with a React frontend and a Go expression API. The backend owns parsing and evaluation, so precedence and arithmetic behavior stay consistent across clients.

![Radian CX-08 scientific calculator interface](./fullstack-calculator.jpg)

## Features

- Addition, subtraction, multiplication, division, exponentiation, square root, and percentage
- Standard operator precedence, parentheses, unary signs, decimals, and scientific notation
- Responsive keypad with keyboard input and accessible labels
- Structured validation and math errors
- Unit and component tests with coverage reports
- Optimized multi-stage container builds and Docker Compose orchestration

## Architecture

```text
.
|-- backend/
|   |-- cmd/server/             # Process startup and graceful shutdown
|   `-- internal/
|       |-- api/                # HTTP transport and error mapping
|       `-- expression/         # Parser and evaluator
|-- frontend/
|   |-- docker/nginx.conf       # Production proxy and static server
|   `-- src/
|       |-- api/                # Typed HTTP client
|       `-- App.tsx             # Calculator state and interface
|-- compose.yml
`-- .github/workflows/ci.yml
```

The frontend submits a complete expression only when the user requests a result. The Go service parses and evaluates that expression without executing code or depending on a third-party math parser. HTTP and calculation logic remain separate so each layer can be tested directly.

Results use Go `float64`. The service rejects division by zero, negative square roots, overflow, `NaN`, and infinite values. Ordinary IEEE 754 rounding remains visible, so an expression such as `0.1 + 0.2` may not be represented as an exact decimal.

## Run With Docker Compose

Prerequisite: Docker with the Compose plugin.

```bash
docker compose up --build
```

Open <http://localhost:3000>. The API is also available directly at <http://localhost:8080>.

Override host ports when needed:

```bash
FRONTEND_PORT=4173 BACKEND_PORT=8081 docker compose up --build
```

Stop the services with:

```bash
docker compose down
```

Both Dockerfiles use builder stages. The Go runtime is a non-root `scratch` image containing only the statically compiled binary, and the frontend runtime is an unprivileged Alpine Nginx image containing only production assets.

## Local Development

### Backend

Prerequisite: Go 1.22 or newer.

```bash
cd backend
go run ./cmd/server
```

The API listens on port `8080` by default. Set `PORT` to use another port.

### Frontend

Prerequisite: Node.js 20 or newer.

```bash
cd frontend
npm ci
npm run dev
```

Vite prints the local frontend URL and proxies `/api` requests to `http://localhost:8080`.

## API

### Calculate

`POST /api/v1/calculations`

```bash
curl --request POST http://localhost:8080/api/v1/calculations \
  --header 'Content-Type: application/json' \
  --data '{"expression":"2 + 3 * sqrt(16)"}'
```

Successful response:

```json
{"result":14}
```

Syntax errors return `400 Bad Request`:

```json
{"error":{"code":"invalid_expression","message":"The expression is incomplete. Add a number or another expression to complete it.","position":3}}
```

Invalid mathematical operations return `422 Unprocessable Entity`:

```json
{"error":{"code":"math_error","message":"Division by zero is not allowed."}}
```

Syntax errors include a zero-based `position` as machine-readable metadata. User interfaces should present the actionable `message` and use `position` only when they can visually identify the relevant part of the expression.

Requests must contain exactly one JSON object with one `expression` string. Expressions are limited to 4096 bytes.

### Health

```bash
curl http://localhost:8080/healthz
```

```json
{"status":"ok"}
```

## Supported Syntax

| Syntax | Meaning | Example |
| --- | --- | --- |
| `+`, `-` | Addition and subtraction | `8 - 3 + 2` |
| `*`, `/` | Multiplication and division | `6 / 2 * 3` |
| `^` | Right-associative exponentiation | `2 ^ 3 ^ 2` |
| `%` | Divide the preceding value by 100 | `200 * 10%` |
| `sqrt(...)` | Square root | `sqrt(81)` |
| `(...)` | Explicit grouping | `(1 + 2) * 3` |
| unary `+`, `-` | Signed values | `-2^2` |

Postfix percentage binds most tightly, followed by exponentiation, unary signs, multiplication/division, then addition/subtraction. For example, `50%^2` is `0.25`, `-2^2` is `-4`, and `(-2)^2` is `4`.

## Tests And Coverage

Backend:

```bash
cd backend
go test -race -coverprofile=coverage.out ./...
go tool cover -func=coverage.out
```

Frontend:

```bash
cd frontend
npm ci
npm run test:coverage
```

Open `frontend/coverage/index.html` for the HTML report. CI publishes both reports as workflow artifacts without enforcing an arbitrary percentage threshold.

Run all frontend quality checks with:

```bash
cd frontend
npm run lint
npm run typecheck
npm test
npm run build
```

## Design Decisions

- **Backend-owned expressions:** operator precedence belongs in one place instead of being duplicated in React.
- **Standard-library Go:** the small HTTP surface does not justify a framework dependency.
- **Small React surface:** state remains local because there is one screen and no persisted history.
- **Tailwind plus focused CSS:** utilities handle layout while custom styles provide the instrument-panel visual language.
- **Same-origin production API:** Nginx proxies `/api` to the backend, avoiding production CORS configuration.
- **Unary percentage:** `%` divides the preceding value by 100. Contextual calculator behavior such as interpreting `200 + 10%` as `220` remains intentionally out of scope because it makes evaluation depend on the surrounding binary operator.
- **No persistence:** calculations are not stored on either layer.
- **Unit-focused verification:** Go evaluator/handler tests and React component tests cover the agreed v1 scope; browser E2E tests are deferred.
