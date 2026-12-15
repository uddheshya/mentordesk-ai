# AWS deployment plan

This is a deployment runbook for the portfolio app, not a claim that it has already been deployed.

## Target layout

- **Amazon ECS on Fargate:** three services from the same source: web, API and worker. The API image serves the REST routes; the worker image starts `npm run worker:start`.
- **Application Load Balancer:** public HTTPS entry point for the Next.js web service.
- **ECS Service Connect or Cloud Map:** private API name reachable by the web task. Build the web image with `API_BASE_URL` set to that private API name because Next.js rewrites are generated at build time.
- **MongoDB Atlas:** managed MongoDB and Vector Search. Restrict network access to the ECS VPC egress path and create the index in `infra/mongodb/`.
- **Amazon ElastiCache for Redis:** private Redis endpoint for BullMQ and answer caching.
- **AWS Secrets Manager:** store `OPENAI_API_KEY`, MongoDB credentials and Redis credentials. Inject them as ECS task secrets; do not bake them into images or commit `.env`.
- **Amazon ECR:** store versioned web/API images. Keep the API and worker on the same image digest.

## Release sequence

1. Create private subnets, security groups and an ECS cluster. Allow inbound HTTPS to the ALB; permit API traffic only from the web task security group; permit MongoDB and Redis egress only from API/worker task security groups.
2. Provision MongoDB Atlas with the vector index and ElastiCache Redis with TLS/authentication enabled. Add credentials/endpoints to Secrets Manager.
3. Build and push images to ECR. For the web image, pass the private service-discovery URL as the `API_BASE_URL` build argument. Use immutable image tags tied to a commit SHA.
4. Register task definitions for web, API and worker. Set CPU/memory, health checks, environment-specific `WEB_ORIGIN`, MongoDB URI, Redis URL and secret references.
5. Create the API and worker services without public load balancers. Add the web service to the HTTPS ALB and configure its health check.
6. Verify `/api/health`, add sample course material, wait for indexing, ask a question and confirm the citation. Request a mentor follow-up and confirm it appears in the programme request list.
7. Add CloudWatch logs/alarms for API 5xx responses, worker failures, queue depth, MongoDB connection errors and Redis availability. Roll back by restoring the previous image digest.

## Before using real cohorts

Add sign-in and role checks, per-cohort data isolation, request ownership, deletion/retention controls, upload scanning, rate limits, model-cost limits, audit logging and a reviewed privacy notice. The demo endpoints are intentionally unauthenticated and are not ready for student records.
