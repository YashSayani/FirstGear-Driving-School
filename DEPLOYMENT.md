# FirstGear — Deployment and Operations

## 1. Environments
Maintain separate development, test/staging and production environments. Each must have separate credentials, database and provider configuration. Production data must not be copied into lower environments by default.

## 2. Configuration and secrets
- Keep secrets outside source control.
- Use a secret manager or protected deployment environment variables.
- Provide a documented `.env.example` containing names and safe placeholders only.
- Validate required configuration at startup and fail safely if missing.
- Rotate secrets and credentials after suspected exposure.
- Never print secret values in startup logs.

## 3. Production baseline
- Serve the application over HTTPS.
- Configure secure headers and restrictive CORS.
- Use a non-root runtime user.
- Restrict network access to the database and internal services.
- Use least-privilege runtime database credentials.
- Separate migration credentials from application credentials.
- Apply dependency and container/image scanning where applicable.
- Disable development diagnostics and verbose errors.

## 4. Database deployment
- Review migrations before release.
- Back up before risky schema changes.
- Prefer backward-compatible expand/migrate/contract changes.
- Run migrations as a controlled deployment step.
- Verify schema version and application compatibility.
- Have a tested forward-fix or rollback plan.

## 5. Backups and recovery
Define and approve:
- Recovery Point Objective (RPO).
- Recovery Time Objective (RTO).
- Backup frequency and retention.
- Encryption and access restrictions.
- Off-site or separate-account backup strategy.
- Periodic restoration tests.
- Responsibility and escalation procedure.

A backup is not considered reliable until restoration has been tested.

## 6. Monitoring
Monitor:
- Application availability and latency.
- Error rates and failed jobs.
- Database health, connections and storage.
- Payment webhook failures and reconciliation mismatches.
- Notification delivery failures.
- Authentication abuse and rate-limit events.
- Backup completion and restoration-test status.

Use correlation/request IDs to connect logs across a request. Avoid logging secrets or unnecessary personal data.

## 7. Release and rollback
1. Review code, tests, security findings and migrations.
2. Deploy to staging and run smoke/E2E tests.
3. Back up production as required.
4. Deploy using a controlled release process.
5. Verify health checks and critical workflows.
6. Monitor errors and payment/notification processing.
7. Roll back application code if needed; handle database rollback only through a reviewed, safe migration plan.

## 8. Incident response
Document contacts, severity levels, containment, evidence preservation, credential rotation, recovery and post-incident review. Security incidents involving personal or financial data must follow applicable legal and contractual notification requirements.
