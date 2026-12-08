# Campaign balance tuning

## Five-seed before/after results

Each cell is wins out of five (before → after). Both sides use the same benchmark
profiles, seeds, Sir Gerald weapon choices, and game-time cap. The seeds
(133742, 740521, 930167, 243823, 612713) vary combat/loot RNG and plot preference.
Counts reflect scripted strategies, not measured human win rates.

| Map | Difficulty | Casual | Balanced | Skilled |
| --- | --- | ---: | ---: | ---: |
| Emerald Highlands | Standard | 5/5 → 5/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Emerald Highlands | Intermediate | 5/5 → 3/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Emerald Highlands | Hell | 4/5 → 0/5 | 5/5 → 1/5 | 5/5 → 3/5 |
| Frostpeak Pass | Standard | 5/5 → 5/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Frostpeak Pass | Intermediate | 4/5 → 3/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Frostpeak Pass | Hell | 0/5 → 1/5 | 2/5 → 1/5 | 1/5 → 2/5 |
| Ashen Caldera | Standard | 5/5 → 5/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Ashen Caldera | Intermediate | 5/5 → 0/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Ashen Caldera | Hell | 0/5 → 0/5 | 1/5 → 1/5 | 2/5 → 2/5 |
| Shadowmire Crypt | Standard | 5/5 → 4/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Shadowmire Crypt | Intermediate | 0/5 → 0/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Shadowmire Crypt | Hell | 0/5 → 0/5 | 0/5 → 1/5 | 0/5 → 3/5 |
| Obsidian Citadel | Standard | 5/5 → 4/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Obsidian Citadel | Intermediate | 0/5 → 2/5 | 1/5 → 5/5 | 3/5 → 5/5 |
| Obsidian Citadel | Hell | 0/5 → 0/5 | 0/5 → 0/5 | 0/5 → 2/5 |
| Sunscorch Labyrinth | Standard | 5/5 → 2/5 | 5/5 → 5/5 | 5/5 → 5/5 |
| Sunscorch Labyrinth | Intermediate | 0/5 → 0/5 | 4/5 → 5/5 | 5/5 → 5/5 |
| Sunscorch Labyrinth | Hell | 0/5 → 0/5 | 0/5 → 1/5 | 0/5 → 2/5 |
| Stormspire Sanctum | Standard | 5/5 → 4/5 | 5/5 → 4/5 | 5/5 → 5/5 |
| Stormspire Sanctum | Intermediate | 0/5 → 1/5 | 1/5 → 4/5 | 1/5 → 5/5 |
| Stormspire Sanctum | Hell | 0/5 → 0/5 | 0/5 → 2/5 | 0/5 → 3/5 |

- **Standard:** casual won 29/35 runs and a majority on six of seven maps. Eight
  casual runs leaked, but only two of the 29 wins leaked; the winning casual
  builds are still usually flawless. Mixed profiles won 69/70 with six leaky
  victories (versus zero before), concentrated in Citadel and Stormspire. No
  profile lost half its starting lives in Waves 1–3.
- **Intermediate:** balanced won 34/35 and skilled won 35/35; casual missed
  26/35 clears, including a Sunscorch run that timed out at the game-time cap.
  Stormspire balanced/skilled Wave 3 leaks fell from 67/54 to 8/13 total lives
  respectively, with no Wave 3 defeat after tuning. Sunscorch balanced won
  5/5 (up from 4/5); skilled still won 5/5 and ended with 14.0/15 mean lives
  (up from 11.2/15).
- **Hell:** skilled won 2/5 or 3/5 on every map (17/35 overall); balanced won
  7/35. Stormspire is still sharper at Wave 3 on Hell than on Intermediate.

## Strategy checks and remaining gaps

- On the five benchmark seeds, level 1–2 spam won 0/15 Standard runs across
  Citadel, Sunscorch, and Stormspire. The three mono-tower profiles won 0/30
  across Sunscorch and Stormspire. On five additional Sunscorch seeds, mono
  archer won once and skilled Hell won all five. The headline rates and cheese
  checks are therefore not guarantees for other seeds.
- All six tower types contributed damage in the mixed-profile matrix: archer
  6.3%, barracks 4.2%, ice 6.6%, mage 5.9%, artillery 22.8%, and hydra 11.2%.
  Sir Gerald accounted for 41.4% and spells for 1.6%. Artillery led the towers;
  damage share alone does not measure slowing, blocking, or other utility.
- All six specializations were built. The bot assigns them by tower ID rather
  than preference, and the simulator reports damage by base tower type, so
  these runs do not establish specialization parity.
- All three heroes won 5/5 skilled Standard runs on each of the final two maps.
  Only Sir Gerald ran the full difficulty matrix. The late-map Standard results
  establish viability there, not hero parity on Intermediate or Hell.

## Stat changes

The table lists **base HP × / speed ×**. Before tuning, every map used
**1.00 / 1.00** (Standard), **1.56 / 1.10** (Intermediate), and **2.35 / 1.18**
(Hell). These new values multiply existing map health and wave health; the
difficulty order remains strictly increasing for every map, wave, and boss.

| Map | Standard | Intermediate | Hell | Rationale |
| --- | ---: | ---: | ---: | --- |
| Emerald Highlands | 1.72 / 1.035 | 2.35 / 1.10 | 3.80 / 1.18 | Tighten the higher modes on the single-lane opener. |
| Frostpeak Pass | 1.67 / 1.025 | 1.85 / 1.10 | 2.29 / 1.15 | Add room between Standard and Intermediate without making Hell a mid-wave wall. |
| Ashen Caldera | 1.30 / 1.00 | 1.94 / 1.10 | 2.30 / 1.18 | Make the two lanes matter on Intermediate while preserving skilled Hell clears. |
| Shadowmire Crypt | 1.38 / 1.00 | 1.56 / 1.10 | 2.05 / 1.15 | Put pressure on casual Standard builds while making Hell attainable. |
| Obsidian Citadel | 1.19 / 1.025 | 1.23 / 1.08 | 1.48 / 1.13 | Make 3-lane coverage sustainable past the early waves. |
| Sunscorch Labyrinth | 1.36 / 1.04 | 1.42 / 1.08 | 1.64 / 1.13 | Move pressure from Waves 7–8 toward the finale and punish low-upgrade spam. |
| Stormspire Sanctum | 1.21 / 1.035 | 1.24 / 1.09 | 1.48 / 1.13 | Reduce the Wave 3 check on Intermediate while making the finale a build check. |

- **Late-wave HP:** additional non-boss HP ramps in from Wave 6 to Wave 10.
  Final multipliers are 1.33× Highlands Standard, 1.10× Frostpeak Standard,
  1.05× Shadowmire Standard, 1.25×/1.22×/1.12× Sunscorch, and
  1.20×/1.19×/1.08× Stormspire (Standard/Intermediate/Hell).
- **Boss HP:** separate factors are 1.10× Frostpeak Standard, 1.35×/1.33×/1.20×
  Sunscorch, and 1.06×/1.04×/1.02× Stormspire. Each factor is applied to
  the corresponding base HP above, so a higher difficulty still has more HP.
- **Stormspire W3:** base counts for bats/gargoyles/cinder drakes fell from
  9/6/5 to 8/4/4; their spacing went from 0.72/0.92/0.96s to
  0.90/1.25/1.35s. The knight count stays at six; transitions between
  groups are 1.0s instead of 0.6s.
- **Sunscorch W7–8:** W7 lost one cinder drake and one necromancer; their
  spacing increased from 0.78s/1.05s to 1.15s/1.35s. W8 lost one gargoyle
  and one necromancer; dragon, gargoyle, and necromancer spacing rose
  from 2.15s/0.72s/1.0s to 2.65s/1.05s/1.35s.
- Tower, hero, economy and base enemy definitions were not retuned. Campaign
  healing uses the new base HP multiplier; Rampage keeps its original enemy
  factors and the life and score rules are unchanged.
