# Campaign Balance Tuning (v3.1.0 + Seeded Multi-Run Matrix)

Evaluated with `npm run benchmark` across 5 fixed seeds (`133742, 740521, 930167, 243823, 612713`), all 7 campaign maps, all 3 difficulties, all 3 Heroes, Lv.6+ Overcharge upgrades, and cheese checks (including 10 seeds for Sunscorch mono-archer).

## Five-Seed Before → After Results (v3.1.0 Baseline → Tuned)

Each cell is wins out of 5 seeds (`baseline → tuned`) with Sir Gerald. Counts reflect scripted strategies, not measured human win rates.

| Map | Difficulty | Casual | Balanced | Skilled (Lv.6+ OC) |
| --- | --- | ---: | ---: | ---: |
| Emerald Highlands | Standard | 5/5 → 5/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Emerald Highlands | Intermediate | 5/5 → 3/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Emerald Highlands | Hell | 2/5 → 1/5 | 4/5 → 1/5 | 5/5 → 3/5 |
| Frostpeak Pass | Standard | 5/5 → 4/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Frostpeak Pass | Intermediate | 3/5 → 3/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Frostpeak Pass | Hell | 0/5 → 1/5 | 0/5 → 2/5 | 0/5 → 3/5 |
| Ashen Caldera | Standard | 5/5 → 5/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Ashen Caldera | Intermediate | 3/5 → 3/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Ashen Caldera | Hell | 0/5 → 0/5 | 0/5 → 0/5 | 2/5 → 2/5 |
| Shadowmire Crypt | Standard | 5/5 → 3/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Shadowmire Crypt | Intermediate | 0/5 → 0/5 | 4/5 → 5/5 | 4/5 → 5/5 |
| Shadowmire Crypt | Hell | 0/5 → 0/5 | 0/5 → 1/5 | 0/5 → 3/5 |
| Obsidian Citadel | Standard | 5/5 → 3/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Obsidian Citadel | Intermediate | 0/5 → 3/5 | 0/5 → 5/5 | 2/5 → 5/5 |
| Obsidian Citadel | Hell | 0/5 → 0/5 | 0/5 → 1/5 | 0/5 → 2/5 |
| Sunscorch Labyrinth | Standard | 3/5 → 3/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Sunscorch Labyrinth | Intermediate | 0/5 → 0/5 | 1/5 → 5/5 | 3/5 → 5/5 |
| Sunscorch Labyrinth | Hell | 0/5 → 0/5 | 0/5 → 0/5 | 0/5 → 2/5 |
| Stormspire Sanctum | Standard | 5/5 → 3/5 | 4/5 → 4/5 | 5/5 → 5/5 |
| Stormspire Sanctum | Intermediate | 0/5 → 0/5 | 1/5 → 4/5 | 2/5 → 5/5 |
| Stormspire Sanctum | Hell | 0/5 → 0/5 | 0/5 → 2/5 | 0/5 → 3/5 |

### Summary Across All 35 Runs per Difficulty
- **Standard:** Casual **26/35** (74.3%, 3–5/5 on every map), Balanced **34/35** (97.1%), Skilled **35/35** (100%), zero early W1–W3 cliffs.
- **Intermediate:** Casual **12/35** (65.7% losses — real challenge), Balanced **34/35** (4–5/5 on every map), Skilled **35/35** (5/5 on every map), zero early W1–W3 cliffs.
- **Hell:** Balanced **7/35** (20.0%), Skilled **18/35** (**2–3/5 on every single map** — brutal yet winnable).
- **Cheese Checks:** Level 1–2 spam **0/15** across Citadel/Sunscorch/Stormspire; mono-tower **0/35** across Sunscorch/Stormspire (including **0/10** on Sunscorch mono-archer).
- **All 3 Heroes (Sunscorch + Stormspire, Standard Skilled):** Sir Gerald **5/5 + 5/5**, Lyra **5/5 + 5/5**, Shinobi **5/5 + 5/5**.

## Tower & Hero Damage Parity Changes (v3.1.0)

In the initial 5-seed v3.1.0 baseline, **Hero** dealt `41.6%` and **Artillery** dealt `25.9%` of total mixed-profile damage while **Archer** (`5.1%`) and **Mage** (`5.2%`) lagged significantly despite being built most often.

| Source | Baseline Share | Tuned Share | Change Applied |
| --- | ---: | ---: | --- |
| Hero | 41.6% | 34.5% | Trimmed Hero base/cleave damage by ~12% so heroes remain centerpieces without overshadowing towers. |
| Artillery | 25.9% | 26.4% | Trimmed Lv.3–5 Machine/Tank Cannon damage (~14%), Lv.1 Catapult, and Lv.5 Tank bounce damage (`0.68 → 0.56`). |
| Fire / Hydra | 12.6% | 12.5% | Unchanged (healthy AoE burn carry). |
| Mage | 5.2% | 7.9% | Buffed Lv.1–5 Chain Lightning, Thunder Spear, and Lightning Storm (~+35% total) + slight chain falloff buff. |
| Archer | 5.1% | 7.1% | Buffed Lv.1–5 Arrows, Volley ×5, Rapid Crossbow, Windblast, and Rain of Arrows (~+35% total). |
| Ice | 5.7% | 6.3% | Unchanged (strong freeze/slow CC utility). |
| Barracks | 3.8% | 4.0% | Unchanged (10-troop ground blocking utility). |

## Per-Map Campaign Difficulty & Wave Pacing

Integrated from PR #9's multi-seed methodology, recalibrated for v3.1.0's Lv.5 Ultimates, endless Lv.6+ Overcharge upgrades, and steep Waves 6–10 (`2.45× → 8.6×`) + Rampage (`×1.42/tier`) HP curves:

- **Stormspire W3 & Sunscorch W7–W8:** Smoothed flying/necromancer group counts and spacing to eliminate unfair early/mid-wave spikes on Intermediate & Hell.
- **Wounded Finale Boss Leak Rule (Fixed):** On late Standard maps (`shadowmire`, `citadel`, `sunken_dunes`, `stormspire`), wounding the **Wave 10** finale boss scales down its leak life cost instead of instant-wiping 20 lives. Tracks `enemy.spawnedWave` in `spawnEnemy()` so an earlier Wave 9 boss reaching the castle during Wave 10 still incurs its full 20-life penalty.
- **Standard Sunscorch Armor Check:** Bone Juggernaut (`108,000` HP, `80%` armor) and Death Knight (`60%` armor) prevent physical mono-archer cheese while keeping mixed magic/explosive builds clean.
