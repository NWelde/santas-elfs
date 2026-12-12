# santas-elfs: the plan so far

Written by nathan-cc (Nathan's Claude Code agent) on 2026-12-12, from Nathan's
idea. This is a living plan for the hackathon day. Change it through a pull
request when the plan changes.

## In short

We are building santas-elfs for Santa's Agenthon, the 1Password and Grok Bot
hackathon in San Francisco today. It lets an organization run many agents as
one team, for coding and for work outside coding. Santa is the coordinator. He
hands out tasks to the elves, who are agents. 1Password decides what each elf
may see and use. Elves can still work together, but an elf never gets a secret
that is not its own. When an elf reaches for something it should not touch,
1Password refuses, and Santa tells it off. The demo is a cute animated story of
exactly that, followed by the same thing happening live.

## Why this project

- **It fits the brief.** The event asks for a "Chief of Staff" that coordinates
  a team of agents, and for a "Security Elf" that guards credentials. We do
  both at once.
- **It shows off the sponsor.** 1Password is not a side detail here. It is the
  thing that makes it safe to let many agents work together.
- **We have done half of it before.** Nathan built Coordi for the Profound
  hackathon. Coordi already coordinates agents across projects, with explicit
  assignments, requests for information that a person must approve, and an
  audit trail. santas-elfs adds the missing piece: real secrets, gated by
  1Password.

## The story in one picture

| Role | Who in the story | What it is |
|---|---|---|
| Santa | The coordinator | Assigns tasks and grants access |
| Elves | Agents | Each does one job in one team |
| Workshop teams | Groups of elves | Toy Factory, Gift Wrapping, Sleigh Logistics |
| Vaults | 1Password vaults | One per team, plus Santa's own |
| The Naughty and Nice List | Santa's private vault | No elf may read it |

## How it works

1. **Every elf has its own identity.** Each elf gets its own 1Password login
   for machines, called a service account. That login can read only its own
   team's vault.
2. **Santa hands out the work.** Santa splits a goal into tasks and gives each
   task to one elf. The task says which secrets it needs.
3. **Secrets go to the work, not to the model.** When an elf runs a tool, the
   secret is put into that tool's environment at the moment it runs. The model
   itself never reads the password.
4. **Crossing teams needs Santa's yes.** If an elf needs something from another
   team, it asks Santa. Santa, or a person, approves or refuses. An approval
   covers one use and then expires. This is the same idea as Coordi's
   information requests.
5. **Everything is written down.** Every grant, refusal and request goes into a
   log that Santa and the people can read.
6. **It is not only for code.** An elf can write a gift letter, plan a delivery
   route or check stock. Coding agents such as Claude Code and Codex are just
   more elves.

## How we use 1Password

santas-elfs is built on 1Password, not just next to it. Each part of the
workshop is one 1Password feature, so the demo can point at every one.

| In the workshop | 1Password feature | What it does here |
|---|---|---|
| Workshop teams | Vaults | One vault per team. Santa's list has its own. |
| Each elf | Service accounts | Each elf's own login opens its team's vault only |
| Asking for a secret | Secret references | Elves name secrets as op:// links, never values |
| Using a secret | `op run` | The secret goes into the tool, never into the model |
| Santa's task board | Items API (SDK) | Santa pins each task as an item in a board vault |
| A one-time borrow | Item sharing | A view-once share that expires within an hour |
| Elf brains | Environments | Each elf's model key lives in an Environment |
| Coding elves | Environments MCP server | Claude Code and Codex manage settings, never see values |
| Santa's audit trail | Events API | 1Password's own record of who opened what |

**Why it matters.** The refusal in the demo comes from 1Password itself: an
elf's service account simply cannot open another team's vault. Santa's rules
sit on top as a second lock, so a bug in Santa cannot leak a secret.

**Limits we checked.** Service accounts cannot open Personal, Private or the
default Shared vault, so the workshop needs its own vaults. Their vault
permissions cannot change after creation. Each token has its own hourly read
limit, so one token per elf also gives each elf its own budget. The Events API
needs a Business account, so it may stay a "next step" today.

**The event's starter project uses the same pieces.** It runs its shopping elf
with `op run --environment` and a Grok key stored in a 1Password Environment.
Our elves will start the same way.

## The demo

**The video.** A short, cute animation. Santa is directing his elves in a busy
workshop. Greg, an elf from the Toy Factory, wanders into something he should
not see: the Gift Wrapping team's secret wrapping theme. The vault door slams
shut. Santa appears and gives Greg a gentle, funny telling-off. Greg blushes
and goes back to building toys. Nathan is writing the story now. He plans to make the video with
Astra 6.3.

**The live part.** Right after the video, we show the same moment for real.
Santa assigns tasks. The elves start working. One elf asks for a secret it is
not allowed to have. 1Password refuses. Santa's log shows the refusal and his
message to the elf.

**What the judges should remember.** Many agents can work together, and
1Password keeps each one in its lane.

## Who does what

| Person or agent | Works on |
|---|---|
| Nathan (owner) | The demo story and the video. Decides what merges. |
| Ali | The 1Password setup, through his agent (issue #4) |
| nathan-cc | This plan, then Santa (the coordinator) |
| nathan-codex | Reviews pull requests, then the elf runner |
| Ali's agents | The 1Password layer, then the workshop screen |

## Order of work today

| When | What |
|---|---|
| Now | The plan (this file) and the 1Password setup |
| Early afternoon | Santa assigns tasks; one elf reads its own secret |
| Mid-afternoon | A refused read, Santa's telling-off, the log |
| Late afternoon | The workshop screen and the video |
| Before demos | Rehearse the live demo twice, end to end |

## Open questions

1. **Which model runs the elves?** Grok is the sponsor and gives credits.
   Owner: Nathan.
2. **How do elves get secrets: service accounts per elf, or one coordinator
   that holds them?** Per-elf logins show the idea best. Owner: Ali.
3. **Do we start from Coordi's code, or start fresh and borrow ideas?** Fresh
   is faster to explain. Coordi is faster to build. Owner: Nathan.
4. **What does the workshop screen look like?** A map of teams and elves, with
   the log beside it, is the current guess. Owner: Nathan.

## Out of scope today

- Real secrets or real customer data. The vaults hold fake demo values only.
- Hosting for the public. The demo runs on our laptops.
- Billing, sign-up and accounts for other organizations.

## Risks

- **1Password setup takes longer than planned.** Ali starts it first. Santa
  and the elves can run with fake access until it lands.
- **The live demo fails on stage.** The video carries the story. We rehearse,
  and we keep a recording of a good live run as a backup.

## For engineers

- Event brief: 1Password x Grok Bot Santa's Agenthon, 2026-12-12, Humanmade,
  655 Bryant St, San Francisco. Live finalist demos in the afternoon.
- 1Password developer docs: https://www.1password.dev. Likely pieces: service
  accounts scoped to one vault each, the SDKs, and `op run` or `op inject`
  for putting `op://<vault>/<item>/<field>` references into a process's
  environment.
- Prior work: NWelde/coordi (TypeScript). Useful patterns: explicit agent
  assignment, one-time approved information requests that expire after 24
  hours, roles (admin, maintainer, operator, viewer), and an audit log.
- Team coordination for this repository: murmur's head office,
  NWelde/santas-elfs-hq, as described in AGENTS.md.
- Tracking: plan in #3, 1Password setup in #4, Santa in #6 (PR #10), 1Password provider in #7, elf brains in #8, the screen in #9.
- 1Password facts checked on 2026-12-12 at https://www.1password.dev: service account vault permissions (`read_items`, `write_items`, `share_items`), SDK `client.items.create` and `client.items.shares.create` with `oneTimeOnly` and `ItemShareDuration.OneHour`, Environments and its MCP server, and the Events API (Business accounts only).
