---
name: review-architecture-decision
description: Evaluate a consequential technical decision or ADR conflict against project evidence and determine whether a new ADR is warranted.
---

# Review an Architecture Decision

Use this workflow for consequential choices, proposed architecture changes, or evidence that conflicts with an ADR—not ordinary local implementation choices.

1. State the concrete problem, current requirements, and observed evidence. Separate facts from assumptions and future possibilities.
2. Read every materially related ADR and identify the existing decision, rationale, and constraints.
3. Describe the smallest credible options, including retaining the current decision when viable.
4. Compare project-relevant trade-offs: correctness, financial safety, security, boundary clarity, operational cost, maintainability, reversibility, and present scale.
5. Recommend the simplest adequate option and state what evidence would justify revisiting it.
6. Create or supersede an ADR only when the choice materially changes an accepted boundary, technology, security model, data authority, deployment model, or lasting trade-off.

For an ADR conflict, present the existing decision and assumption, new evidence, conflict and impact, options and trade-offs, and recommendation. Do not silently implement around the conflict or introduce speculative complexity as a compromise.
