// Centralized data-driven config loader for Cleave (parallel fetch, graceful fallback)
(function () {
  'use strict';

  async function fetchJson(url) {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  window.GameConfig = {
    combat: null,
    graphics: null,
    cosmetics: null,
    ost: null,
    map: null,

    async loadAll(mapPath = 'maps/sunspire_keep.json') {
      const [combat, graphics, cosmetics, ost, map] = await Promise.all([
        fetchJson('config/combat.json'),
        fetchJson('config/graphics.json'),
        fetchJson('config/cosmetics.json'),
        fetchJson('config/ost.json'),
        fetchJson(mapPath)
      ]);
      this.combat = combat;
      this.graphics = graphics;
      this.cosmetics = cosmetics;
      this.ost = ost;
      this.map = map;

      // Apply loaded configs cleanly to live engine globals
      if (combat && typeof COMBAT !== 'undefined') {
        if (combat.slashHitMs !== undefined) COMBAT.SLASH_HIT_MS = combat.slashHitMs;
        if (combat.lungeHitMs !== undefined) COMBAT.LUNGE_HIT_MS = combat.lungeHitMs;
        if (combat.slashCooldownS !== undefined) COMBAT.SLASH_COOLDOWN_S = combat.slashCooldownS;
        if (combat.lungeCooldownS !== undefined) COMBAT.LUNGE_COOLDOWN_S = combat.lungeCooldownS;
        if (combat.slash) {
          COMBAT.SLASH.reach = combat.slash.reach;
          COMBAT.SLASH.innerReach = combat.slash.innerReach;
          COMBAT.SLASH.arcCos = Math.cos((combat.slash.arcDeg * Math.PI) / 180);
          COMBAT.SLASH.damage = combat.slash.damage;
        }
        if (combat.lunge) {
          COMBAT.LUNGE.reach = combat.lunge.reach;
          COMBAT.LUNGE.innerReach = combat.lunge.innerReach;
          COMBAT.LUNGE.arcCos = Math.cos((combat.lunge.arcDeg * Math.PI) / 180);
          COMBAT.LUNGE.damage = combat.lunge.damage;
        }
      }

      if (cosmetics && Array.isArray(cosmetics.weaponSkins) && typeof applyWeaponSkinsConfig === 'function') {
        applyWeaponSkinsConfig(cosmetics.weaponSkins);
      }

      if (ost && typeof MusicEngine !== 'undefined' && typeof MusicEngine.loadConfig === 'function') {
        MusicEngine.loadConfig(ost);
      }

      return this;
    }
  };
})();
