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

| Vault | What it holds | Who can read it |
|---|---|---|
| Toy Factory | Fake parts supplier login | Toy Maker Elf |
| Gift Wrapping | Fake ribbon supplier login | Wrapping Elf |
| Sleigh Logistics | Fake route planner key | Sleigh Elf |
| Naughty and Nice List | Santa's private list | No elf. People only. |
| Elf Tokens | Each elf's service account token | People only |

A service account can only be given vaults when it is created. To change what
an elf can read, make a new service account and retire the old one.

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
2. Sign in to the santas-elfs account as a person, so you can read the Elf
   Tokens vault.
3. Load the Wrapping Elf's token as shown above.
4. Run `scripts/1password-check.sh`.

The script reads the Wrapping Elf's own secret, then tries the Naughty and
Nice List. It passes when the first read works and the second is refused.
Point it at other secrets with `OWN_SECRET` and `OTHER_SECRET`.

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

## Running the app on 1Password

Signed in as a person, start the workshop with the tokens put in place by
`op run`:

```bash
op run --env-file=.env.example -- npm run dev
```

`.env.example` holds only `op://` links to the Elf Tokens vault, one per
identity: `OP_TOKEN_SANTA`, `OP_TOKEN_JINGLE`, `OP_TOKEN_GREGG` and
`OP_TOKEN_SPROCKET`. Without Santa's token, or when started without `op run`,
the app uses the fake vaults. To check the real account without the screen:
`op run --env-file=.env.example -- npx tsx scripts/onepassword-try.ts`.

When an elf's read fails, the app asks Santa's login to read the same secret.
If Santa can, the elf was refused, and Santa tells it off. If Santa cannot,
the reference is wrong or 1Password is unreachable, and the task fails
instead.

## Facts worth knowing

- When `OP_SERVICE_ACCOUNT_TOKEN` is set, `op` acts as that service account,
  not as the signed-in person. Unset it to act as yourself again.
- A service account cannot be given access to a person's Private vault.
- Service accounts are rate limited per hour. A demo run uses a handful of
  reads, so this is not a concern today.
- The Node SDK closes a login when its client object is garbage collected.
  Keep the whole client, not only `client.secrets`, or later reads fail with
  "invalid client id". This broke Santa's reads once, on 2026-12-12.

## For engineers

- The Node SDK, `@1password/sdk`, takes the same token and resolves the same
  `op://` references. Santa's secret provider, `server/onepassword.ts`, is
  built on it (#7).
- `scripts/1password-setup.sh` builds everything above. An owner or admin
  runs it, signed in as a person. It generates the fake values at run time,
  saves each elf's token in Elf Tokens without printing it, and skips what
  already exists, so it is safe to run twice.
- Service accounts are created with `op service-account create <name>
  --vault "<vault>:read_items"`. Vault access cannot be changed afterwards.
