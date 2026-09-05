#!/usr/bin/env bash

set -euo pipefail

echo 'Running API authentication and authorization checks...'
npm test --workspace @portfolio-decision-assistant/api -- \
  src/modules/portfolio/api/portfolio-routes.test.ts

echo 'Running SPA authentication boundary checks...'
npm test --workspace @portfolio-decision-assistant/web -- \
  src/features/auth/auth-config.test.ts \
  src/features/auth/components/authenticated-app.test.tsx \
  src/features/auth/components/user-menu.test.tsx

echo
echo 'Automated authentication checks passed.'
echo
echo 'Complete these checks manually against the configured Auth0 tenant:'
echo '  [ ] A fresh login requires the configured second factor.'
echo '  [ ] Refreshing or reopening the SPA restores the Auth0 session.'
echo '  [ ] Sign out removes access to protected portfolio data.'
echo '  [ ] Auth0 and application logs contain no tokens or credentials.'
echo '  [ ] Browser localStorage contains no authentication tokens.'
