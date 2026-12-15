# MentorDesk

**A course-support workspace for legal education cohorts.** Students ask questions against their course guides, get answers tied to source excerpts, and can ask the assistant to request a mentor follow-up. Programme staff add materials and see indexing and request status.

> Independent portfolio project. It is not affiliated with MENTBLUE and does not provide legal advice.

## Why this project

MENTBLUE's public product brings together legal courses, mentors, 1:1 sessions, jobs and internships. MentorDesk explores one useful workflow around that product space: helping a learner find programme information in official course material, then passing a requested follow-up to the programme team. It is deliberately scoped to learning support, not legal advice. [MENTBLUE](https://mentblue.com/)

## Product demo

- Load the included course guide and learner FAQ.
- Ask what to prepare for a workshop or how to request mentor feedback.
- See retrieved excerpts and source names beside the answer.
- Ask explicitly for a mentor follow-up to create a structured request for the programme team.
- Add a text guide and watch the BullMQ worker index it in the background.
- Run with no model key in deterministic demo mode; configure OpenAI for embeddings and generated answers.

## Architecture

```mermaid
flowchart LR
  Student[Student / programme staff] --> Web[Next.js + React]
  Web -->|typed REST| API[Fastify + TypeScript]
  API --> Mongo[(MongoDB Atlas / local MongoDB)]
  API --> Redis[(Redis)]
  Redis --> Queue[BullMQ document queue]
  Queue --> Worker[TypeScript worker]
  Worker -->|chunk + embed| Mongo
  API -->|retrieve + grounded prompt| LLM[OpenAI Responses API]
  LLM -->|strict JSON + optional function call| API
  API -->|answer + citations| Web
  API -->|mentor request| Mongo
```

### Engineering choices

- **Next.js App Router:** one responsive cohort workspace with document status, a cited assistant and a mentor-request list.
- **Fastify REST API:** request validation with Zod, bounded payloads, health checks and explicit error responses.
- **MongoDB:** `documents`, `chunks` and `mentor_requests` collections. The Atlas Vector Search index definition is in `infra/mongodb/`.
- **Redis + BullMQ:** document indexing is asynchronous, retried with exponential backoff, and safe to re-run by document ID.
- **RAG:** the worker chunks text and batch-embeds it. Search uses Atlas Vector Search when configured; otherwise it falls back to bounded cosine ranking or lexical matching for local/demo use.
- **LLM:** the server calls the OpenAI Responses API. Output is constrained to a JSON schema. Source IDs are checked against retrieved chunks, and non-matching generated quotes fall back to the exact source excerpt.
- **Function calling:** a `request_mentor_followup` tool is only offered when the student explicitly asks for a follow-up. Zod validates the arguments and the app stores a request; it never claims the time is booked.
- **No guessing:** the assistant asks for any missing course topic, learner context, or preferred time before it can submit a follow-up request.
- **Caching:** read-only answers are cached in Redis for three minutes. Questions likely to request a mentor follow-up bypass the cache.
- **Docker/AWS:** separate web, API and worker containers; AWS deployment notes are in `infra/aws/DEPLOYMENT.md`.

## Stack

| Layer | Technology |
| --- | --- |
| Web | Next.js 16, React, TypeScript |
| API | Node.js 22, Fastify, TypeScript, Zod |
| Data | MongoDB, Atlas Vector Search |
| Jobs/cache | Redis, BullMQ |
| AI | OpenAI Responses API, embeddings, structured output, function calling |
| Runtime | Docker Compose; AWS ECS Fargate deployment guide |

## Run locally

Requirements: Node.js 22 and Docker Desktop.

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). The API health endpoint is [http://localhost:4000/api/health](http://localhost:4000/api/health). Load the sample course guides from the empty-state card. Without an OpenAI key, the app uses local lexical retrieval and deterministic demo answers so the citation flow is explorable. Add `OPENAI_API_KEY` to `.env` and restart the API and worker to demonstrate live embeddings, structured answers, and the mentor follow-up function call.

For a source-based development loop, start MongoDB and Redis with `docker compose up mongo redis`, then run from the repository root:

```sh
pnpm install
pnpm dev
```

The API listens on port 4000, the worker consumes the Redis queue, and Next.js listens on port 3000. `pnpm typecheck` performs TypeScript checks for both workspaces.

`pnpm test` runs focused unit tests for chunk boundaries, overlap, cosine similarity and lexical ranking. `pnpm build` compiles the API and builds the Next.js app. GitHub Actions runs the checks and build on pushes and pull requests to `main`.

## REST API

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | MongoDB and Redis readiness |
| `GET` | `/api/documents` | List course material and indexing state |
| `POST` | `/api/documents` | Queue a text document for indexing |
| `POST` | `/api/chat` | Retrieve source chunks and return a grounded answer |
| `GET` | `/api/mentor-requests` | List open mentor follow-ups |

Example document body:

```json
{
  "name": "Workshop guide.md",
  "text": "Paste at least 30 characters of course or programme material here."
}
```

Example chat body:

```json
{ "question": "What should I bring to the workshop?" }
```

## Atlas vector search setup

Create a Vector Search index on the `chunks` collection using [`infra/mongodb/mentordesk_chunks_vector.json`](infra/mongodb/mentordesk_chunks_vector.json). The definition assumes `text-embedding-3-small` (1,536 dimensions). Set `MONGODB_VECTOR_INDEX=mentordesk_chunks_vector`. Local MongoDB has no vector index by default, so it uses the cosine or lexical fallback.

## Deployment

See [`infra/aws/DEPLOYMENT.md`](infra/aws/DEPLOYMENT.md) for an AWS ECS Fargate plan covering private API/worker services, web routing, MongoDB Atlas, ElastiCache Redis, service discovery and Secrets Manager. The guide calls out the extra production work still needed, including authentication, per-cohort authorization, upload scanning, rate limiting and observability.

## Scope and privacy

- Demo data is invented for this portfolio project.
- Do not upload client files, confidential work product, personal data or secrets.
- The assistant is limited to provided course/programme material and is not a substitute for a qualified lawyer.
- This starter does not include authentication, role-based access or production tenant isolation. Add those before using real learner or course data.
- Model calls are optional. Keep the API key on the server and out of client-side variables.

## Project references

- [Next.js App Router](https://nextjs.org/docs/app)
- [Fastify getting started](https://fastify.dev/docs/latest/Guides/Getting-Started/)
- [BullMQ workers](https://docs.bullmq.io/guide/workers/)
- [OpenAI Responses API](https://platform.openai.com/docs/api-reference/responses)
- [MongoDB Atlas Vector Search](https://www.mongodb.com/docs/atlas/atlas-vector-search/vector-search-overview/)
