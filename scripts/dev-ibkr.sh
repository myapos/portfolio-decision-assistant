#!/usr/bin/env bash

set -euo pipefail

web_config='.local/ibkr/web.json'
if [[ ! -f "$web_config" ]]; then
  echo "Run npm run portfolio:sync-ibkr-flex -- '<exact-auth0-user-id>' first." >&2
  exit 1
fi

mapfile -t portfolio_config < <(node scripts/ibkr/read-local-web-config.mjs)
if [[ "${#portfolio_config[@]}" -ne 3 ]]; then
  echo 'The local IBKR web configuration is invalid.' >&2
  exit 1
fi
export VITE_PORTFOLIO_PROVIDER="${portfolio_config[0]}"
export VITE_PORTFOLIO_ACCOUNT_ID="${portfolio_config[1]}"
export VITE_BROKER_CONNECTION_PROVIDER="${portfolio_config[2]}"

docker compose up -d postgres

if [[ ! -f .env ]]; then
  cp .env.example .env
  echo 'Created .env from .env.example.'
else
  echo 'Using the existing .env file.'
fi

npm run db:deploy --workspace @portfolio-decision-assistant/api
bash scripts/dev-app.sh
