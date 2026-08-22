---
name: add-broker-integration
description: Add or materially extend a read-only broker integration while preserving canonical models, capability boundaries, normalization, and reconciliation semantics.
---

# Add a Broker Integration

Read ADR-003, ADR-005, ADR-007, and ADR-008 before designing the integration.

1. Establish the provider's actual API, authentication, read-only permissions, identifiers, pagination, freshness, absence semantics, rate limits, and supported resources from authoritative documentation or inspected responses. Record uncertainties; do not infer unsupported behavior.
2. Implement the smallest mandatory `BrokerAdapter` contract and only capabilities the provider genuinely supports. Keep provider clients, DTOs, endpoint names, credentials, and error payloads internal.
3. Validate responses and normalize into canonical models. Use exact decimals, distinguish unavailable from zero, and retain provenance where relevant.
4. Translate failures into canonical broker errors without leaking secrets or provider semantics.
5. Preserve stable provider identifiers. Make equivalent synchronization idempotent and define non-destructive, resource-specific missing-record behavior.
6. Apply generic reconciliation only after provider interpretation produces canonical meaning. Preserve prior state on resource failure and update freshness per successful resource.
7. Test capabilities, validation, normalization, precision, missing data, errors, idempotency, and partial failures.
8. Verify that provider-specific types and conditionals did not leak into application/domain code or generic reconciliation.

If provider evidence contradicts an ADR, stop before hiding the conflict behind an adapter workaround and present the evidence, impact, options, and recommendation.
