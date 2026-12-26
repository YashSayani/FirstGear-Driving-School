# FirstGear — Security Requirements

## 1. Security objectives
Protect confidentiality, integrity and availability of personal, operational and financial data. Apply least privilege, deny-by-default authorization, secure defaults and defence in depth.

## 2. Threat model
Assets include credentials, learner/parent personal data, staff records, schedules, vehicle records, payment references, financial history, uploaded documents and audit records.

Threat actors include unauthenticated attackers, malicious users, compromised accounts, curious insiders and compromised integrations.

Key threats:
- Broken access control / IDOR
- Account takeover and credential stuffing
- Privilege escalation
- Injection and cross-site scripting
- CSRF and session theft
- Sensitive data exposure
- Malicious or oversized file uploads
- Forged/replayed payment webhooks
- Duplicate or concurrent financial operations
- Cross-branch data leakage
- Abuse of exports and reporting endpoints
- Secrets leakage and vulnerable dependencies

## 3. Authentication
- Use a mature, maintained authentication approach; do not invent cryptography.
- Hash passwords using Argon2id where supported, or bcrypt with a current, reviewed work factor.
- Never store plaintext or reversibly encrypted passwords.
- Use generic login failure messages and rate-limit authentication attempts.
- Support secure password reset with single-use, expiring tokens.
- Rotate or invalidate sessions after password change, account disablement and privilege changes.
- Set cookies `HttpOnly`, `Secure` and an appropriate `SameSite` policy when using cookie sessions.
- If bearer tokens are used, define short lifetimes, refresh-token rotation, revocation and secure storage. Avoid long-lived tokens in browser local storage.
- Require stronger authentication for privileged users where feasible.

## 4. Authorization
- Enforce permissions on the backend for every route and use case.
- Deny by default.
- Check both action permission and resource ownership/scope.
- Apply branch scope to all branch-owned data.
- Parent access requires an active, verified relationship to the learner.
- Instructor access is limited to assigned learners/lessons and explicitly permitted records.
- Receptionist permissions must be limited to operational duties.
- Never rely on hidden buttons or frontend route guards.
- Prevent mass assignment by mapping allowed fields explicitly.
- Re-check authorization for exports, downloads, background jobs and websocket/event subscriptions.

## 5. Input and application security
- Validate type, length, format, range and allowed values server-side.
- Use parameterized queries and safe ORM APIs.
- Encode output for its rendering context.
- Avoid unsafe HTML injection.
- Apply CSRF protection when cookie-based authentication is used.
- Configure restrictive CORS allowlists; never combine wildcard origins with credentials.
- Apply security headers, including a considered Content-Security-Policy.
- Limit request body size and rate-limit sensitive endpoints.
- Do not expose stack traces, SQL errors or internal implementation details to clients.

## 6. File uploads
- Allowlist required file types and extensions.
- Check actual file content/MIME, not only the filename or browser-provided content type.
- Enforce size limits.
- Generate server-side storage names; do not trust user paths.
- Store private documents outside the public web root or in private object storage.
- Authorize every download.
- Scan files for malware where supported.
- Do not execute uploaded content.

## 7. Payment security
- Treat the browser as untrusted.
- Verify payment status using the provider's server-side API and/or signed webhook.
- Verify webhook signature against the raw request body as required by the provider.
- Validate merchant/account, amount, currency, order/reference and final status.
- Store provider event/reference IDs with unique constraints.
- Make webhook handling idempotent and safe under retries or out-of-order delivery.
- Use a transaction to update payment state and related balances.
- Do not store card numbers, CVV or payment credentials.
- Record refunds as separate linked transactions; enforce refundable-balance limits.
- Reconcile internal records with provider reports.

## 8. Data protection
- Use HTTPS in every non-local environment.
- Encrypt backups and sensitive data at rest where appropriate.
- Keep secrets in a secret manager or protected environment configuration.
- Minimize collected personal data and restrict retention.
- Mask sensitive values in logs and UI.
- Restrict exports and log export activity.
- Use least-privilege database credentials; separate migration and runtime credentials.

## 9. Audit and monitoring
Audit privileged and financially sensitive actions: role/permission changes, admission changes, fee changes, discounts, payment/refund actions, due-date extensions, attendance overrides, vehicle status changes and exports.

Audit records should include actor, action, target, timestamp, outcome, request/correlation ID and a minimal change summary. Do not log passwords, tokens, secrets or full payment credentials. Protect audit records from ordinary modification/deletion.

## 10. Operational security
- Keep dependencies patched and scan for known vulnerabilities.
- Protect CI/CD secrets.
- Separate development, test and production data.
- Never use real personal data in test environments without authorization and protection.
- Back up and periodically test restoration.
- Establish incident response and credential rotation procedures.

## 11. Security acceptance criteria
A release is blocked by:
- Any confirmed cross-user or cross-branch data exposure.
- Any privilege escalation or missing backend authorization on a protected operation.
- Any plaintext password or secret committed to source control.
- Payment state trusted from the client.
- Duplicate financial processing under webhook retry.
- Unauthenticated access to private documents.
- Critical/high exploitable vulnerabilities without an approved mitigation.
