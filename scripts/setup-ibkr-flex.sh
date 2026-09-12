#!/usr/bin/env bash

set -euo pipefail

config_directory='.local/ibkr'
config_file="$config_directory/flex.env"

if [[ -e "$config_file" ]]; then
  echo "$config_file already exists; refusing to overwrite it." >&2
  exit 1
fi

read -r -p 'Flex Query ID: ' query_id
read -r -s -p 'Flex Web Service token (input hidden): ' token
echo

if [[ ! "$query_id" =~ ^[0-9]+$ ]]; then
  echo 'The Flex Query ID must contain only digits.' >&2
  exit 1
fi

if [[ ! "$token" =~ ^[0-9]+$ ]]; then
  echo 'The Flex token must contain only digits.' >&2
  exit 1
fi

umask 077
mkdir -p "$config_directory"
printf 'IBKR_FLEX_QUERY_ID=%s\nIBKR_FLEX_TOKEN=%s\n' \
  "$query_id" \
  "$token" > "$config_file"

echo "Saved the local Flex configuration to $config_file with owner-only permissions."
echo 'The file is ignored by Git. Never paste its contents into logs or chat.'
