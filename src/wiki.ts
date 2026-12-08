import {
  ARCHER_SPEC_ORDER,
  ARCHER_SPECIALIZATIONS,
  ARTILLERY_SPEC_ORDER,
  ARTILLERY_SPECIALIZATIONS,
  CHANGELOG,
  ENEMY_DEFS,
  GAME_VERSION,
  getShadowPartnerMult,
  getShinobiCritBonus,
  getShinobiSpeedBonus,
  getWarriorRallyBonus,
  HERO_ORDER,
  HERO_ROSTER,
  HERO_WEAPON_DEFS,
  HYDRA_SPEC_ORDER,
  HYDRA_SPECIALIZATIONS,
  TOWER_DEFS,
  TOWER_ORDER,
} from './rules/config.ts';
import { MAP_ORDER, MAPS } from './rules/maps.ts';
import type { DamageType, EnemyType, TowerLevelStats, TowerSpecializationDef, TowerType } from './rules/types.ts';

function dmgBadgeClass(dt: DamageType): string {
  if (dt === 'fire') return 'fire';
  if (dt === 'magic') return 'magic';
  if (dt === 'frost') return 'frost';
  if (dt === 'explosive') return 'exp';
  return 'phys';
}

function towerIcon(type: TowerType): string {
  if (type === 'archer') return 'assets/sprites/tower-archer-4-multishot.png';
  if (type === 'hydra') return 'assets/sprites/tower-hydra-4-fireblast.png';
  if (type === 'barracks') return 'assets/sprites/tower-barracks-5.png';
  return `assets/sprites/tower-${type}-4.png`;
}

function formatDamageCell(type: TowerType, lv: TowerLevelStats): string {
  if (type === 'barracks') return `${lv.soldierCount ?? 2}× ${(lv.soldierDamage ?? 0).toLocaleString()}`;
  if (type === 'archer' && (lv.multiTargetCount ?? 1) > 1) return `${lv.multiTargetCount}× ${lv.damage.toLocaleString()}`;
  if (type === 'artillery' && (lv.burstCount ?? 1) > 1) return `${lv.burstCount}× ${lv.damage.toLocaleString()}`;
  if (type === 'hydra' && (lv.independentHeads ?? 1) > 1) return `${lv.independentHeads}× ${lv.damage.toLocaleString()}`;
  if (type === 'ice' && (lv.icicleDamage ?? 0) > 0) {
    return `${(lv.icicleDamage ?? 0).toLocaleString()} Bolt / ${lv.damage.toLocaleString()} Nova`;
  }
  return lv.damage.toLocaleString();
}

function describeLevelChanges(type: TowerType, levelNum: number, lv: TowerLevelStats, specName?: string): string {
  const parts: string[] = [];

  if (levelNum === 1) {
    if (type === 'artillery') {
      parts.push(`Basic stone throw (${lv.splashRadius ?? 42}px splash) + ${lv.spellName} (${lv.spellCooldown}s CD, ${lv.secondaryRange}px range).`);
    } else if (type === 'mage') {
      parts.push(`Single-target armor-piercing lightning + ${lv.spellName} (${lv.spellCooldown}s CD, ${(lv.spellDamage ?? 0).toLocaleString()} single-target burst).`);
    } else if (type === 'ice') {
      parts.push(`Frost Bolt basic attack + ${lv.spellName} (${lv.spellCooldown}s CD, ${lv.freezeDuration}s freeze, ${Math.round((lv.slowFactor ?? 0) * 100)}% slow).`);
    } else if (type === 'hydra') {
      parts.push(`Fireball + ${lv.burnDps?.toLocaleString()}/s burn for ${lv.burnDuration}s + ${lv.spellName} (${lv.spellCooldown}s CD).`);
    } else if (type === 'barracks') {
      parts.push(`Deploys ${lv.soldierCount} soldiers (${lv.soldierHp?.toLocaleString()} HP) + ${lv.spellName} (${lv.spellCooldown}s CD).`);
    } else {
      parts.push(`Long-range arrows + ${lv.spellName} (${lv.spellCooldown}s CD, knocks back ${lv.knockbackMaxTargets} foes).`);
    }
  } else if (levelNum === 2) {
    parts.push(`Faster basic attacks and stronger ${lv.spellName} (CD reduced to ${lv.spellCooldown}s).`);
    if (type === 'barracks') parts.push(`Squad grows to ${lv.soldierCount} soldiers (${lv.soldierHp?.toLocaleString()} HP).`);
    if (type === 'hydra') parts.push(`Burn rises to ${lv.burnDps?.toLocaleString()}/s (${lv.burnDuration}s).`);
  } else if (levelNum === 3) {
    if (specName) {
      parts.push(`<strong>Unlocked at Level 3 (${specName}):</strong>`);
    }
    if (type === 'archer' && (lv.multiTargetCount ?? 1) > 1) {
      parts.push(`Fans out ${lv.multiTargetCount} arrows per volley; Windblast CD drops to 5s (${lv.knockbackMaxTargets} foes).`);
    } else if (type === 'archer') {
      parts.push(`Rapid crossbow fires ${lv.fireRate.toFixed(2)} bolts/s; Windblast CD drops to 5s.`);
    } else if (type === 'artillery' && (lv.burstCount ?? 1) > 1) {
      parts.push(`Upgrades to 3-shot rapid rotary cannon; Catapult CD 4.5s.`);
    } else if (type === 'artillery') {
      parts.push(`Heavy tank shells with ${lv.splashRadius}px AoE, ${lv.burnDps?.toLocaleString()}/s burn (${lv.burnDuration}s), ${lv.stunDuration}s stun, and 1 road bounce.`);
    } else if (type === 'hydra' && (lv.independentHeads ?? 1) > 1) {
      parts.push(`3 independent hydra heads fire separately; burn extends to ${lv.burnDuration}s; Flame Burst CD drops to 5s.`);
    } else if (type === 'hydra') {
      parts.push(`Large ${lv.splashRadius}px explosive fireballs; burn extends to ${lv.burnDuration}s; Flame Burst CD drops to 5s.`);
    } else if (type === 'mage') {
      parts.push(`Basic lightning upgrades to Chain Lightning jumping across 3 enemies; Thunder Spear CD drops to 5s.`);
    } else if (type === 'ice') {
      parts.push(`Frost Bolt now bounces to up to 3 enemies, slowing each one; Frost Nova CD drops to 5s.`);
    } else if (type === 'barracks') {
      parts.push(`Squad grows to ${lv.soldierCount} Knights (${lv.soldierHp?.toLocaleString()} HP); Warhorn CD drops to 5s.`);
    }
  } else if (levelNum === 4) {
    if (type === 'mage') {
      parts.push(`Chain Lightning jumps +2 more enemies (5 total); stronger damage & 5s Thunder Spear.`);
    } else if (type === 'ice') {
      parts.push(`Frost Bolt jumps +2 more enemies (5 total); stronger freeze (${lv.freezeDuration}s) & slow.`);
    } else if (type === 'artillery' && (lv.bounceCount ?? 0) > 1) {
      parts.push(`Tank shells jump +2 more road bounces (${lv.bounceCount} bounces total), heavier burn (${lv.burnDuration}s) & stun.`);
    } else if (type === 'hydra') {
      parts.push(`Burn duration extends to ${lv.burnDuration}s (${lv.burnDps?.toLocaleString()}/s); faster attacks & wider Flame Burst.`);
    } else if (type === 'barracks') {
      parts.push(`Squad grows to ${lv.soldierCount} Paladins (${lv.soldierHp?.toLocaleString()} HP) with heavier armor & Warhorn.`);
    } else {
      parts.push(`Higher damage, faster attack rate, higher crit (${Math.round((lv.critChance ?? 0) * 100)}%), and stronger ${lv.spellName}.`);
    }
  } else if (levelNum === 5) {
    parts.push(`<strong>Unlocked at Level 5 — ${lv.ultimateName} (${lv.ultimateCooldown ?? 10}s CD):</strong> ${lv.ultimateDescription}`);
  }

  return parts.join(' ');
}

function renderLevelRow(type: TowerType, levelNum: number, label: string, lv: TowerLevelStats, specName?: string): string {
  const dmg = formatDamageCell(type, lv);
  const rate = type === 'barracks' ? `${(lv.soldierAttackRate ?? 1).toFixed(2)}/s` : `${lv.fireRate.toFixed(2)}/s`;
  const rangeStr =
    type === 'artillery' && lv.secondaryRange && lv.secondaryRange > lv.range
      ? `${lv.range} (${lv.secondaryRange} Catapult)`
      : `${lv.range}`;
  const changes = describeLevelChanges(type, levelNum, lv, specName);
  return `<tr>
    <td class="col-tier">${label}</td>
    <td class="col-num">${lv.cost}g</td>
    <td class="col-num">${dmg}</td>
    <td class="col-num">${rate}</td>
    <td class="col-num">${rangeStr}</td>
    <td>${changes}</td>
  </tr>`;
}

function renderSkillsList(type: TowerType): string {
  const def = TOWER_DEFS[type];
  const lv1 = def.levels[0];

  if (type === 'archer') {
    const rapid = ARCHER_SPECIALIZATIONS.rapid;
    const volley = ARCHER_SPECIALIZATIONS.multishot;
    return `
      <div class="skills-list">
        <div class="skill-card">
          <div class="skill-top"><span class="skill-name">Basic Attack — Longbow</span><span class="unlock-pill">Unlocked at Level 1</span></div>
          <div class="skill-desc">High-speed long-range physical arrows that hit both ground and flying enemies.</div>
        </div>
        <div class="skill-card">
          <div class="skill-top"><span class="skill-name">Secondary — Windblast</span><span class="unlock-pill">Unlocked at Level 1</span></div>
          <div class="skill-desc">Blasts a gust that damages and knocks enemies back along the road. Cooldown scales 7s (Lv.1) → 6s (Lv.2) → 5s (Lv.3–5).</div>
        </div>
        <div class="skill-card branch">
          <div class="skill-top"><span class="skill-name">Branch Choice — Rapid Crossbow / Volley ×5</span><span class="unlock-pill lv3">Unlocked at Level 3</span></div>
          <div class="skill-desc"><strong>${rapid.name}:</strong> rapid single-target bolts. <strong>${volley.name}:</strong> fans out 5 arrows per shot across groups.</div>
        </div>
        <div class="skill-card ultimate">
          <div class="skill-top"><span class="skill-name">Ultimate — ${volley.lv5Stats.ultimateName}</span><span class="unlock-pill lv5">Unlocked at Level 5 • 10s CD</span></div>
          <div class="skill-desc">${volley.lv5Stats.ultimateDescription}</div>
        </div>
      </div>
    `;
  }

  if (type === 'artillery') {
    const mach = ARTILLERY_SPECIALIZATIONS.machine_cannon;
    const tank = ARTILLERY_SPECIALIZATIONS.tank_cannon;
    return `
      <div class="skills-list">
        <div class="skill-card">
          <div class="skill-top"><span class="skill-name">Basic Attack — Heavy Stone Throw</span><span class="unlock-pill">Unlocked at Level 1</span></div>
          <div class="skill-desc">Hurls heavy stones with splash AoE damage at mid range against ground troops.</div>
        </div>
        <div class="skill-card">
          <div class="skill-top"><span class="skill-name">Secondary — Long-Range Catapult</span><span class="unlock-pill">Unlocked at Level 1</span></div>
          <div class="skill-desc">Launches a massive boulder across the longest range in the game (365–525px). Casts every 5s at Lv.1 and 4.5s from Lv.2–5.</div>
        </div>
        <div class="skill-card branch">
          <div class="skill-top"><span class="skill-name">Branch Choice — Machine Cannon / Tank Cannon</span><span class="unlock-pill lv3">Unlocked at Level 3</span></div>
          <div class="skill-desc"><strong>${mach.name}:</strong> rapid-fire 3-shot rotary cannon. <strong>${tank.name}:</strong> slower heavy AoE shell with burn, stun, and road bounces (1 bounce at Lv.3 → 3 bounces at Lv.4+).</div>
        </div>
        <div class="skill-card ultimate">
          <div class="skill-top"><span class="skill-name">Ultimate — ${tank.lv5Stats.ultimateName}</span><span class="unlock-pill lv5">Unlocked at Level 5 • 10s CD</span></div>
          <div class="skill-desc">${tank.lv5Stats.ultimateDescription}</div>
        </div>
      </div>
    `;
  }

  if (type === 'hydra') {
    const tri = HYDRA_SPECIALIZATIONS.tri_hydra;
    const exp = HYDRA_SPECIALIZATIONS.fireblast;
    return `
      <div class="skills-list">
        <div class="skill-card">
          <div class="skill-top"><span class="skill-name">Basic Attack — Burning Fireball</span><span class="unlock-pill">Unlocked at Level 1</span></div>
          <div class="skill-desc">Hurls fireballs that always inflict burn damage over time: 3s (Lv.1–2) → 4s (Lv.3) → 5s (Lv.4–5).</div>
        </div>
        <div class="skill-card">
          <div class="skill-top"><span class="skill-name">Secondary — Flame Burst</span><span class="unlock-pill">Unlocked at Level 1</span></div>
          <div class="skill-desc">Erupts a ring of fire around the tower, damaging and burning all nearby enemies. Cooldown scales 7s → 6s → 5s.</div>
        </div>
        <div class="skill-card branch">
          <div class="skill-top"><span class="skill-name">Branch Choice — Tri-Head Hydra / Explosion</span><span class="unlock-pill lv3">Unlocked at Level 3</span></div>
          <div class="skill-desc"><strong>${tri.name}:</strong> 3 independent heads firing separately. <strong>${exp.name}:</strong> massive AoE fire blasts and lava zones.</div>
        </div>
        <div class="skill-card ultimate">
          <div class="skill-top"><span class="skill-name">Ultimate — ${exp.lv5Stats.ultimateName}</span><span class="unlock-pill lv5">Unlocked at Level 5 • 10s CD</span></div>
          <div class="skill-desc">${exp.lv5Stats.ultimateDescription}</div>
        </div>
      </div>
    `;
  }

  if (type === 'mage') {
    const lv5 = def.levels[4];
    return `
      <div class="skills-list">
        <div class="skill-card">
          <div class="skill-top"><span class="skill-name">Basic Attack — Lightning Bolt</span><span class="unlock-pill">Unlocked at Level 1</span></div>
          <div class="skill-desc">Armor-piercing single-target magic lightning with a 10% stun chance (hits 1 enemy at Lv.1–2).</div>
        </div>
        <div class="skill-card">
          <div class="skill-top"><span class="skill-name">Secondary — ${lv1.spellName}</span><span class="unlock-pill">Unlocked at Level 1</span></div>
          <div class="skill-desc">Strikes a single target with a high-damage armor-piercing Thunder Spear and brief stun. Cooldown scales 7s → 6s → 5s.</div>
        </div>
        <div class="skill-card branch">
          <div class="skill-top"><span class="skill-name">Chain Lightning Upgrade</span><span class="unlock-pill lv3">Unlocked at Level 3</span></div>
          <div class="skill-desc">Basic lightning chains across <strong>3 enemies</strong> at Level 3, then jumps +2 more enemies (<strong>5 total</strong>) at Level 4+.</div>
        </div>
        <div class="skill-card ultimate">
          <div class="skill-top"><span class="skill-name">Ultimate — ${lv5.ultimateName}</span><span class="unlock-pill lv5">Unlocked at Level 5 • 10s CD</span></div>
          <div class="skill-desc">${lv5.ultimateDescription}</div>
        </div>
      </div>
    `;
  }

  if (type === 'ice') {
    const lv5 = def.levels[4];
    return `
      <div class="skills-list">
        <div class="skill-card">
          <div class="skill-top"><span class="skill-name">Basic Attack — Frost Bolt</span><span class="unlock-pill">Unlocked at Level 1</span></div>
          <div class="skill-desc">Fires chilling ice bolts that damage and slow enemies from Level 1 onward.</div>
        </div>
        <div class="skill-card">
          <div class="skill-top"><span class="skill-name">Secondary — Frost Nova</span><span class="unlock-pill">Unlocked at Level 1</span></div>
          <div class="skill-desc">AoE frost pulse that freezes nearby enemies solid on the spot, then slows them. Cooldown scales 7s → 6s → 5s.</div>
        </div>
        <div class="skill-card branch">
          <div class="skill-top"><span class="skill-name">Bouncing Frost Bolt</span><span class="unlock-pill lv3">Unlocked at Level 3</span></div>
          <div class="skill-desc">Frost Bolt bounces to up to <strong>3 enemies</strong> at Level 3, and jumps +2 more (<strong>5 enemies total</strong>) at Level 4+, slowing every target hit.</div>
        </div>
        <div class="skill-card ultimate">
          <div class="skill-top"><span class="skill-name">Ultimate — ${lv5.ultimateName}</span><span class="unlock-pill lv5">Unlocked at Level 5 • 10s CD</span></div>
          <div class="skill-desc">${lv5.ultimateDescription}</div>
        </div>
      </div>
    `;
  }

  const lv5 = def.levels[4];
  return `
    <div class="skills-list">
      <div class="skill-card">
        <div class="skill-top"><span class="skill-name">Garrison Squad (2 → 10 Soldiers)</span><span class="unlock-pill">Unlocked at Level 1</span></div>
        <div class="skill-desc">Deploys 2 soldiers per level (2 / 4 / 6 / 8 / 10) with extended rally range (330–480px) to block ground enemies.</div>
      </div>
      <div class="skill-card">
        <div class="skill-top"><span class="skill-name">Secondary — Warhorn Rally</span><span class="unlock-pill">Unlocked at Level 1</span></div>
        <div class="skill-desc">Damages nearby foes, heals all squad soldiers, and boosts their attack speed. Cooldown scales 7s → 6s → 5s.</div>
      </div>
      <div class="skill-card branch">
        <div class="skill-top"><span class="skill-name">Armored Knight &amp; Paladin Tiers</span><span class="unlock-pill lv3">Unlocked at Level 3</span></div>
        <div class="skill-desc">Upgrades to 6 armored Knights at Level 3 (38% armor) and 8 Paladins at Level 4 (48% armor).</div>
      </div>
      <div class="skill-card ultimate">
        <div class="skill-top"><span class="skill-name">Ultimate — ${lv5.ultimateName}</span><span class="unlock-pill lv5">Unlocked at Level 5 • 10s CD</span></div>
        <div class="skill-desc">${lv5.ultimateDescription}</div>
      </div>
    </div>
  `;
}

function renderSpecBranchTable(type: TowerType, s: TowerSpecializationDef): string {
  const rows = [
    renderLevelRow(type, 3, `Lv.3 ${s.shortName}`, s.lv3Stats, s.name),
    renderLevelRow(type, 4, `Lv.4 ${s.lv4Name}`, s.lv4Stats),
    renderLevelRow(type, 5, `Lv.5 ${s.lv5Name}`, s.lv5Stats),
  ].join('');

  return `
    <div class="branch-table-block">
      <div class="branch-table-title">
        <span>Branch: ${s.name} → ${s.lv4Name} → ${s.lv5Name}</span>
        <span class="unlock-pill lv3">Unlocked at Level 3</span>
      </div>
      <div class="table-scroll">
        <table>
          <thead>
            <tr><th>Level</th><th>Cost</th><th>Damage</th><th>Rate</th><th>Range</th><th>Changes at This Level</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
}

function renderTowersSection(): string {
  const jumpLinks = TOWER_ORDER.map((type) => {
    const def = TOWER_DEFS[type];
    return `<a class="jump-pill" href="#tower-${type}"><img src="${towerIcon(type)}" alt="${def.name}" />${def.name}</a>`;
  }).join('');

  const rows = TOWER_ORDER.map((type) => {
    const def = TOWER_DEFS[type];
    const isBranching = type === 'archer' || type === 'artillery' || type === 'hydra';
    const baseLevels = isBranching ? def.levels.slice(0, 2) : def.levels;
    const baseTableRows = baseLevels.map((lv, idx) => renderLevelRow(type, idx + 1, `Lv.${idx + 1}`, lv)).join('');

    let branchTablesHtml = '';
    if (type === 'archer') {
      branchTablesHtml = ARCHER_SPEC_ORDER.map((id) => renderSpecBranchTable(type, ARCHER_SPECIALIZATIONS[id])).join('');
    } else if (type === 'artillery') {
      branchTablesHtml = ARTILLERY_SPEC_ORDER.map((id) => renderSpecBranchTable(type, ARTILLERY_SPECIALIZATIONS[id])).join('');
    } else if (type === 'hydra') {
      branchTablesHtml = HYDRA_SPEC_ORDER.map((id) => renderSpecBranchTable(type, HYDRA_SPECIALIZATIONS[id])).join('');
    }

    const rallyBadge =
      type === 'archer' || type === 'barracks' || type === 'artillery'
        ? `<span class="badge boss">Warrior Rally Eligible</span>`
        : '';

    return `
      <article class="row-card" id="tower-${type}">
        <div class="card-head">
          <img src="${towerIcon(type)}" alt="${def.name}" />
          <div class="card-head-body">
            <h3>${def.name}</h3>
            <div class="sub">${def.description}</div>
            <div class="badges">
              <span class="badge ${dmgBadgeClass(def.damageType)}">${def.damageType.toUpperCase()} DMG</span>
              <span class="badge">${def.canHitFlying ? 'Ground & Air' : 'Ground Only'}</span>
              ${rallyBadge}
              <span class="badge magic">Shinobi Aura Eligible</span>
            </div>
          </div>
        </div>

        <div>
          <h4 class="sub-block-title">Skills &amp; Unlocks</h4>
          ${renderSkillsList(type)}
        </div>

        <div>
          <h4 class="sub-block-title">${isBranching ? 'Changes by Level — Base Tiers (Lv.1–2) &amp; Lv.3 Branches' : 'Changes by Level (Lv.1 → Lv.5)'}</h4>
          <div class="table-scroll">
            <table>
              <thead>
                <tr><th>Level</th><th>Cost</th><th>Damage</th><th>Rate</th><th>Range</th><th>Changes at This Level</th></tr>
              </thead>
              <tbody>${baseTableRows}</tbody>
            </table>
          </div>
          ${branchTablesHtml}
        </div>
      </article>
    `;
  }).join('');

  return `
    <section class="wiki-section active" data-section="towers" id="towers">
      <h2>Towers &amp; Standardized Progression</h2>
      <p class="section-lead">Every tower follows the same 5-level base curve: <strong>Lv.1</strong> unlocks Basic Attacks and a Secondary Skill (7s CD; Artillery 5s Catapult), <strong>Lv.2</strong> speeds up attacks and cuts Secondary CD to 6s, <strong>Lv.3</strong> unlocks major upgrades or two branches with a 5s Secondary, <strong>Lv.4</strong> adds +2 chain/bounce jumps and higher DPS, and <strong>Lv.5</strong> unlocks a 10-second Ultimate. Beyond Lv.5, every tower supports <strong>Endless Lv.6+ Overcharge</strong> — paying steeply escalating gold (+68% over Lv.5, ×1.52 each further level) for surging basic, skill, ultimate, and soldier damage to counter massive late-game and Endless Rampage HP scaling.</p>
      <div class="jump-bar">${jumpLinks}</div>
      <div class="row-stack">${rows}</div>
    </section>
  `;
}

function renderHeroesSection(): string {
  const rows = HERO_ORDER.map((heroId) => {
    const h = HERO_ROSTER[heroId];
    const weaponCards = h.weaponOptions
      .map((wid) => {
        const w = HERO_WEAPON_DEFS[wid];
        return `
          <div class="skill-card branch">
            <div class="skill-top"><span class="skill-name">${w.name}</span><span class="unlock-pill lv3">Unlocked at Level 3</span></div>
            <div class="skill-desc">${w.description}</div>
          </div>
        `;
      })
      .join('');

    let passiveCards = '';
    if (heroId === 'gerald') {
      const rallySteps = [5, 6, 7, 8, 9, 10]
        .map((lv) => `Lv.${lv}: +${Math.round(getWarriorRallyBonus(lv) * 100)}%`)
        .join(' · ');
      passiveCards = `
        <div class="skill-card ultimate">
          <div class="skill-top"><span class="skill-name">Warlord's Map-Wide Rally</span><span class="unlock-pill lv5">Unlocked at Level 5</span></div>
          <div class="skill-desc">Increases damage of all Barracks, Artillery, and Archers across the map for 15s (recasts every 10s). Scaling: ${rallySteps}.</div>
        </div>
        <div class="skill-card">
          <div class="skill-top"><span class="skill-name">5s Weapon Skills</span><span class="unlock-pill lv3">Unlocked at Level 3</span></div>
          <div class="skill-desc">Greatsword charges Giant Sword Storm; Polearm sweeps up to 4 foes and slams Earthshatter across a line.</div>
        </div>
      `;
    } else if (heroId === 'ninja') {
      const auraSteps = [5, 6, 7, 8, 9, 10]
        .map(
          (lv) =>
            `Lv.${lv}: +${Math.round(getShinobiCritBonus(lv) * 100)}% Crit / +${Math.round(getShinobiSpeedBonus(lv) * 100)}% Spd`,
        )
        .join(' · ');
      const spSteps = [6, 7, 8, 9, 10]
        .map((lv) => `Lv.${lv}: ${Math.round(getShadowPartnerMult(lv) * 100)}%`)
        .join(' · ');
      passiveCards = `
        <div class="skill-card ultimate">
          <div class="skill-top"><span class="skill-name">Shadow Tempo Map-Wide Aura</span><span class="unlock-pill lv5">Unlocked at Level 5</span></div>
          <div class="skill-desc">Boosts Critical Rate and Attack Speed for <strong>every tower on the map, including Mages</strong>, for 15s (recasts every 10s). Scaling: ${auraSteps}.</div>
        </div>
        <div class="skill-card">
          <div class="skill-top"><span class="skill-name">Shadow Partner Clone</span><span class="unlock-pill lv4">Unlocked at Level 6</span></div>
          <div class="skill-desc">Summons a shadow clone mirroring Shinobi's basic hits, 6-hit Savage Blow, Throwing Stars, and 6s skills. Damage: ${spSteps}.</div>
        </div>
      `;
    } else {
      passiveCards = `
        <div class="skill-card ultimate">
          <div class="skill-top"><span class="skill-name">Rain of Arrows &amp; Sylvan Focus</span><span class="unlock-pill">Unlocked at Level 1</span></div>
          <div class="skill-desc">Calls an arrow volley every 6.5s across a 112px radius, with Lv.6–10 scaling for late waves and Rampage Mode.</div>
        </div>
      `;
    }

    return `
      <article class="row-card">
        <div class="card-head">
          <img src="assets/sprites/${h.spriteKey}.png" alt="${h.name}" />
          <div class="card-head-body">
            <h3>${h.name} — ${h.title}</h3>
            <div class="sub">${h.description}</div>
            <div class="badges">
              <span class="badge phys">Move Speed: ${h.moveSpeed}</span>
              <span class="badge magic">Attack Rate: ${h.attackRate.toFixed(2)}/s</span>
              <span class="badge exp">Active CD: ${h.abilityCooldown}s</span>
              <span class="badge boss">Respawn: 15s</span>
            </div>
          </div>
        </div>
        <div>
          <h4 class="sub-block-title">Weapons &amp; Skills</h4>
          <div class="skills-list">
            ${weaponCards}
            ${passiveCards}
          </div>
        </div>
      </article>
    `;
  }).join('');

  return `
    <section class="wiki-section" data-section="heroes" id="heroes">
      <h2>Playable Heroes</h2>
      <p class="section-lead">Choose your Hero before battle. Heroes are mobile, out-damage any single tower, choose a signature weapon at Level 3, and unlock map-wide passives at Level 5+.</p>
      <div class="row-stack">${rows}</div>
    </section>
  `;
}

function renderMonstersSection(): string {
  const order: EnemyType[] = [
    'goblin',
    'spider',
    'orc',
    'berserker',
    'bat',
    'gargoyle',
    'shaman',
    'necromancer',
    'shadowarcher',
    'knight',
    'minotaur',
    'cinderdrake',
    'spellbreaker',
    'deathknight',
    'juggernaut',
    'dragon',
    'troll',
    'yeti',
    'golem',
    'elderdragon',
    'voiddragon',
  ];

  const cards = order
    .map((type) => {
      const e = ENEMY_DEFS[type];
      const tex = type === 'elderdragon' ? 'dragon' : type;
      const tags: string[] = [];
      if (e.isBoss) tags.push('<span class="badge boss">BOSS</span>');
      if (e.flying) tags.push('<span class="badge frost">FLYING</span>');
      if ((e.fireResist ?? 0) > 0) tags.push(`<span class="badge fire">Fire Res ${Math.round((e.fireResist ?? 0) * 100)}%</span>`);
      if ((e.magicResist ?? 0) > 0) tags.push(`<span class="badge magic">Magic Res ${Math.round((e.magicResist ?? 0) * 100)}%</span>`);
      if (e.armor > 0) tags.push(`<span class="badge exp">Armor ${Math.round(e.armor * 100)}%</span>`);
      if ((e.stunResist ?? 0) > 0) tags.push(`<span class="badge tag">Stun Res ${Math.round((e.stunResist ?? 0) * 100)}%</span>`);
      if (e.splitOnDeath) tags.push(`<span class="badge phys">Splits ×${e.splitOnDeath.count}</span>`);
      if (e.targetsHeroRanged) tags.push('<span class="badge boss">Targets Hero</span>');

      return `
        <article class="monster-card">
          <div class="card-head">
            <img src="assets/sprites/enemy-${tex}.png" alt="${e.name}" />
            <div class="card-head-body" style="min-width:0;">
              <h3 style="font-size:16px;">${e.name}</h3>
              <div class="stat-row">
                <span>HP <strong>${e.maxHp.toLocaleString()}</strong></span>
                <span>Spd <strong>${e.speed}</strong></span>
                <span>Gold <strong>${e.bounty}g</strong></span>
              </div>
            </div>
          </div>
          <div class="badges" style="margin-top:2px;">${tags.join('')}</div>
        </article>
      `;
    })
    .join('');

  const mapList = MAP_ORDER.map((id) => `<strong>Stage ${MAPS[id].stageNumber}: ${MAPS[id].name}</strong>`).join(', ');

  return `
    <section class="wiki-section" data-section="monsters" id="monsters">
      <h2>Monsters, Stages &amp; Rampage Mode</h2>
      <p class="section-lead">All 7 campaign stages (${mapList}) run 10 escalating waves followed by optional Endless Rampage Mode.</p>
      <div class="monster-grid">${cards}</div>
    </section>
  `;
}

function renderChangelogSection(): string {
  const entries = CHANGELOG.map((entry) => {
    const tags = entry.tags.map((t) => `<span class="badge tag">${t}</span>`).join('');
    const items = entry.changes.map((c) => `<li>${c}</li>`).join('');
    return `
      <article class="changelog-entry">
        <div class="changelog-head">
          <span class="ver-pill">v${entry.version}</span>
          <h3>${entry.title}</h3>
          <span class="sub" style="margin-left:auto;">${entry.date}</span>
        </div>
        <div class="badges">${tags}</div>
        <ul>${items}</ul>
      </article>
    `;
  }).join('');

  return `
    <section class="wiki-section" data-section="changelog" id="changelog">
      <h2>Changelog</h2>
      <p class="section-lead">Versioned release notes and balance updates for Castle Rush.</p>
      ${entries}
    </section>
  `;
}

const verEl = document.getElementById('game-version');
if (verEl) verEl.textContent = `v${GAME_VERSION}`;

const root = document.getElementById('wiki-root');
if (root) {
  root.innerHTML = [
    renderTowersSection(),
    renderHeroesSection(),
    renderMonstersSection(),
    renderChangelogSection(),
  ].join('');
}

const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('#wiki-tabs .tab-btn'));
const sections = Array.from(document.querySelectorAll<HTMLElement>('.wiki-section'));

function activateTab(tabId: string): void {
  const valid = ['towers', 'heroes', 'monsters', 'changelog'].includes(tabId) ? tabId : 'towers';
  for (const btn of tabButtons) {
    btn.classList.toggle('active', btn.dataset.tab === valid);
  }
  for (const sec of sections) {
    sec.classList.toggle('active', sec.dataset.section === valid);
  }
}

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab ?? 'towers';
    activateTab(target);
    window.history.replaceState(null, '', `#${target}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
});

const initHash = window.location.hash.replace('#', '');
if (initHash.startsWith('tower-')) {
  activateTab('towers');
} else if (initHash) {
  activateTab(initHash);
}
