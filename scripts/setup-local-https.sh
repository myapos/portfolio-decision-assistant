#!/usr/bin/env bash

set -euo pipefail

hostname='portfolio-assistant.test'
certificate_directory='.local-certs'
hosts_entry="127.0.0.1 $hostname"

if ! command -v mkcert >/dev/null 2>&1; then
  echo 'mkcert is required to create and trust the local HTTPS certificate.' >&2
  echo 'Install mkcert and libnss3-tools, then run this command again.' >&2
  exit 1
fi

mkcert -install
mkdir -p "$certificate_directory"
mkcert \
  -cert-file "$certificate_directory/$hostname.pem" \
  -key-file "$certificate_directory/$hostname-key.pem" \
  "$hostname"

if ! getent hosts "$hostname" >/dev/null; then
  echo "Adding $hostname to /etc/hosts (sudo may ask for your password)..."
  printf '%s\n' "$hosts_entry" | sudo tee -a /etc/hosts >/dev/null
fi

echo
echo "Local HTTPS is ready at https://$hostname:5173."
echo 'Add that exact origin to the Auth0 callback, logout, and web-origin lists.'
