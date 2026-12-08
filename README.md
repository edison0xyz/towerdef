# Castle Rush — Medieval Tower Defense

A streamlined, immediately playable 2D browser tower defense game built with **TypeScript**, **Vite**, and **Phaser 4**, featuring hand-painted transparent fantasy sprites, HiDPI Retina rendering, synthesized Web Audio API sound effects, and local high-score persistence via `localStorage`.

## Features

- **5 Hand-Crafted Campaign Maps with Stage-Specific Waves & Biome Bosses**:
  - **Stage 1 — Emerald Highlands** (8 Waves): Lush meadow valley with sweeping S-curves, blue brooks, and the **Forest Troll** boss.
  - **Stage 2 — Frostpeak Pass** (8 Waves): Snow-dusted alpine pass with aerial assaults and the **Frost Yeti** boss (78% slow resistance).
  - **Stage 3 — Ashen Caldera** (8 Waves): Volcanic basalt gauntlet with **2 converging Goblin Cave entrances**, flying **Crimson Dragons** on Waves 7–8, and the **Magma Golem** boss (56% physical armor).
  - **Stage 4 — Shadowmire Crypt** (10 Hard Waves): Longer, braided dual-loop haunted swamp labyrinth with 11 tower plots, high-HP waves, and the flying **Crimson Elder Dragon** boss.
  - **Stage 5 — Obsidian Citadel** (10 Brutal Waves): Complex **3-cave converging abyssal labyrinth** with 12 tower plots, tanky multi-lane sieges, and the flying **Abyssal Void Dragon** apex boss.
- **3 Difficulty Modes & Steep Late-Wave Scaling**: **Standard** (20 lives), **Intermediate** (15 lives, +16% HP, +5% speed, 1.35× score), and **Hell** (10 lives, +28% HP, +9% speed, 1.8× score), with gentler Waves 1–2 and steeply scaling hardy late-game waves (`0.84× → 4.20×` HP across 10 waves).
- **17 Monster Archetypes & Persistent Battlefield Carnage**: Goblin, **Venom Spider** (fast + 20% magic resist), Orc Warrior, **Orc Berserker** (enrages below 50% HP), Goblin Bat Rider, **Dread Gargoyle** (45% magic-resistant flyer), Orc Shaman, **Shadow Necromancer** (40% magic resist + potent AoE dark heal), Armored Knight, **Minotaur Warlord** (armored bruiser that enrages below 50% HP), **Death Knight** (72% armor + 25% magic resist), **Crimson Dragon** (regenerating flying wyrm introduced on Stage 3 Waves 7–8), plus **Forest Troll**, **Frost Yeti**, **Magma Golem**, **Crimson Elder Dragon**, and **Abyssal Void Dragon** biome bosses. Slain enemies leave lingering blood splatters, bones, and fallen corpses on the road.
- **6 Tower Archetypes with Upgrades (+ Confirmation-Protected 70% Sell Refund)**:
  - **Archer Tower (70g)**: Fast physical arrows (ground & flying). Branches at **Lv.4** into **Volley Marksman** (3-target multishot) or **Repeater Bastion** (blistering rapid fire).
  - **Barracks (70g)**: Kingdom Rush–style garrison that deploys melee infantry to block and stall ground enemies (`Lv.1`: 1 infantry → `Lv.5 Royal Citadel`: 5 armored infantry). Infantry grow tougher & stronger each level, respawn automatically when slain, can be repositioned via the **Rally Flag**, and cannot attack air units (while Dragons breathe fire and flying/caster mobs attack them!).
  - **Ice Tower (70g)**: **Frost Nova Blast** (5s cooldown: freezes enemies solid on the spot for 1.5s, then slows them down). Higher levels (Lv.2–4) fire both the **Frost Nova** and **Frost Bolts** (Twin Bolts at **Lv.4 Glacial Sovereign**).
  - **Mage Tower (100g)**: Armor-ignoring **Chain Lightning** with a **10% Stun chance**, jumping across enemies (`1 → 2 → 3` hops at Lv.1–3, and **5 enemies** with sky thunderbolt strike & thunderclap at **Lv.4 Storm Archmage**).
  - **Artillery (120g)**: Parabolic explosive shells with AoE splash damage. Upgrades at **Lv.4** to the **Siege Cannon** firing fast heavy cannonballs with anti-air targeting, colossal splash, and scorching magma craters.
  - **Hydra Tower (110g)**: Fire Tower spitting blazing fireballs at ground & flying enemies. Branches at **Lv.4** into **Inferno Fireblast** (massive AoE fireblast + lava burn zone) or **Tri-Head Hydra** (3 independent fire-spitting turrets attacking enemies separately).
- **10% Critical Hit System**: Every attack has a 10% chance to land a **2× Critical Hit** with MapleStory-style chunky gradient numbers (crimson-pink starburst for crits, bold orange-yellow for normal hits).
- **Per-Tower Targeting & Max-Level Auras**: Toggle `First` / `Strongest` / `Closest` on every tower; Lv.4 max towers radiate rotating ground rune auras with golden level-up upgrade animations.
- **Controllable Paladin Hero — Sir Gerald (`H`)**: Click Sir Gerald or press `H` to command him anywhere on the battlefield. Continues leveling up indefinitely in combat with increasing HP and damage each level, inspires nearby allied soldiers with his golden **Valor Aura (+20% damage)**, unleashes **Radiant Cleave** AoE, hurls anti-air **Holy Javelins** at flying foes, and at **Lv.3** chooses between **Dual Swords** (rapid 5-hit **Savage Blow** flurry with stacked damage) or **Polearm Halberd** (sweeps up to 3 enemies including flyers).
- **Global Player Spells**:
  - **Reinforcements (`1`, 15s CD)**: Drops 2 temporary spear-throwing soldiers for 12s anywhere on the road (can throw spears at flying enemies when unengaged).
  - **Meteor Strike (`2`, 40s CD)**: Calls down a fiery AoE blast anywhere on the road.
- **Early Wave Calls & Pooled VFX**: Click the red skull at the cave entrance (or press `Space`) to call the next wave early for bonus gold and spell cooldown reduction. Pooled floating text & crit popups keep heavy late-game waves smooth.

## Development

```bash
npm install
npm run dev      # Start local dev server
npm test         # Run pure simulation unit tests
npm run benchmark # Run the seeded campaign balance matrix and regression gate
npm run build    # Type-check and build for production (dist/)
```

The balance benchmark runs five fixed seeds per map, difficulty, and player profile.
The full regression gate uses ten seeds for the Sunscorch mono-archer check.
It reports wins, flawless clears, remaining lives (including losses), per-wave leaks,
and tower damage/usage. For targeted tuning, set `BENCH_MAP` (e.g. `stormspire`),
`BENCH_DIFFICULTY` (`normal`, `veteran`, or `heroic`), or `BENCH_SEEDS` (1–10).
Only the full matrix with at least five seeds runs the regression gate.
See the [campaign balance report](docs/balance-tuning.md) for before/after results.

## Controls

- **Left-click** stone plots to open the radial build ring; hover to preview tower range.
- **Left-click** built towers to Upgrade (up to Lv.4), cycle Targeting (`First` / `Strong` / `Close`), or Sell (70% refund).
- **Click the red Skull** at the Goblin Cave (or press `Space`) to call the next wave early.
- `1` — Reinforcements · `2` — Meteor Strike · `H` / `3` — Select Hero (Sir Gerald) · `F` — 1x / 2x Speed · `P` — Pause · `M` — Mute · `ESC` / Right-click — Cancel.

## Deployment (Vercel)

Configured via `vercel.json` (`npm run build` → `dist/`). Import the repository directly into Vercel with no extra environment variables required.
