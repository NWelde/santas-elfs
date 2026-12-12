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
ensure_vault "North Pole Board"      "santas-elfs demo: Santa's task board. Santa writes it, no elf reads it."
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

# name, note, then one or more "vault:permissions" grants.
# A service account's vault access is fixed when it is made, so get it right here.
ensure_account() {
  local name="$1" note="$2"; shift 2
  if has_item "Elf Tokens" "$name"; then
    echo "service account exists: $name"
    return
  fi
  local grants=() g
  for g in "$@"; do grants+=(--vault "$g"); done
  local token
  # The token passes through a command argument for a moment. That is fine on
  # a one-person laptop; it is never echoed, logged or written to a file.
  # If saving fails after the account is made, the token is lost: delete that
  # service account in the 1Password web app before running this again, or a
  # rerun makes a second one with the same name.
  token="$(op service-account create "$name" "${grants[@]}" --raw)"
  op item create --vault "Elf Tokens" --category "API Credential" --title "$name" \
    "credential=$token" "notesPlain=$note" >/dev/null
  token=""
  echo "service account created: $name, token saved in Elf Tokens"
}

# Story names: Jingle is the Toy Maker Elf, Gregg is the Wrapping Elf,
# Sprocket is the Sleigh Elf. The 1Password names stay as first made.
ensure_account "Toy Maker Elf" "Jingle. Reads only the Toy Factory vault." "Toy Factory:read_items"
ensure_account "Wrapping Elf"  "Gregg. Reads only the Gift Wrapping vault." "Gift Wrapping:read_items"
ensure_account "Sleigh Elf"    "Sprocket. Reads only the Sleigh Logistics vault." "Sleigh Logistics:read_items"

SANTA_RIGHTS="read_items,write_items,share_items"
ensure_account "Santa" "Santa. Reads, writes and shares every workshop vault and the North Pole Board." \
  "Toy Factory:$SANTA_RIGHTS" "Gift Wrapping:$SANTA_RIGHTS" "Sleigh Logistics:$SANTA_RIGHTS" \
  "Naughty and Nice List:$SANTA_RIGHTS" "North Pole Board:$SANTA_RIGHTS"

echo
echo "Done. Next: scripts/1password-check.sh (see docs/knowledge/1password.md)."
