# Campaign balance tuning

## Five-seed before/after results

Each cell is wins out of five (original balance → pre-merge tuning →
post-merge tuning). The v3.1 benchmark lets the balanced and skilled profiles
use Overcharge on late waves. The seeds
(133742, 740521, 930167, 243823, 612713) vary combat/loot RNG and plot preference.
Counts reflect scripted strategies, not measured human win rates.

| Map | Difficulty | Casual | Balanced | Skilled |
| --- | --- | ---: | ---: | ---: |
| Emerald Highlands | Standard | 5/5 → 5/5 → 5/5 | 5/5 → 5/5 → 5/5 | 5/5 → 5/5 → 5/5 |
| Emerald Highlands | Intermediate | 5/5 → 3/5 → 4/5 | 5/5 → 5/5 → 5/5 | 5/5 → 5/5 → 5/5 |
| Emerald Highlands | Hell | 4/5 → 0/5 → 0/5 | 5/5 → 1/5 → 0/5 | 5/5 → 3/5 → 3/5 |
| Frostpeak Pass | Standard | 5/5 → 5/5 → 4/5 | 5/5 → 5/5 → 5/5 | 5/5 → 5/5 → 5/5 |
| Frostpeak Pass | Intermediate | 4/5 → 3/5 → 3/5 | 5/5 → 5/5 → 5/5 | 5/5 → 5/5 → 5/5 |
| Frostpeak Pass | Hell | 0/5 → 1/5 → 1/5 | 2/5 → 1/5 → 2/5 | 1/5 → 2/5 → 2/5 |
| Ashen Caldera | Standard | 5/5 → 5/5 → 5/5 | 5/5 → 5/5 → 5/5 | 5/5 → 5/5 → 5/5 |
| Ashen Caldera | Intermediate | 5/5 → 0/5 → 1/5 | 5/5 → 5/5 → 5/5 | 5/5 → 5/5 → 5/5 |
| Ashen Caldera | Hell | 0/5 → 0/5 → 0/5 | 1/5 → 1/5 → 2/5 | 2/5 → 2/5 → 3/5 |
| Shadowmire Crypt | Standard | 5/5 → 3/5 → 3/5 | 5/5 → 5/5 → 5/5 | 5/5 → 5/5 → 5/5 |
| Shadowmire Crypt | Intermediate | 0/5 → 0/5 → 1/5 | 5/5 → 5/5 → 5/5 | 5/5 → 5/5 → 5/5 |
| Shadowmire Crypt | Hell | 0/5 → 0/5 → 0/5 | 0/5 → 1/5 → 0/5 | 0/5 → 3/5 → 3/5 |
| Obsidian Citadel | Standard | 5/5 → 4/5 → 3/5 | 5/5 → 5/5 → 5/5 | 5/5 → 5/5 → 5/5 |
| Obsidian Citadel | Intermediate | 0/5 → 2/5 → 2/5 | 1/5 → 5/5 → 5/5 | 3/5 → 5/5 → 5/5 |
| Obsidian Citadel | Hell | 0/5 → 0/5 → 0/5 | 0/5 → 0/5 → 1/5 | 0/5 → 2/5 → 3/5 |
| Sunscorch Labyrinth | Standard | 5/5 → 2/5 → 2/5 | 5/5 → 5/5 → 4/5 | 5/5 → 5/5 → 5/5 |
| Sunscorch Labyrinth | Intermediate | 0/5 → 0/5 → 1/5 | 4/5 → 5/5 → 5/5 | 5/5 → 5/5 → 5/5 |
| Sunscorch Labyrinth | Hell | 0/5 → 0/5 → 0/5 | 0/5 → 1/5 → 0/5 | 0/5 → 2/5 → 2/5 |
| Stormspire Sanctum | Standard | 5/5 → 5/5 → 4/5 | 5/5 → 4/5 → 5/5 | 5/5 → 5/5 → 5/5 |
| Stormspire Sanctum | Intermediate | 0/5 → 1/5 → 1/5 | 1/5 → 4/5 → 4/5 | 1/5 → 5/5 → 5/5 |
| Stormspire Sanctum | Hell | 0/5 → 0/5 → 0/5 | 0/5 → 2/5 → 2/5 | 0/5 → 3/5 → 3/5 |

- **Standard:** casual won 26/35 runs (74%) and a majority on six of seven
  maps. Across the five mid/late maps (Ashen Caldera through Stormspire
  Sanctum), 11/17 casual wins, 14/24 balanced wins, and 14/25 skilled wins
  had leaks. No profile lost half its starting lives in Waves 1–3.
  Sunscorch remains the one map where casual lost a majority of seeds.
- **Intermediate:** balanced won 34/35 and skilled won 35/35; casual won
  13/35. Stormspire had no Wave 3 defeat on either mixed profile; Sunscorch
  was 5/5 for both mixed profiles.
- **Hell:** skilled won 2/5 or 3/5 on every map (19/35 overall); balanced won
  7/35. Stormspire still has a sharper Wave 3 on Hell than on Intermediate.

### Standard: wins with leaks

Each cell is **leaky wins / total wins**, from the pre-merge tuning to the
post-merge tuning on the same five seeds.

| Map | Casual | Balanced | Skilled |
| --- | ---: | ---: | ---: |
| Emerald Highlands | 0/5 → 1/5 | 0/5 → 0/5 | 0/5 → 0/5 |
| Frostpeak Pass | 1/5 → 0/4 | 0/5 → 0/5 | 0/5 → 0/5 |
| Ashen Caldera | 1/5 → 1/5 | 0/5 → 0/5 | 0/5 → 1/5 |
| Shadowmire Crypt | 3/3 → 3/3 | 5/5 → 5/5 | 5/5 → 5/5 |
| Obsidian Citadel | 3/4 → 2/3 | 4/5 → 2/5 | 1/5 → 2/5 |
| Sunscorch Labyrinth | 2/2 → 2/2 | 5/5 → 4/4 | 5/5 → 4/5 |
| Stormspire Sanctum | 5/5 → 3/4 | 3/4 → 3/5 | 4/5 → 2/5 |

## Strategy checks and remaining gaps

- On the five benchmark seeds, level 1–2 spam won 0/15 Standard runs across
  Citadel, Sunscorch, and Stormspire. The three mono-tower profiles won 0/35
  across Sunscorch and Stormspire, including 0/10 for Sunscorch mono-archer
  (down from 1/10 before the follow-up). The full gate now always includes
  all ten Sunscorch mono-archer runs.
- All six tower types contributed damage in the mixed-profile matrix: archer
  5.3%, barracks 3.9%, ice 6.1%, mage 5.2%, artillery 28.8%, and hydra 12.1%.
  Sir Gerald accounted for 37.4% and spells for 1.2%. Artillery led the towers;
  damage share alone does not measure slowing, blocking, or other utility.
- All six specializations were built. The bot assigns them by tower ID rather
  than preference, and the simulator reports damage by base tower type, so
  these runs do not establish specialization parity.
- All three heroes won 5/5 skilled Standard runs on each of the final two maps.
  Only Sir Gerald ran the full difficulty matrix. The late-map Standard results
  establish viability there, not hero parity on Intermediate or Hell.

## Stat changes

The v3.1 merge softened only Waves 4–8 in main's shared non-boss HP
curve, so builds have more time to reach the late siege:

| Wave | Main v3.1 | Retuned |
| --- | ---: | ---: |
| 4 | 1.48× | 1.408× |
| 5 | 1.85× | 1.697× |
| 6 | 2.45× | 2.063× |
| 7 | 3.35× | 2.549× |
| 8 | 4.65× | 3.165× |

Waves 1–3 and the 6.4×/8.6× multipliers for Waves 9–10 are unchanged.
Main's 1.45× boss HP multiplier from Wave 8, late-wave and Rampage bounties,
Rampage HP scaling, and level 6+ Overcharge are also unchanged.

The table lists **base HP × / speed ×** before enemy- or wave-specific modifiers.
Before tuning, every map used
**1.00 / 1.00** (Standard), **1.56 / 1.10** (Intermediate), and **2.35 / 1.18**
(Hell). These values combine with existing map health and wave health.

| Map | Standard | Intermediate | Hell | Rationale |
| --- | ---: | ---: | ---: | --- |
| Emerald Highlands | 1.72 / 1.035 | 2.35 / 1.10 | 3.724 / 1.18 | Preserve skilled Hell clears on the single-lane opener. |
| Frostpeak Pass | 1.67 / 1.025 | 1.85 / 1.10 | 2.20985 / 1.14425 | Soften the Hell midgame wall. |
| Ashen Caldera | 1.6758 / 1.06746075 | 1.94 / 1.10 | 2.277 / 1.18 | Ease the two-lane pressure on Standard and keep Hell clears competitive. |
| Shadowmire Crypt | 1.38 / 1.00 | 1.56 / 1.10 | 2.0705 / 1.15 | Move Standard pressure to the finale and keep Hell from becoming a routine clear. |
| Obsidian Citadel | 1.20681 / 1.05039 | 1.2177 / 1.08 | 1.48 / 1.13 | Ease the midgame on Standard and Intermediate without removing the finale threat. |
| Sunscorch Labyrinth | 1.30 / 1.035 | 1.42 / 1.0638 | 1.64 / 1.13565 | Ease Intermediate lane pressure and preserve a gap between balanced and skilled on Hell. |
| Stormspire Sanctum | 1.1809 / 1.035 | 1.24 / 1.09 | 1.48 / 1.13 | Recover Standard casual clears while keeping the established Intermediate wave composition. |

- **Late-wave HP:** additional non-boss HP ramps in from Wave 6 to Wave 10.
  Final Standard factors by map order are 1.33×, 1.10×, 1.11×, 1.05×,
  1.006×, 1.30×, and 1.205×. Intermediate/Hell factors remain 1.22×/1.12×
  in Sunscorch and 1.19×/1.08× in Stormspire.
- **Boss HP:** Standard factors in map order are 1×, 1.10×, 1.10×, 1.10×,
  1.006×, 1.38×, and 1.065×. Intermediate/Hell factors remain 1.33×/1.20×
  in Sunscorch and 1.04×/1.02× in Stormspire.
- **Standard finale:** Wave 10 bosses move faster in Shadowmire (2.3575×),
  Citadel (2.052×), Sunscorch (2.128×), and Stormspire (1.4×), and resist
  more damage on those maps. A boss that gets through can
  still take all 20 lives at full health, but wounding it reduces the cost.
  Crucially, the rule doesn't make a nearly untouched boss safe to let through.
- **Standard Sunscorch armor:** Bone Juggernaut base HP rises from 88,000 to
  106,480 and armor from 62% to 79%. Death Knight armor falls from 72% to
  60%, so the Juggernaut carries more of the physical-damage check without
  making every armored enemy tougher.
- **Stormspire W3:** base counts for bats/gargoyles/cinder drakes fell from
  9/6/5 to 8/4/4; their spacing went from 0.72/0.92/0.96s to
  0.90/1.25/1.35s. The knight count stays at six; transitions between
  groups are 1.0s instead of 0.6s.
- **Sunscorch W7–8:** W7 lost one cinder drake and one necromancer; their
  spacing increased from 0.78s/1.05s to 1.15s/1.35s. W8 lost one gargoyle
  and one necromancer; dragon, gargoyle, and necromancer spacing rose
  from 2.15s/0.72s/1.0s to 2.65s/1.05s/1.35s.
- The retune doesn't change enemy base definitions, tower and hero stats, or
  the economy. Campaign healing uses the per-map base HP multiplier; Rampage
  keeps the v3.1 scaling and full leak costs.
