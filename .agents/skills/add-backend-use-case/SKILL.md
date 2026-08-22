---
name: add-backend-use-case
description: Add or change a backend application use case while preserving module ownership, dependency direction, persistence boundaries, and testability outside Fastify.
---

# Add a Backend Use Case

Read the relevant ADRs, especially ADR-001, ADR-004, ADR-005, and ADR-008.

1. Identify the business capability, owning module, inputs, outcome, authority, and consistency boundary.
2. Keep domain rules and application orchestration independent of Fastify, Prisma, and provider SDKs.
3. Depend on public contracts or repository ports for real boundaries. Do not create interfaces mechanically.
4. Put genuinely cross-module workflows in explicit orchestration. Use direct calls when the caller needs an outcome; do not add a mediator or event abstraction without demonstrated need.
5. Validate untrusted input at its boundary and preserve exact decimals, provenance, missing-data meaning, and explicit rounding.
6. Scope transactions to business consistency requirements, including independent partial-sync resources.
7. Test the use case without starting Fastify. Add integration tests only when persistence, transactions, or transport are under test.
8. Confirm dependencies point inward and no module bypasses another module's public contract or persistence ownership.

If the use case requires a materially new boundary or contradicts an ADR, perform an architecture decision review before implementing that part.
