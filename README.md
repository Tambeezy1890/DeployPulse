# DeployPulse

DeployPulse is a full-stack deployment monitoring platform that combines deployment history, uptime monitoring, incident correlation, GitHub integration, and Discord alerting in one authenticated dashboard.

The production application is running on AWS and Vercel. GitHub deployment events are ingested through a signed GitHub App webhook, correlated with health-check signals, and converted into actionable incidents with automatic recovery tracking.

## Production

- Web application: [deploy-pulse-five.vercel.app](https://deploy-pulse-five.vercel.app)
- API health check: [CloudFront health endpoint](https://do1rrsxb7fee1.cloudfront.net/api/health)
- AWS region: `af-south-1`

## What works today

- Account registration, login, logout, and refresh-token session recovery
- Secure production cookies with cross-service authentication through the Vercel API proxy
- Project creation, editing, search, deletion, and status summaries
- Separate API and background health-worker services
- Configurable endpoint monitoring with recent uptime and response-time history
- GitHub App installation and repository synchronization
- Signed `deployment` and `deployment_status` webhook processing
- Deployment history with branch, commit, environment, duration, source, and status
- Automatic incident creation for failed deployments and unhealthy endpoints
- Incident timelines, manual resolution, and automatic recovery correlation
- Encrypted Discord notification-channel storage
- Discord alerts for connection, incident opening, escalation, and resolution
- Production Docker images stored in Amazon ECR
- Automated build validation and vulnerability scanning with GitHub Actions
- Keyless GitHub Actions authentication to AWS through OpenID Connect
- Automated deployment of the API and worker to Amazon ECS after CI succeeds on `main`

## Screenshots

| Dashboard | Project details |
| --- | --- |
| ![DeployPulse dashboard](./screenshots/dashboard.png) | ![DeployPulse project details](./screenshots/project-details.png) |

## Production architecture

```mermaid
flowchart TD
    User["Browser"] --> Vercel["React client<br/>Vercel"]
    Vercel -->|"/api rewrite"| CloudFront["Amazon CloudFront"]
    GitHub["GitHub App webhooks"] --> CloudFront
    CloudFront --> ALB["Application Load Balancer"]
    ALB --> API["ECS Fargate API"]
    Worker["ECS Fargate worker"] --> Targets["Monitored endpoints"]
    API --> RDS["Amazon RDS PostgreSQL"]
    Worker --> RDS
    API --> Discord["Discord webhooks"]
    Secrets["AWS Secrets Manager"] --> API
    Secrets --> Worker
```

### Delivery pipeline

```mermaid
flowchart LR
    Push["Push / pull request"] --> CI["Build and scan"]
    CI -->|main succeeds| OIDC["GitHub OIDC"]
    OIDC --> ECR["Amazon ECR"]
    ECR --> ECS["API + worker on ECS"]
    ECS --> Smoke["Production smoke test"]
```

The CI workflow builds the backend and frontend, builds the server image, and blocks high or critical fixed vulnerabilities through Trivy. After CI succeeds on `main`, the production workflow:

1. Assumes a restricted AWS IAM role using a short-lived GitHub OIDC token.
2. Builds one immutable image tagged with the tested commit SHA.
3. Pushes the image to Amazon ECR.
4. Registers new task-definition revisions for the API and worker.
5. Updates both ECS services to the same image.
6. Waits for both services to stabilize.
7. Calls the production health endpoint as a smoke test.

No permanent AWS access keys are stored in GitHub.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, React Router, Axios |
| Backend | Node.js 24, Express 5, TypeScript |
| Database | PostgreSQL, Prisma ORM, Prisma PostgreSQL adapter |
| Authentication | JWT access tokens, rotating refresh flow, bcrypt, HTTP-only cookies |
| Integrations | GitHub App, GitHub webhooks, Discord webhooks |
| Runtime | Docker, Amazon ECS Fargate |
| AWS | ECR, ECS, ALB, CloudFront, RDS, Secrets Manager, CloudWatch Logs, IAM |
| Frontend hosting | Vercel |
| CI/CD | GitHub Actions, GitHub OIDC, Trivy |

## Repository structure

```text
DeployPulse/
├── .github/workflows/
│   ├── ci.yml                       # Builds and scans every change
│   └── deploy-production.yml        # Deploys tested main commits to AWS
├── client/                          # React and Vite application
│   ├── src/components/
│   ├── src/contexts/
│   ├── src/pages/
│   ├── src/services/
│   └── vercel.json                  # SPA and production API rewrites
├── infra/ecs/
│   └── deploypulse-api-task.json    # Versioned ECS API task definition
├── server/
│   ├── prisma/                      # Schema and migrations
│   ├── src/modules/                 # Domain modules
│   ├── src/server.ts                # API entry point
│   ├── src/worker.ts                # Health worker entry point
│   └── Dockerfile                   # Multi-stage production image
├── docker-compose.yml               # Local API, worker, migrations, and database
└── screenshots/
```

## Local development

### Prerequisites

- Node.js 24
- npm
- PostgreSQL, or Docker with Docker Compose
- A GitHub App only when testing the GitHub integration
- A Discord webhook only when testing notifications

### Install dependencies

```bash
git clone https://github.com/Tambeezy1890/DeployPulse.git
cd DeployPulse

cd server && npm ci
cd ../client && npm ci
cd ..
```

### Configure the server

Create `server/.env.development.local`:

```env
PORT=5050
NODE_ENV=development
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE

JWT_SECRET=replace-with-a-secure-secret
EXPIRES_IN=15m
REFRESH_TOKEN_SECRET=replace-with-another-secure-secret
REFRESH_EXPIRES_IN=7d

CLIENT_URL=http://localhost:5173
HEALTH_CHECK_INTERVAL_MS=60000

GITHUB_WEBHOOK_SECRET=
GITHUB_APP_ID=
GITHUB_APP_SLUG=
GITHUB_APP_PRIVATE_KEY_BASE64=
GITHUB_APP_SETUP_STATE_SECRET=

NOTIFICATION_ENCRYPTION_KEY=
```

Never commit real credentials, private keys, database URLs, Discord webhooks, or production secret values.

Prepare the database and start the two server processes:

```bash
cd server
npx prisma generate
npx prisma migrate dev
npm run dev
```

In a second terminal:

```bash
cd server
npm run dev:worker
```

### Configure and run the client

Create `client/.env.local`:

```env
VITE_API_URL=http://localhost:5050/api
```

Then run:

```bash
cd client
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Docker Compose

Docker Compose starts PostgreSQL, applies pending Prisma migrations once, and runs the API and worker as separate services.

```bash
cp .env.example .env
docker compose up --build
```

Verify the API:

```bash
curl http://localhost:5050/api/health
```

Stop the stack without removing its database volume:

```bash
docker compose down
```

Use `docker compose down -v` only when the local PostgreSQL data may be deleted.

## Available scripts

### Client

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and create a production build |
| `npm run lint` | Run ESLint |
| `npm run preview` | Preview the production build |

### Server

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the API in watch mode |
| `npm run dev:worker` | Start the health worker in watch mode |
| `npm run build` | Generate Prisma Client and compile TypeScript |
| `npm run start` | Run the compiled API |
| `npm run start:worker` | Run the compiled health worker |
| `npm run typecheck` | Type-check without emitting files |
| `npm run prisma:deploy` | Apply pending production migrations |

## API areas

| Area | Capabilities |
| --- | --- |
| Authentication | Register, log in, refresh access, view the current user, and log out |
| Projects | Create, list, inspect, update, delete, and monitor projects |
| Deployments | Ingest, list, filter, inspect, update, and delete deployment records |
| Health | Check the API and record monitored endpoint availability |
| Incidents | Correlate signals, inspect timelines, and resolve incidents |
| Notifications | Connect and securely store Discord notification channels |
| GitHub | Complete App setup, sync installations, and process signed webhooks |

## Security design

- Production configuration is loaded from AWS Secrets Manager.
- RDS connections validate the AWS regional certificate authority.
- GitHub webhooks are validated against their HMAC signatures before processing.
- Refresh tokens use HTTP-only, secure cookies in production.
- Discord webhook URLs are encrypted before database storage.
- GitHub Actions receives short-lived AWS credentials through OIDC.
- The deployment role is restricted to the DeployPulse repository, the `main` branch, one ECR repository, two ECS services, and the required ECS task roles.
- Docker images are scanned for high and critical vulnerabilities before deployment.

## Verified production scenarios

The following flows have been exercised against the production environment:

- Login followed by page reload and refresh-token session recovery
- GitHub App installation and repository synchronization
- Signed deployment and deployment-status webhook delivery
- Successful production deployment recording
- Failed deployment detection and incident creation
- Recovery deployment and automatic incident resolution
- Manual incident resolution
- Discord connection, incident-opened, and incident-resolved notifications
- Continuous worker health checks against the production API

## Remaining work

### Near term

- Add automated unit, integration, and end-to-end tests.
- Resolve the existing frontend ESLint findings and enforce linting in CI.
- Add CloudWatch alarms for ECS availability, ALB errors, latency, and worker failures.
- Configure explicit CloudWatch log-retention periods.
- Verify automated RDS backups with a documented restore drill.
- Add rollback automation when an ECS deployment or smoke test fails.
- Remove the duplicate incident-resolution toast observed during manual testing.

### Longer term

- Define the AWS platform with Terraform or another infrastructure-as-code tool.
- Add a custom domain and tighten direct origin access.
- Add staging infrastructure and approval-gated production promotion.
- Stream live deployment logs and richer provider metadata.
- Add additional notification providers and team-level access controls.

## Author

Built by [Tambowoneyi Zvirevo](https://github.com/Tambeezy1890).
