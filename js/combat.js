// ---------------- Combat: shared specs & floating damage numbers ----------------
// Loaded after physics.js and before main.js. Uses globals from world.js, camera.js.

const COMBAT = {
  // Matches server/server.js combat constants
  SLASH_HIT_MS: 115,
  LUNGE_HIT_MS: 105,
  SLASH_COOLDOWN_S: 0.28,
  LUNGE_COOLDOWN_S: 0.38,
  SLASH: { reach: 6.2, arcCos: Math.cos(Math.PI * 0.46), damage: 12 },
  LUNGE: { reach: 8.4, arcCos: Math.cos(Math.PI * 0.34), damage: 22 }
};

function spawnDamageNumber(worldPos, text, crit) {
  const host = document.getElementById('damageNumbers');
  if (!host || !camera) return;
  camera.updateMatrixWorld();
  const v = worldPos.clone().project(camera);
  if (v.z > 1 || v.z < -1) return; // behind the camera
  const el = document.createElement('div');
  el.className = 'dmg-num' + (crit ? ' crit' : '');
  el.textContent = text;
  el.style.left = ((v.x * 0.5 + 0.5) * window.innerWidth) + 'px';
  el.style.top = ((-v.y * 0.5 + 0.5) * window.innerHeight) + 'px';
  host.appendChild(el);
  setTimeout(() => el.remove(), 900);
}
