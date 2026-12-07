# Bastion Rush — Kingdom Rush–Inspired Tower Defense

A streamlined, immediately playable 2D browser tower defense game built with **TypeScript**, **Vite**, and **Phaser 4**, featuring 100% procedural vector/canvas graphics, synthesized Web Audio API sound effects, and local high-score persistence via `localStorage`.

## Features

- **Hand-Crafted Winding Battlefield**: Long 2,565 px serpentine road from Goblin Cave entrance → Castle Gate (20 lives) with 10 fixed circular stone build plots at curves and choke points, animated streams, and Castle Gate damage effects.
- **Controllable Paladin Hero — Sir Gerald (`H`)**: Click Sir Gerald or press `H` to command him anywhere on the battlefield. Levels up (`Lv 1 → Lv 5`) in combat, inspires nearby allied soldiers with his golden **Valor Aura (+20% damage)**, automatically unleashes armor-ignoring **Radiant Cleave** AoE, and respawns after 14s if defeated.
- **4 Classic Tower Archetypes (Levels 1 → 2 → 3 + 70% Sell Refund)**:
  - **Archer Tower (70g)**: Fast physical arrows, high single-target DPS.
  - **Barracks (70g)**: Spawns 2–3 melee militia soldiers onto the road who physically engage and stall approaching enemies; supports custom Rally Points within radius.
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
