# FirstGear Technical Documentation Pack

This pack complements your existing `SRS.md` and `design.md`. Place those two files alongside these documents before asking Antigravity to plan implementation.

## Included documents
- `AGENTS.md` — project-wide instructions for the coding agent
- `ARCHITECTURE.md` — system boundaries, modules and architectural decisions
- `SECURITY.md` — security requirements and threat controls
- `DATABASE_DESIGN.md` — relational data model and integrity rules
- `RBAC_MATRIX.md` — roles, permissions and data-scope rules
- `API_SPECIFICATION.md` — API conventions and contract requirements
- `BUSINESS_WORKFLOWS.md` — operational workflows and state transitions
- `TESTING_STRATEGY.md` — quality, security and acceptance testing
- `DEPLOYMENT.md` — environments, deployment, backups and recovery
- `ERROR_HANDLING.md` — error contracts, logging and resilience
- `DECISIONS_AND_OPEN_QUESTIONS.md` — assumptions requiring confirmation

## Important
These documents are an engineering baseline, not a replacement for the approved SRS or UI design. Where an item conflicts with the SRS, flag the conflict and request a decision; do not silently override the SRS.

Before implementation:
1. Add your existing `SRS.md` and `design.md`.
2. Ask Antigravity to read every document.
3. Have it produce a consistency report and list unresolved decisions.
4. Approve the architecture and database design before generating migrations or application code.
