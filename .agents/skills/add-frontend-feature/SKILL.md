---
name: add-frontend-feature
description: Add or materially change a React frontend feature while preserving API boundaries, state ownership, theming, and accessibility.
---

# Add a Frontend Feature

Read ADR-002, ADR-006, and ADR-008 before implementation.

1. Place the feature in its owning product area. Share code only after multiple features demonstrate the same need.
2. Use the generated OpenAPI client and never import backend domain or implementation types.
3. Keep local state in React, server state in TanStack Query, and only genuinely shared non-server client state in Zustand.
4. Validate meaningful untrusted boundaries without maintaining redundant schemas that can drift from OpenAPI.
5. Preserve exact financial values and distinguish unavailable, stale, unsupported, and zero states.
6. Use semantic design tokens and verify system, light, and dark themes. Plain CSS remains valid when clearer.
7. Preserve semantic HTML, accessible names, keyboard and focus behavior, contrast, and non-color indicators for financial state.
8. Cover API-supported loading, empty, stale, partial-failure, error, and success states. Test observable behavior and accessibility-relevant interaction.

Do not introduce Redux, a full-stack React framework, runtime CSS-in-JS, or production micro-frontends without a demonstrated requirement and architecture review.
