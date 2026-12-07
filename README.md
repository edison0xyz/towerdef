# Bastion Rush — Kingdom Rush–Inspired Tower Defense

A streamlined, immediately playable 2D browser tower defense game built with **TypeScript**, **Vite**, and **Phaser 4**, featuring 100% procedural vector/canvas graphics, synthesized Web Audio API sound effects, and local high-score persistence via `localStorage`.

## Features

- **3 Hand-Crafted Campaign Maps with Organic Spline Roads**:
  - **Stage 1 — Emerald Highlands**: Lush meadow valley with sweeping S-curves and blue brooks.
  - **Stage 2 — Frostpeak Pass**: Tighter snow-dusted alpine pass with frozen rivers and faster pacing.
  - **Stage 3 — Ashen Caldera**: Volcanic basalt gauntlet with glowing lava rivers and **2 converging Goblin Cave entrances**.
- **3 Difficulty Modes**: **Normal** (20 lives), **Veteran** (15 lives, +28% HP, +10% speed, 1.3× score), and **Heroic** (10 lives, +52% HP, +16% speed, 1.7× score), with per-stage stars and best scores saved in `localStorage`.
- **6 Enemy Archetypes + Boss**: Goblin, Orc Warrior, **Orc Shaman** (AoE healer), **Goblin Bat Rider** (flying — ignores ground blockers & Artillery splash), Armored Knight (68% armor, 35% slow resistance), and **Forest Troll Boss** (50% slow resistance, heavy slam).
- **Per-Tower Targeting**: Toggle `First` / `Strongest` / `Closest` on Archer, Mage, and Artillery towers.
- **Controllable Paladin Hero — Sir Gerald (`H`)**: Click Sir Gerald or press `H` to command him anywhere on the battlefield. Levels up (`Lv 1 → Lv 5`) in combat, inspires nearby allied soldiers with his golden **Valor Aura (+20% damage)**, automatically unleashes armor-ignoring **Radiant Cleave** AoE, and respawns after 14s if defeated.
- **4 Classic Tower Archetypes (Levels 1 → 2 → 3 + 70% Sell Refund)**:
  - **Archer Tower (70g)**: Fast physical arrows, high single-target DPS.
  - **Ice Tower (70g)**: Unleashes expanding Frost Nova blasts that chill and slow enemies (40%–56% slow) while dealing frost magic damage.
  - **Mage Tower (100g)**: Slow-firing arcane bolts that ignore enemy armor.
  - **Artillery (120g)**: Parabolic explosive shells with AoE splash damage.
- **Global Player Spells**:
  - **Reinforcements (`1`, 15s CD)**: Drops 2 temporary soldiers for 12s anywhere on the road.
  - **Meteor Strike (`2`, 40s CD)**: Calls down a fiery AoE blast anywhere on the road.
- **8 Balanced Waves + Boss**: Goblin, Orc Warrior, Armored Knight (65% physical armor), and Wave 8 **Forest Troll** boss, with a clickable Next Wave skull at the cave entrance that grants bonus gold and reduces spell cooldowns when called early.
- **Zero External Assets & Zero Backend**: Instant browser play with localStorage best wave/score tracking and Web Audio synthesized SFX + mute toggle.

## Development

```bash
npm install
npm run dev      # Start local dev server
npm test         # Run pure simulation unit tests
npm run build    # Type-check and build for production (dist/)
```

## Controls

- **Left-click** stone plots to open the radial build ring; hover to preview tower range.
- **Left-click** built towers to Upgrade, Sell (70% refund), or set Barracks Rally Point.
- **Click the red Skull** at the Goblin Cave (or press `Space`) to call the next wave early.
- `1` — Reinforcements · `2` — Meteor Strike · `H` / `3` — Select Hero (Sir Gerald) · `F` — 1x / 2x Speed · `P` — Pause · `M` — Mute · `ESC` / Right-click — Cancel.

## Deployment (Vercel)

Configured via `vercel.json` (`npm run build` → `dist/`). Import the repository directly into Vercel with no extra environment variables required.
