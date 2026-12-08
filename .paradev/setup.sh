#!/usr/bin/env bash
# Paradev workspace setup for cursorboy.com (Next.js + pnpm).
set -euo pipefail

# Use the pnpm version pinned in package.json's "packageManager" when corepack is available.
if command -v corepack >/dev/null 2>&1; then
  corepack enable >/dev/null 2>&1 || true
fi

pnpm install --frozen-lockfile

# Copy local env (ANTHROPIC_API_KEY for the /api/build route) from the main checkout.
ROOT="${SUPERSET_ROOT_PATH:-}"
if [ -n "$ROOT" ] && [ "$ROOT" != "$PWD" ]; then
  for f in .env .env.local; do
    if [ -f "$ROOT/$f" ] && [ ! -f "$f" ]; then
      cp "$ROOT/$f" "$f"
      echo "Copied $f from root checkout"
    fi
  done
fi
