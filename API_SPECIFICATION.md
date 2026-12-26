# FirstGear — API Specification Baseline

## 1. General conventions
- Use HTTPS outside local development.
- Prefix endpoints with a version, for example `/api/v1`.
- Use JSON request/response bodies unless a documented upload/download requires otherwise.
- Use consistent naming and ISO 8601 timestamps with timezone.
- Use explicit DTOs; do not expose database entities directly.
- Document every endpoint's authentication, permission, data scope, validation and side effects.

## 2. Example resource conventions
Illustrative only; finalize against SRS:
- `/auth/login`, `/auth/logout`, `/auth/refresh`
- `/learners`, `/learners/{learnerId}`
- `/admissions`, `/admissions/{admissionId}`
- `/lessons`, `/lessons/{lessonId}`, `/lessons/{lessonId}/reschedule`
- `/vehicles`, `/vehicles/{vehicleId}`
- `/installments`, `/installments/{installmentId}/extensions`
- `/payments`, `/payments/{paymentId}`
- `/payment-webhooks/{provider}`
- `/refunds`, `/refunds/{refundId}`
- `/notifications`
- `/reports/...`

## 3. HTTP semantics
- `GET`: read; no business mutation.
- `POST`: create or execute a command.
- `PUT`: replace a resource where appropriate.
- `PATCH`: partial update with an explicit allowed-field schema.
- `DELETE`: only where deletion is permitted by retention policy.

Return appropriate status codes: `200`, `201`, `202`, `204`, `400`, `401`, `403`, `404`, `409`, `422`, `429` and `500`. Do not reveal whether a protected resource exists when that would leak information.

## 4. Standard error format
Example contract:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request could not be processed.",
    "requestId": "opaque-correlation-id",
    "fieldErrors": {
      "phone": "Enter a valid phone number."
    }
  }
}
```

Do not return stack traces, SQL, secrets or internal host details.

## 5. Validation
- Validate all input on the server.
- Reject unknown fields for sensitive mutation endpoints where practical.
- Normalize values consistently.
- Apply length, range, format and enum constraints.
- Treat IDs, amounts, branch IDs, roles, ownership and status fields as untrusted.
- Never accept a client-computed balance or payment-success flag.

## 6. Pagination and filtering
Use bounded pagination. Define a default and maximum page size. Validate sort fields against an allowlist. Apply authorization/data scope before pagination and aggregation to prevent leakage through counts or filters.

## 7. Idempotency and concurrency
Use idempotency keys for operations that may be retried, especially payment initiation and other non-repeatable commands. Store key, actor, request fingerprint, outcome and expiry according to policy. Enforce uniqueness in the database.

For scheduling, use conflict-safe transactional logic. Return `409 Conflict` when a booking conflicts.

## 8. Payment webhook contract
- Verify provider signature using the provider's documented method.
- Validate event identity, amount, currency, merchant/account and reference.
- Persist the event ID with a unique constraint.
- Process atomically and idempotently.
- Acknowledge only according to provider retry requirements.
- Handle duplicate, delayed and out-of-order events safely.
- Never trust a frontend redirect as payment confirmation.

## 9. API documentation requirements
For every endpoint document:
1. Purpose and business workflow.
2. HTTP method and path.
3. Authentication requirement.
4. Permission and resource/branch scope.
5. Path/query/body schema.
6. Success response.
7. Validation and error responses.
8. Transactional side effects.
9. Idempotency/concurrency behavior.
10. Audit and notification effects.
