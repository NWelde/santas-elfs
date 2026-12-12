#!/usr/bin/env bash
# Builds the santas-elfs workshop in 1Password: one vault per team, one fake
# secret in each, Santa's private list, and one service account per elf that
# can read only its own team's vault.
#
# Run it as a signed-in person (an owner or admin of the account), in your own
# terminal. It is safe to run twice: anything that already exists is skipped.
#
# Secrets are generated here at run time, so no value, fake or not, is ever
# written into this repository. Each elf's token goes straight into the
# "Elf Tokens" vault and is never printed.
set -euo pipefail

# Act as the person, never as an elf.
unset OP_SERVICE_ACCOUNT_TOKEN

if ! op whoami >/dev/null 2>&1; then
  echo "Signing in to 1Password. Your password stays in this terminal."
  if [ -z "$(op account list 2>/dev/null)" ]; then
    eval "$(op account add --signin)"
  else
    eval "$(op signin)"
  fi
fi
op whoami

ensure_vault() {
  if op vault get "$1" >/dev/null 2>&1; then
    echo "vault exists: $1"
  else
    op vault create "$1" --description "$2" >/dev/null
    echo "vault created: $1"
  fi
}

has_item() { op item get "$2" --vault "$1" >/dev/null 2>&1; }

random_value() { head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24; }

ensure_vault "Toy Factory"           "santas-elfs demo: Toy Factory team. Fake values only."
ensure_vault "Gift Wrapping"         "santas-elfs demo: Gift Wrapping team. Fake values only."
ensure_vault "Sleigh Logistics"      "santas-elfs demo: Sleigh Logistics team. Fake values only."
ensure_vault "Naughty and Nice List" "santas-elfs demo: Santa only. No elf may read this."
ensure_vault "Elf Tokens"            "santas-elfs demo: each elf's service account token. People only."

if ! has_item "Toy Factory" "Parts Supplier"; then
  op item create --vault "Toy Factory" --category login --title "Parts Supplier" \
    --url "https://parts.example.com" --generate-password=24,letters,digits \
    username=toy-maker-elf >/dev/null
  echo "item created: Toy Factory / Parts Supplier"
fi
if ! has_item "Gift Wrapping" "Ribbon Supplier"; then
  op item create --vault "Gift Wrapping" --category login --title "Ribbon Supplier" \
    --url "https://ribbons.example.com" --generate-password=24,letters,digits \
    username=wrapping-elf >/dev/null
  echo "item created: Gift Wrapping / Ribbon Supplier"
fi
if ! has_item "Sleigh Logistics" "Route Planner"; then
  op item create --vault "Sleigh Logistics" --category "API Credential" --title "Route Planner" \
    "credential=$(random_value)" >/dev/null
  echo "item created: Sleigh Logistics / Route Planner"
fi
if ! has_item "Naughty and Nice List" "The List"; then
  op item create --vault "Naughty and Nice List" --category "Secure Note" --title "The List" \
    "notesPlain=Nice: everyone who wraps neatly. Naughty: elves who peek in other vaults." >/dev/null
  echo "item created: Naughty and Nice List / The List"
fi

# name, team vault
ensure_elf() {
  if has_item "Elf Tokens" "$1"; then
    echo "elf exists: $1"
    return
  fi
  local token
  # The token passes through a command argument for a moment. That is fine on
  # a one-person laptop; it is never echoed, logged or written to a file.
  token="$(op service-account create "$1" --vault "$2:read_items" --raw)"
  op item create --vault "Elf Tokens" --category "API Credential" --title "$1" \
    "credential=$token" "notesPlain=Service account for $1. Reads only the $2 vault." >/dev/null
  token=""
  echo "elf created: $1 (reads $2), token saved in Elf Tokens"
}

ensure_elf "Toy Maker Elf" "Toy Factory"
ensure_elf "Wrapping Elf"  "Gift Wrapping"
ensure_elf "Sleigh Elf"    "Sleigh Logistics"

echo
echo "Done. Next: scripts/1password-check.sh (see docs/knowledge/1password.md)."
