# 1Password for santas-elfs

## In short

Each elf is an agent with its own 1Password login for machines, called a
service account. Each service account can read one vault: its own team's.
When an elf reaches into another team's vault, 1Password refuses. That refusal
is the heart of the demo. Every secret in these vaults is fake.

## The account

- One 1Password account for the hackathon, owned by Ali. Ask Ali for its
  sign-in address: this repository is public, so it is not written here.
- Nathan is invited as a member, and is given access to the Elf Tokens vault
  so his agents can run the elves.
- Sign-in details stay with each person. They are never written here.

## Vaults and who can read them

| Vault | What it holds | Who can open it |
|---|---|---|
| Toy Factory | Fake parts supplier login | Jingle, Santa |
| Gift Wrapping | Fake ribbon supplier login | Gregg, Santa |
| Sleigh Logistics | Fake route planner key | Sprocket, Santa |
| Naughty and Nice List | Santa's private list | Santa only |
| North Pole Board | Santa's task board | Santa only |
| Elf Tokens | Every service account's token | People only |

Elves can only read their own vault. Santa can read, write and share items in
every vault except Elf Tokens. He shares an item once when he approves a
borrow, and he writes tasks to the North Pole Board.

A service account can only be given vaults when it is created. To change what
an elf can read, make a new service account and retire the old one.

## Elves in the story and in 1Password

The service accounts were made before the story named the elves. The
1Password names stay; the story names are in each token item's note.

| Story name | Team | Service account and token item |
|---|---|---|
| Jingle | Toy Factory | Toy Maker Elf |
| Gregg | Gift Wrapping | Wrapping Elf |
| Sprocket | Sleigh Logistics | Sleigh Elf |
| Santa | All of them | Santa |

## The secrets

Each team vault has one item. The references below are what the code asks
for. A reference has the form `op://<vault>/<item>/<field>`.

| Reference | Kind |
|---|---|
| `op://Toy Factory/Parts Supplier/password` | Login |
| `op://Gift Wrapping/Ribbon Supplier/password` | Login |
| `op://Sleigh Logistics/Route Planner/credential` | API credential |
| `op://Naughty and Nice List/The List/notesPlain` | Secure note |

## How tokens are shared

A service account token is shown once, when the account is made. It goes
straight into the Elf Tokens vault and nowhere else: never into this
repository, a chat or an issue. To use one, read it into the environment:

```bash
export OP_SERVICE_ACCOUNT_TOKEN="$(op read 'op://Elf Tokens/Wrapping Elf/credential')"
```

## Repeat the allowed and refused read

1. Install the 1Password CLI, version 2.18 or later
   (https://developer.1password.com/docs/cli/get-started).
2. Sign in to the santas-elfs account as a person, with `eval $(op signin)`,
   so you can read the Elf Tokens vault.
3. In the same shell, run the check with Gregg's (the Wrapping Elf's) token:

```bash
OP_SERVICE_ACCOUNT_TOKEN="$(op read 'op://Elf Tokens/Wrapping Elf/credential')" \
  bash scripts/1password-check.sh
```

The script reads Gregg's own secret. Then it confirms, as you, that the
Naughty and Nice List really exists. Then it tries to read the list as Gregg.
It prints PASS only when the first read works and the last one fails with
1Password's refusal. Any other failure, such as a typo, an expired token or no
network, prints FAIL. Point it at other secrets with `OWN_SECRET` and
`OTHER_SECRET`.

## What a run looks like

First run, 2026-12-12, as the Wrapping Elf:

```text
1. The elf reads its own team's secret: op://Gift Wrapping/Ribbon Supplier/password
   allowed, got a value of 24 characters
2. The elf reaches into another vault: op://Naughty and Nice List/The List/notesPlain
   refused by 1Password, as it should be:
   | [ERROR] ... could not read secret 'op://Naughty and Nice List/The List/notesPlain':
   | could not get item Naughty and Nice List/The List: "Naughty and Nice List"
   | isn't a vault in this account. Specify the vault with its ID or name.
```

1Password does not say "access denied". To an elf, a vault it may not read
simply does not exist. Santa's code must treat "isn't a vault in this account"
as a refusal, not as a typo.

## Facts worth knowing

- When `OP_SERVICE_ACCOUNT_TOKEN` is set, `op` acts as that service account,
  not as the signed-in person. Unset it to act as yourself again.
- A service account cannot be given access to a person's Private vault.
- Service accounts are rate limited per hour. A demo run uses a handful of
  reads, so this is not a concern today.

## For engineers

- The Node SDK, `@1password/sdk`, takes the same token and resolves the same
  `op://` references. Issue #7 builds Santa's secret provider on it.
- `scripts/1password-setup.sh` builds everything above. An owner or admin
  runs it, signed in as a person. It generates the fake values at run time,
  saves each token in Elf Tokens without printing it, and skips what already
  exists, so it is safe to run twice. One gap: if a service account is made
  but saving its token fails, delete that service account in the web app
  before rerunning, or the rerun makes a second one.
- Not done yet: the `santa-elf` Environment with the Grok key, for #8. It
  needs a Grok key, and Environments are set up in the 1Password app.
- Service accounts are created with `op service-account create <name>
  --vault "<vault>:read_items"`. Vault access cannot be changed afterwards.
