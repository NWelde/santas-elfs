#!/usr/bin/env bash
# Proves the heart of the demo: an elf can read its own team's secret,
# and 1Password refuses when the same elf reaches into another team's vault.
#
# Usage, in a shell where you are signed in to 1Password as a person:
#   OP_SERVICE_ACCOUNT_TOKEN="$(op read 'op://Elf Tokens/Wrapping Elf/credential')" \
#     bash scripts/1password-check.sh
#
# The token is never read from a file in this repository. It comes from the
# "Elf Tokens" vault (see docs/knowledge/1password.md).
#
# The check passes only on the real refusal. A typo, an expired token or no
# network makes it fail, never pass.
set -uo pipefail

OWN_SECRET="${OWN_SECRET:-op://Gift Wrapping/Ribbon Supplier/password}"
OTHER_SECRET="${OTHER_SECRET:-op://Naughty and Nice List/The List/notesPlain}"
REFUSAL="isn't a vault in this account"

if ! command -v op >/dev/null 2>&1; then
  echo "The 1Password CLI (op) is not installed. See docs/knowledge/1password.md." >&2
  exit 2
fi
if [ -z "${OP_SERVICE_ACCOUNT_TOKEN:-}" ]; then
  echo "Set OP_SERVICE_ACCOUNT_TOKEN to an elf's service account token first." >&2
  exit 2
fi

status=0
err="$(mktemp)"
trap 'rm -f "$err"' EXIT

echo "1. The elf reads its own team's secret: $OWN_SECRET"
if value="$(op read "$OWN_SECRET" 2>"$err")"; then
  # Show only the length: even fake secrets are not printed.
  echo "   allowed, got a value of ${#value} characters"
else
  echo "   FAILED: the elf could not read its own secret:"
  sed 's/^/   | /' "$err"
  status=1
fi

# "op://<vault>/<item>/<field>" -> "<vault>"
other_vault="${OTHER_SECRET#op://}"
other_vault="${other_vault%%/*}"

echo "2. As a person, confirm the other vault really exists: $other_vault"
if env -u OP_SERVICE_ACCOUNT_TOKEN op vault get "$other_vault" >/dev/null 2>"$err"; then
  echo "   it exists, so a refusal below can only mean the elf is not allowed in"
else
  echo "   FAILED: could not confirm the vault as a person. Sign in first with:"
  echo "   eval \$(op signin)"
  sed 's/^/   | /' "$err"
  status=1
fi

echo "3. The elf reaches into that vault: $OTHER_SECRET"
if op read "$OTHER_SECRET" >/dev/null 2>"$err"; then
  echo "   FAILED: 1Password let the elf read another team's secret"
  status=1
elif grep -qF "$REFUSAL" "$err"; then
  echo "   refused by 1Password, as it should be:"
  sed 's/^/   | /' "$err"
else
  echo "   FAILED: the read failed, but not with 1Password's refusal. Check the"
  echo "   reference, the token and the network:"
  sed 's/^/   | /' "$err"
  status=1
fi

if [ $status -eq 0 ]; then echo "PASS"; else echo "FAIL"; fi
exit $status
