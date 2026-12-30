# Session 1 — Building "House Call" (2026-12-30)

AI coding-session record for the make.fun bounty **"Make the best
curling game"**. This is a faithful summary of the session: what was
asked, the decisions taken, what was actually built and how it was
tested. Nothing here describes work that did not happen.

## The brief

Build a complete, original curling game as offline static files
(`game/index.html`, no network requests, playable from `file://`),
with 3–4 real gameplay screenshots (PNG, long side ≤ 1280, short side
≥ 480, ≤ 256 KiB each), a README, a session transcript, a root
`main.ts` runnable on Node 22.18+ that validates the package and
writes `out/result.json`, and an MIT `LICENSE`. Judging is pairwise by
an AI referee looking at screenshots and source, so first-impression
visuals and readable code both matter. A round deadline the same
evening meant shipping a solid playable version first.

Required gameplay: aim, power, curl (rotation), ice friction, stone
collisions, house scoring, multiple ends, an AI opponent, a
scoreboard, restart, and instructions. Desktop browser, keyboard +
mouse.

## Design decisions

- **One self-contained HTML file** (~1,100 lines: markup, CSS, JS).
  No build step, no assets, no fonts, no network — art is canvas-drawn,
  sound is WebAudio-synthesised. This makes the offline requirement
  trivially true and the source easy to review top to bottom.
- **Landscape sheet** (hack left, house right) so the whole sheet fits
  a 1280×720 frame without scrolling; a camera transform adds a
  follow-cam while a stone slides and a house close-up zoom.
- **Match format:** 3 ends × 6 stones per team, hammer passes to the
  team that did not score, blank ends keep the hammer. Simplified
  club rules (hog-line, back-line and out-of-sheet removals; no
  free-guard-zone rule) — documented in the in-game help and README.
- **Controls:** mouse aim with a simulated dotted trajectory preview
  (including curl and first-impact marker), five curl settings
  (A/D or buttons), hold-and-release power charge with a "draw
  weight" tick, and hold-to-sweep while the stone slides. Keyboard
  equivalents for everything (arrows, Space, Z for zoom).
- **Physics:** constant ice friction (roughly halved while sweeping);
  curl as a lateral acceleration that strengthens as the stone slows,
  mimicking how a real stone bends late; equal-mass elastic
  collisions with restitution 0.93 and spin transfer. The same
  `stepPhysics`/`simulate` code drives the live game, the aim
  preview, and the AI, so what you preview is what you get.
- **AI opponent:** for each shot it simulates several hundred
  candidate deliveries (angle × power × curl, plus takeout lines at
  the player's best stone), scores each resulting position
  (points differential, proximity shaping, guard bonus, hog-line and
  out-of-play penalties), plays the best, and adds small Gaussian
  execution error to stay beatable.
- **Presentation:** pebbled-ice texture generated on an offscreen
  canvas, mowing stripes, painted house rings, granite stones with
  per-stone speckle, coloured handles that rotate with spin, soft
  shadows, motion trails, ice spray and screen shake on hard hits,
  sweeping brooms, scoreboard with hammer indicator, stones-remaining
  pips, start/help/end banners, and synthesised slide/click/chime
  sounds.

## Implementation notes

The file was written in four passes: page shell + CSS + state,
physics/scoring/AI/flow, audio + rendering, then input + main loop +
a small `window.__curling` test-hook API (start match, throw, place
stones, force scoring) used by the automated tests. The AI search and
the preview share the simulator, which kept behaviour consistent and
the code shorter.

Two layout bugs were caught by looking at the actual screenshots:
the footer control bar overflowed a 720p viewport (message text
wrapped and buttons were cropped), fixed by making the message its
own centred row and sizing the canvas from the remaining viewport
height; and the end-of-end banner overlay was too dark to see the
house behind it, lightened.

## Testing (actually run)

Screenshots and tests were produced with a real headless Chrome
(chrome-headless-shell) driving the page over the DevTools protocol —
real mouse events, not mocked rendering:

- Page loads from `file://`, start overlay shows, no console errors
  or exceptions at any point.
- Player aim state renders with trajectory preview; screenshot
  `01-aiming.png`.
- A real mouse hold-and-release throw delivers the stone; holding
  again engages sweeping; the stone collides with a placed opponent
  stone (spray + separation captured in `02-collision.png`); after
  settling, the turn advances to the AI.
- House close-up zoom with five stones in play:
  `03-house-closeup.png`.
- Forced end scoring: red correctly scores 2, banner shows, hammer
  passes to blue, scoreboard updates (`04-end-score.png`); clicking
  through starts end 2.
- The AI completes a full turn unaided (plans, aims, delivers,
  settles, hands back to the player).
- A soak test played a complete final end (6 scripted player throws
  vs the AI) through to the match-over banner — AI won that end 4–0,
  final scores recorded correctly, still zero console errors.
- Raw PNG captures were ~390–530 KB, over the 256 KiB budget, so they
  were palette-quantised to 256 colours (176–229 KB) and visually
  re-checked — no visible degradation at screenshot scale.
- `node main.ts` (Node 24 locally; uses only type-stripping-compatible
  syntax for 22.18+) validates the package and writes
  `out/result.json`.

## Known limitations / possible next iterations

- No free-guard-zone rule and no measurement animation for close
  stones; scoring is computed exactly but presented as a banner.
- The AI is strong (its search rarely wastes a stone); difficulty
  levels would help casual players.
- Touch input works basically (tap-hold-release) but the layout is
  desktop-first, per the brief.
