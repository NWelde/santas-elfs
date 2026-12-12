# santas-elfs demo video

[![Santa tells Gregg off: "Ho ho NO, Gregg! One parcel. Not the planet."](santas-elfs-demo-poster.jpg)](santas-elfs-demo.mp4)

**[Watch the demo (33 seconds)](santas-elfs-demo.mp4)**

## In short

This is a screen recording of the real app, not an animation. Santa runs three
elves. Gregg tries to send his test present with another team's key, the vault
stays locked, Santa tells him off and hands the job to Sprocket. Sprocket then
asks first before he uses Santa's list, and Santa allows it once. The run uses
fake vaults, and the video says so. The 1Password tags show which 1Password
feature each step is built on.

## Pickup Only, extended cut

[Watch the extended film](pickup-only-extended.mp4) · [Download dialogue captions](pickup-only-extended.srt)

| Time | Scene |
| --- | --- |
| 0:00 | Sophie asks whether the sleigh story adds up. |
| 0:17 | Santa visits the data centre, route planner, wrapping line and letter reader. |
| 0:54 | Gregg joins Gift Wrapping. |
| 1:09 | Gregg gives his bot access to every vault. |
| 1:27 | The bot changes the default address for every parcel. |
| 1:51 | Santa rewinds and gives each team a separate vault. |
| 2:07 | The app recording shows the denial, the handoff and a one-time approval. |
| 2:40 | Sophie has a follow-up question. |

The animated tour imagines how Santa uses Codex, Claude Code and Grok.
The app footage comes from the standalone recording above and uses simulated vaults.
It includes a brief animated cutaway to the cottage.
The film uses synthetic voices and includes visible dialogue captions.

## Pickup Only, one-minute cut

[Watch the one-minute film](pickup-only.mp4) · [Download dialogue captions](pickup-only.srt)

Gregg tells his side of a fictional Christmas disaster.
The film adapts the characters from the team’s *Gregg Gets Everything* animation.
At about 31 seconds, the film switches to this app recording.
The workshop and Santa’s log appear side by side.
The recording uses simulated vaults throughout.
A brief animated cutaway shows one parcel landing at Gregg’s cottage.

The film includes visible captions. Use the separate captions for editing.
Running the recorder below only updates the standalone app demo.

## Storyboard

| Time | What you see | Caption |
|---|---|---|
| 0s | The quiet workshop | Santa coordinates three elves |
| 4s | Start the workshop | Gregg wants one test present |
| 9s | Santa's bubble, Gregg blushes | The vault stayed locked |
| 14s | Handoff to Sprocket | Exactly one parcel goes out |
| 19s | Sprocket asks, Santa says yes | He asks first |
| 28s | The 1Password panel | This run uses fake vaults |

## Make it again

1. Start the app: `npm run dev`.
2. In a second terminal: `npm run demo`.

The command clears the workshop, plays the story in Chrome at 1600 by 900,
and writes `santas-elfs-demo.mp4` (1080p, H.264) and the poster here. To
change only the edit, run `npm run demo -- --render-only`. It reuses the
last raw capture in `.santa/demo-raw/`, which is never committed.

It needs ffmpeg on the path, and Chrome. Without Chrome, run
`npx playwright install chromium` once. No login or secret is involved.

## For engineers

- Script: `scripts/demo/record.ts`. It waits for real screen states, not
  timers: the bubble text, the parcel line, the "Yes, once" button and the
  take-off line. If a state never appears, the recording fails instead of
  producing a video.
- The cursor and captions are a demo-only overlay injected into the page.
  They take no clicks.
- Timing markers go to `.santa/demo-raw/markers.json`. The edit trims the
  page load and takes the poster 1.2 seconds after the telling-off.
- `POST /api/v1/reset` clears the board without starting a run.
