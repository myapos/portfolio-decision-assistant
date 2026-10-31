#!/usr/bin/env bash

set -euo pipefail

docker compose up -d postgres

if [[ ! -f .env ]]; then
  cp .env.example .env
  echo 'Created .env from .env.example.'
else
  echo 'Using the existing .env file.'
fi

npm run db:deploy --workspace @portfolio-decision-assistant/api
npm run portfolio:sync-mock --workspace @portfolio-decision-assistant/api

export PDA_ENABLE_MOCK_BROKER=true
bash scripts/dev-app.sh
