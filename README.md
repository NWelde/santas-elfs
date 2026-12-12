# santas-elfs

Santa coordinates a team of agents, the elves, and 1Password decides what each
elf may see and use. Elves work together, but an elf only opens its own team's
vault. When Gregg from Gift Wrapping tries to dispatch his test present with
Sleigh Logistics' key, 1Password keeps it locked, Santa tells him off, and
hands the job to Sprocket, who owns that key. Exactly one parcel goes out.
When an elf asks first, Santa can allow one use of a secret.

Built for Santa's Agenthon (1Password and Grok Bot, December 2026), on top of
the foundation of Coordi. The plan is in `docs/design/santas-elfs-plan.md`.


**[Watch Pickup Only, the extended cut](docs/demo/pickup-only-extended.mp4)** (2:50)

Sophie asks how nine reindeer can deliver everything in one night.
Santa shows her the data centre. Then Gregg clicks “Select all.”

The [workshop recording](docs/demo/README.md) in the film uses simulated vaults.
You can also watch the [one-minute cut](docs/demo/pickup-only.mp4).

## Run it

You need Node 22.12 or newer.

```sh
npm install
npm run dev
```

Open http://localhost:5173 and press **Start the workshop**. When Sprocket asks
to borrow Santa's list, answer him in Santa's log.

With no 1Password token set, the workshop runs on fake vaults with obviously
fake values. See `.env.example` for how 1Password plugs in.

**Give the elves a brain.** Type a task into "Write to an elf" and the elf
plans it. With a Grok key, Grok plans the steps live, including which secret
the elf wants, and Santa still decides what it may open. The key lives in the
1Password Environment `santa-elf` and is loaded at start-up:

```sh
op run --environment <environment id> -- npm run dev
```

Without a key the elves follow their script, and the screen says so.

## Check it

```sh
npm test          # Santa's rules: grants, refusals, telling-offs, one-time borrows, no leaks
npm run build     # type check and production build
```

## How it fits together

| Part | What it does |
|---|---|
| `server/santa.ts` | Santa: assigns tasks, guards every secret, keeps the log |
| `server/secrets.ts` | Where secrets come from: fake vaults now, 1Password next (#7) |
| `server/elves.ts` | How elves plan their work: scripted now, a model next (#8) |
| `shared/workshop.ts` | The types every part shares |
| `src/` | The workshop screen (#9 turns it into the demo screen) |
