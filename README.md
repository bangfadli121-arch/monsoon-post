# MONSOON POST

![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261219-1200/bangfadli121-arch/monsoon-post/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261219-1200/bangfadli121-arch/monsoon-post/reward.svg)

**8 sorties · 24 stages · 12 refits · 18 feats.** Fly the last mail seaplane
through the karst islands before the monsoon wall closes the strait.

Each sortie is three stages: thread three glowing rings inside a target speed
band, drop cargo on a lantern-lit jetty (or swoop low to pick up survivors),
then land a lit water lane in a crosswind, graded S/A/B/C. Fuel burns with
throttle, gusts shove you off the line, the storm timer is always running, and
damage forces a choice — press on hurt, or divert and lose time. Between
sorties you pick one of three refits from a pool of twelve. Score, medals,
feats and a persistent best score carry through the campaign; win by
delivering the last mail on sortie eight, lose to a crash, dry tanks, or the
wall itself.

## Controls

- **W/S or ↑/↓** pitch · **A/D or ←/→** bank & turn · **R/F** throttle
- **Space** drop cargo · **C** cockpit/chase · **P** pause · **M** mute
- **1/2/3** decisions & refits · **Enter** start · mouse hold steers

Real-time 3D strait (vendored Three.js r128, MIT): procedural seaplane with
true bank/pitch/yaw, karst towers, lantern villages, torus rings, jetty and
lit landing lane in one dusk world, chase camera, micro-readout HUD over it;
all sound is synthesised in WebAudio. No network, works offline.

## Run

Serve the `game/` folder with any static server and open `index.html`, e.g.
`python3 -m http.server -d game 8080`. Screenshot states are deterministic:
`?shot=cover|title|win|loss|decision`.

Entry program: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
(Node 22+, standard library only) writes `game/`, `screenshots/` and
`dossier.json` to the output directory.
