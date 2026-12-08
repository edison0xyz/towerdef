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

function formatLevelRow(type: TowerType, label: string, lv: TowerLevelStats): string {
  const dmg =
    type === 'barracks'
      ? `${lv.soldierCount ?? 2}× ${(lv.soldierDamage ?? 0).toLocaleString()}`
      : type === 'archer' && (lv.multiTargetCount ?? 1) > 1
        ? `${lv.multiTargetCount}× ${lv.damage.toLocaleString()}`
        : type === 'artillery' && (lv.burstCount ?? 1) > 1
          ? `${lv.burstCount}× ${lv.damage.toLocaleString()}`
          : type === 'hydra' && (lv.independentHeads ?? 1) > 1
            ? `${lv.independentHeads}× ${lv.damage.toLocaleString()}`
            : type === 'ice' && (lv.icicleDamage ?? 0) > 0
              ? `${(lv.icicleDamage ?? 0).toLocaleString()} Bolt / ${lv.damage.toLocaleString()} Nova`
              : lv.damage.toLocaleString();

  const rate = type === 'barracks' ? `${(lv.soldierAttackRate ?? 1).toFixed(2)}/s` : `${lv.fireRate.toFixed(2)}/s`;
  const rangeStr =
    type === 'artillery' && lv.secondaryRange && lv.secondaryRange > lv.range
      ? `${lv.range} (${lv.secondaryRange} Catapult)`
      : `${lv.range}`;

  const traits: string[] = [];
  if (type === 'ice' && (lv.bounceCount ?? 0) > 0) {
    traits.push(`Bounces to ${(lv.bounceCount ?? 0) + 1} foes`);
  }
  if (type === 'mage') {
    traits.push((lv.chainCount ?? 1) > 1 ? `Chains ${lv.chainCount} foes` : 'Single target');
  }
  if (type === 'artillery' && (lv.bounceCount ?? 0) > 0) {
    traits.push(`${lv.bounceCount} road bounce${(lv.bounceCount ?? 0) > 1 ? 's' : ''} + stun`);
  }
  if (lv.burnDps && lv.burnDuration) {
    traits.push(`Burn ${lv.burnDps.toLocaleString()}/s (${lv.burnDuration}s)`);
  }
  if (lv.soldierHp) {
    traits.push(`${lv.soldierHp.toLocaleString()} HP`);
  }
  if (lv.spellName && lv.spellCooldown) {
    traits.push(`${lv.spellName} (${lv.spellCooldown}s)`);
  }
  if (lv.ultimateName) {
    traits.push(`<strong>ULT: ${lv.ultimateName} (${lv.ultimateCooldown ?? 10}s)</strong>`);
  }

  return `<tr><td>${label}</td><td>${lv.cost}g</td><td>${dmg}</td><td>${rate}</td><td>${rangeStr}</td><td>${traits.join(', ') || '—'}</td></tr>`;
}

function renderSpecBranchBox(type: TowerType, s: TowerSpecializationDef): string {
  const rows = [
    formatLevelRow(type, `Lv.3 ${s.shortName}`, s.lv3Stats),
    formatLevelRow(type, `Lv.4 ${s.lv4Name}`, s.lv4Stats),
    formatLevelRow(type, `Lv.5 ${s.lv5Name}`, s.lv5Stats),
  ].join('');
  const ult = s.lv5Stats.ultimateName
    ? `<div style="margin-top:6px;"><strong>Lv.5 Ultimate — ${s.lv5Stats.ultimateName} (${s.lv5Stats.ultimateCooldown ?? 10}s CD):</strong> ${s.lv5Stats.ultimateDescription}</div>`
    : '';
  return `
    <div class="skill-box">
      <strong>Lv.3–5 Branch — ${s.name} → ${s.lv4Name} → ${s.lv5Name}:</strong> ${s.description}
      <table style="margin-top:6px;">
        <thead><tr><th>Tier</th><th>Cost</th><th>Damage</th><th>Rate</th><th>Range</th><th>Trait / Skill</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${ult}
    </div>
  `;
}

function renderTowersSection(): string {
  const cards = TOWER_ORDER.map((type) => {
    const def = TOWER_DEFS[type];
    const isBranching = type === 'archer' || type === 'artillery' || type === 'hydra';
    const baseLevels = isBranching ? def.levels.slice(0, 2) : def.levels;
    const rows = baseLevels.map((lv, idx) => formatLevelRow(type, `Lv.${idx + 1}`, lv)).join('');

    let branchHtml = '';
    if (type === 'archer') {
      branchHtml = ARCHER_SPEC_ORDER.map((specId) => renderSpecBranchBox(type, ARCHER_SPECIALIZATIONS[specId])).join('');
    } else if (type === 'artillery') {
      branchHtml = ARTILLERY_SPEC_ORDER.map((specId) => renderSpecBranchBox(type, ARTILLERY_SPECIALIZATIONS[specId])).join('');
    } else if (type === 'hydra') {
      branchHtml = HYDRA_SPEC_ORDER.map((specId) => renderSpecBranchBox(type, HYDRA_SPECIALIZATIONS[specId])).join('');
    } else {
      const lv1 = def.levels[0];
      const lv5 = def.levels[4];
      branchHtml = `
        <div class="skill-box">
          <strong>Secondary Skill (Lv.1–5):</strong> <strong>${lv1?.spellName ?? 'Active'}</strong> casts every 7s at Lv.1, 6s at Lv.2, and 5s at Lv.3–5.<br/>
          <strong>Lv.4 Power Spike — ${def.lv4Name ?? 'Tier 4'}:</strong> ${def.lv4Description ?? def.description}<br/>
          <strong>Lv.5 Ultimate — ${lv5?.ultimateName ?? def.lv5Name ?? 'Apex'} (${lv5?.ultimateCooldown ?? 10}s CD):</strong> ${lv5?.ultimateDescription ?? def.lv5Description ?? ''}
        </div>
      `;
    }

    const rallyBadge =
      type === 'archer' || type === 'barracks' || type === 'artillery'
        ? `<span class="badge boss">Warrior Rally Eligible</span>`
        : '';

    return `
      <article class="card">
        <div class="card-head">
          <img src="${towerIcon(type)}" alt="${def.name}" />
          <div>
            <h3>${def.name}</h3>
            <div class="sub">${def.description}</div>
          </div>
        </div>
        <div class="badges">
          <span class="badge ${dmgBadgeClass(def.damageType)}">${def.damageType.toUpperCase()} DMG</span>
          <span class="badge">${def.canHitFlying ? 'Ground & Air' : type === 'artillery' ? 'Ground (Lv.3+ Machine Cannon Hits Air)' : 'Ground Only'}</span>
          ${rallyBadge}
          <span class="badge magic">Shinobi Shadow Tempo Eligible</span>
        </div>
        <table>
          <thead><tr><th>Tier</th><th>Cost</th><th>Damage</th><th>Rate</th><th>Range</th><th>Trait / Skill</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        ${branchHtml}
      </article>
    `;
  }).join('');

  return `
    <section id="towers">
      <h2>Towers &amp; Standardized Lv.1–5 Progression</h2>
      <p class="section-lead">All 6 towers share a unified 5-level structure: <strong>Lv.1</strong> unlocks Basic Attacks plus a Secondary Skill (7s cooldown; Artillery fires a 5s Long-Range Catapult), <strong>Lv.2</strong> speeds up attacks and cuts Secondary cooldown to 6s, <strong>Lv.3</strong> unlocks major upgrades or two distinct branches (Archer, Artillery, Fire) with a 5s Secondary, <strong>Lv.4</strong> boosts speed, damage, and adds +2 jumps to chain and bounce attacks, and <strong>Lv.5</strong> unlocks a 10-second <strong>Ultimate</strong>. Sir Gerald's Lv.5+ Rally buffs Archer, Barracks, and Artillery damage; Shinobi's Lv.5+ Shadow Tempo Aura boosts Critical Rate and Attack Speed for <strong>every tower on the map, including Mages</strong>.</p>
      <div class="grid">${cards}</div>
    </section>
  `;
}

function renderHeroesSection(): string {
  const cards = HERO_ORDER.map((heroId) => {
    const h = HERO_ROSTER[heroId];
    const weapons = h.weaponOptions
      .map((wid) => {
        const w = HERO_WEAPON_DEFS[wid];
        return `<div class="skill-box"><strong>Lv.3 Weapon — ${w.name}:</strong> ${w.description}</div>`;
      })
      .join('');

    let specialHtml = '';
    if (heroId === 'gerald') {
      const rallySteps = [5, 6, 7, 8, 9, 10]
        .map((lv) => `Lv.${lv}: +${Math.round(getWarriorRallyBonus(lv) * 100)}%`)
        .join(' · ');
      specialHtml = `
        <div class="skill-box">
          <strong>Lv.5+ Passive — Warlord's Map-Wide Rally:</strong> Increases damage of ALL <strong>Barracks, Artillery, and Archers</strong> across the entire map (rallied towers emit a red aura). Lasts <strong>15s</strong>; recasts every <strong>10s</strong> while alive.<br/>
          Scaling: ${rallySteps}
        </div>
        <div class="skill-box">
          <strong>5s Ultimate Spells:</strong> <strong>Giant Two-Handed Sword</strong> builds charge with every strike and unleashes <em>Giant Sword Storm</em> (tornado spin); <strong>Polearm Halberd</strong> is 30% slower with heavier sweeps and slams <em>Earthshatter</em> across mobs in a row.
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
        .map((lv) => {
          const pct = Math.round(getShadowPartnerMult(lv) * 100);
          return `Lv.${lv}: ${pct}% (${100 - pct}% less)`;
        })
        .join(' · ');
      specialHtml = `
        <div class="skill-box">
          <strong>Lv.5+ Passive — Shadow Tempo Map-Wide Aura:</strong> Boosts Critical Rate and Attack Speed for <strong>ALL towers across the entire map, including Mages</strong> (buffed towers emit a violet-cyan aura). Lasts <strong>15s</strong>; recasts every <strong>10s</strong> while alive.<br/>
          Scaling: ${auraSteps}
        </div>
        <div class="skill-box">
          <strong>Lv.6–10 Passive — Shadow Partner:</strong> Summons a shadow clone attacking alongside Shinobi on basic hits, 6-hit Savage Blow, Throwing Stars, and 6s mobbing skills.<br/>
          Scaling: ${spSteps}
        </div>
        <div class="skill-box">
          <strong>6s Mobbing Skills &amp; Star Progression:</strong> <strong>Dual Katana</strong> unleashes <em>Shadow Explosion</em> (AOE blast) + 6-hit consecutive <em>Savage Blow</em>; <strong>Claw</strong> throws <em>Throwing Knives</em> (Lv.3–5) upgrading into glowing <em>Blue Throwing Stars</em> (Lv.6+) and casts <em>Giant Piercing Spear</em> hitting enemies in a line.
        </div>
      `;
    } else {
      specialHtml = `
        <div class="skill-box">
          <strong>6.5s Active — Rain of Arrows &amp; Sylvan Focus:</strong> Calls an arrow volley across 112px radius; Lv.6–10 mastery scaling keeps Lyra's DPS matched with Warrior and Ninja through Rampage Mode.
        </div>
      `;
    }

    return `
      <article class="card">
        <div class="card-head">
          <img src="assets/sprites/${h.spriteKey}.png" alt="${h.name}" />
          <div>
            <h3>${h.name} — ${h.title}</h3>
            <div class="sub">${h.role}</div>
          </div>
        </div>
        <div class="badges">
          <span class="badge phys">Move Speed: ${h.moveSpeed}</span>
          <span class="badge magic">Attack Rate: ${h.attackRate.toFixed(2)}/s</span>
          <span class="badge exp">Active CD: ${h.abilityCooldown}s</span>
          <span class="badge boss">Respawn: 15s</span>
        </div>
        <p style="margin:0;font-size:14px;color:#dce4ef;">${h.description}</p>
        ${weapons}
        ${specialHtml}
      </article>
    `;
  }).join('');

  return `
    <section id="heroes">
      <h2>Playable Heroes</h2>
      <p class="section-lead">All three Heroes are tuned for comparable overall DPS—surpassing two max-level towers combined at high levels—with the downside that ranged enemies, casters, and bosses can kill Heroes and force a <strong>15-second respawn</strong>.</p>
      <div class="grid">${cards}</div>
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
            <div>
              <h3 style="font-size:16px;">${e.name}</h3>
              <div class="stat-row">
                <span>HP <strong>${e.maxHp.toLocaleString()}</strong></span>
                <span>Spd <strong>${e.speed}</strong></span>
                <span>Gold <strong>${e.bounty}g</strong></span>
              </div>
            </div>
          </div>
          <div class="badges">${tags.join('')}</div>
        </article>
      `;
    })
    .join('');

  const mapList = MAP_ORDER.map((id) => `<strong>Stage ${MAPS[id].stageNumber}: ${MAPS[id].name}</strong> (10 Waves + Rampage)`).join(' • ');

  return `
    <section id="monsters">
      <h2>Monsters, 10-Wave Stages &amp; Rampage Mode</h2>
      <p class="section-lead">Every campaign stage now runs <strong>10 tougher waves</strong> (${mapList}). After clearing Wave 10, unlock <strong>Endless Rampage Mode</strong> where mixed monsters and bosses spawn non-stop across escalating tiers until the castle falls. Enemies struck by stun damage play a distinct electric stagger animation with orbiting stun stars.</p>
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
    <section id="changelog">
      <h2>Changelog</h2>
      <p class="section-lead">Standardized release notes and balance tags across Castle Rush versions.</p>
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
