# sundara-seven-shores

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/Bangzo1708/sundara-seven-shores/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/Bangzo1708/sundara-seven-shores/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**SUNDARA — Courier of the Seven Shores** is a top-down open-world game about delivering parcels across one walkable continent of seven shores — jungle, desert, frost, volcanic, and coastal lands stitched together by a dashed delivery route. You play a lone courier: pick up a parcel at a named landmark, follow the route marker across the map, ride a wind-cart when the road gets long, and deliver to the next shore before night falls and the lanterns light. The whole world is traversable on foot or by cart, with a full-screen map, quest HUD, day/night cycle, and ambient audio — no dependencies, plain canvas and vanilla JS.

**Features:** one continuous open world with seven distinct biomes and named landmarks; a parcel-delivery quest chain with route markers and a task HUD; walk or ride a wind-cart; full map screen; day/night cycle with lanterns; deterministic seeded world (same seed, same continent); four curated screenshots in `screenshots/`.

**Controls:** WASD / arrow keys to walk · E to mount or dismount the wind-cart · M for the map · Space / Enter to interact and deliver.

## Run it

```sh
# Play in the browser (serves game/ on http://localhost:8080)
node serve.ts

# Or build the entrypoint output (screenshots + game bundle) into a folder
MAKEFUN_OUTPUT_DIR=./out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=dkj7ja9h&utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
