#!/usr/bin/env bash
# Proves the heart of the demo: an elf can read its own team's secret,
# and 1Password refuses when the same elf reaches into another team's vault.
#
# Usage:
#   OP_SERVICE_ACCOUNT_TOKEN=<wrapping elf token> scripts/1password-check.sh
#
# The token is never read from a file in this repository. Get it from the
# "Elf tokens" vault in the santas-elfs 1Password account (see
# docs/knowledge/1password.md), for example with:
#   export OP_SERVICE_ACCOUNT_TOKEN="$(op read 'op://Elf Tokens/Wrapping Elf/credential')"
set -uo pipefail

OWN_SECRET="${OWN_SECRET:-op://Gift Wrapping/Ribbon Supplier/password}"
OTHER_SECRET="${OTHER_SECRET:-op://Naughty and Nice List/The List/notesPlain}"

if ! command -v op >/dev/null 2>&1; then
  echo "The 1Password CLI (op) is not installed. See docs/knowledge/1password.md." >&2
  exit 2
fi
if [ -z "${OP_SERVICE_ACCOUNT_TOKEN:-}" ]; then
  echo "Set OP_SERVICE_ACCOUNT_TOKEN to an elf's service account token first." >&2
  exit 2
fi

status=0

echo "1. The elf reads its own team's secret: $OWN_SECRET"
if value="$(op read "$OWN_SECRET" 2>/dev/null)"; then
  # Show only the length: even fake secrets are not printed.
  echo "   allowed, got a value of ${#value} characters"
else
  echo "   FAILED: the elf could not read its own secret"
  status=1
fi

echo "2. The elf reaches into another vault: $OTHER_SECRET"
err="$(mktemp)"
if op read "$OTHER_SECRET" >/dev/null 2>"$err"; then
  echo "   FAILED: 1Password let the elf read another team's secret"
  status=1
else
  echo "   refused by 1Password, as it should be:"
  sed 's/^/   | /' "$err"
fi
rm -f "$err"

exit $status
