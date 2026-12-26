# FirstGear — Error Handling and Reliability

## 1. Principles
- Fail safely and predictably.
- Do not leak internal details to clients.
- Preserve data consistency.
- Make transient operations retryable only when safe.
- Provide useful, non-sensitive feedback to users.
- Log enough context to diagnose problems without recording secrets or excessive personal data.

## 2. Error categories
- Validation: invalid or missing input.
- Authentication: missing/invalid credentials.
- Authorization: insufficient permission or scope.
- Not found: resource unavailable or intentionally concealed.
- Conflict: duplicate, invalid state transition or scheduling conflict.
- Rate limited: caller exceeded policy.
- External dependency: payment, messaging or storage provider failure.
- Internal: unexpected application/database failure.

## 3. API response
Use the common error contract in `API_SPECIFICATION.md`. Include a stable machine-readable code and request ID. Field-level errors may be returned for validation. Do not expose stack traces, SQL, file paths, tokens or infrastructure details.

## 4. Logging
Use structured logs with:
- Timestamp
- Severity
- Service/module
- Request/correlation ID
- Actor ID where appropriate
- Event/error code
- Safe target reference
- Outcome and duration

Never log passwords, authentication tokens, session cookies, secrets, CVV/card data or full sensitive documents. Mask or omit personal data unless strictly required.

## 5. Transactions and partial failure
- Use database transactions for related writes.
- Roll back on failure.
- Do not send a success response before the durable operation commits.
- For external side effects, use an outbox or durable job pattern when reliable delivery is required.
- Make handlers idempotent where retries may occur.

## 6. Retry policy
- Retry only transient failures.
- Use bounded exponential backoff with jitter.
- Set timeouts.
- Avoid retry storms.
- Do not blindly retry non-idempotent payment or booking commands.
- Use idempotency keys and unique event identifiers.

## 7. External provider failures
Payment, notification and storage failures should have explicit states and operational visibility. Do not silently discard failed events. Provide safe retry/reconciliation mechanisms and alert on persistent failures.

## 8. User experience
Provide actionable messages without exposing implementation details. Preserve safe user input where possible. Distinguish validation errors from system failures. Never show a false success when the server operation failed.

## 9. Operational alerts
Alert on repeated server errors, payment mismatches, webhook backlog, failed backups, notification backlog, suspicious authentication activity and database resource exhaustion. Define ownership and response expectations before production.
