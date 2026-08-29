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

api_pid=''
web_pid=''

cleanup() {
  trap - EXIT INT TERM
  [[ -n "$api_pid" ]] && kill "$api_pid" 2>/dev/null || true
  [[ -n "$web_pid" ]] && kill "$web_pid" 2>/dev/null || true
  wait "$api_pid" "$web_pid" 2>/dev/null || true
}

trap cleanup EXIT INT TERM

npm run dev:api &
api_pid=$!
npm run dev:web &
web_pid=$!

wait -n "$api_pid" "$web_pid"
