const tweakNames = {
  power: 'Power & CPU', network: 'Network', gpu: 'GPU', dns: 'DNS Priority',
  input: 'Input', mouseadv: 'Mouse Advanced', gameboost: 'Game Boost', visual: 'Visual',
  telemetry: 'Telemetry', ads: 'Ads & Suggestions', gamedvr: 'Game DVR',
  debloat: 'Debloat Apps', cleantemp: 'Clean Temp', storage: 'Storage', system: 'System Core',
};
const nukeNames = {
  store: 'Remove Store & Xbox', onedrive: 'Remove OneDrive',
  defender: 'Disable Defender', update: 'Disable Windows Update', edge: 'Remove Edge',
};
const nukeWords = {
  store: 'REMOVE-STORE', onedrive: 'REMOVE-ONEDRIVE',
  defender: 'DISABLE-DEFENDER', update: 'DISABLE-UPDATE', edge: 'REMOVE-EDGE',
};

const DISCORD_USER = 'sassendes';
document.getElementById('ossLink').addEventListener('click', e => { e.preventDefault(); window.api.openUrl('https://github.com/sassendes'); });
document.getElementById('btnPromo').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(DISCORD_USER); } catch (e) {}
  toast(`Username copied — add ${DISCORD_USER} on Discord`, 'success');
});
document.getElementById('tbMin').addEventListener('click', () => window.api.window.minimize());
document.getElementById('tbMax').addEventListener('click', () => window.api.window.maximize());
document.getElementById('tbClose').addEventListener('click', () => window.api.window.close());

document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', () => {
    const view = item.dataset.view;
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    item.classList.add('active');
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.querySelector(`.view[data-view="${view}"]`).classList.add('active');
  });
});

function toast(msg, type = 'info') {
  const c = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  c.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateX(110%)';
    el.style.transition = 'all 0.3s';
    setTimeout(() => el.remove(), 300);
  }, 3200);
}

function setStatus(id, text, cls) {
  const el = document.getElementById(`status-${id}`);
  if (!el) return;
  el.textContent = text;
  el.className = 'card-status' + (cls ? ' ' + cls : '');
}

function runWithTimeout(promise, ms = 130000) {
  return Promise.race([
    promise,
    new Promise(resolve => setTimeout(() => resolve({ success: false, output: 'timeout' }), ms)),
  ]);
}

let oneClickRunning = false;
document.getElementById('btnOneClick').addEventListener('click', async () => {
  if (oneClickRunning) return;
  oneClickRunning = true;
  const btn = document.getElementById('btnOneClick');
  btn.disabled = true;
  const progress = document.getElementById('oneclickProgress');
  progress.style.display = 'block';
  const fill = document.getElementById('progressFill');
  const label = document.getElementById('progressLabel');
  const list = Object.keys(tweakNames);
  let done = 0;
  for (const name of list) {
    label.textContent = `Applying ${tweakNames[name]}...`;
    setStatus(name, 'Running', 'running');
    const r = await runWithTimeout(window.api.tweak(name));
    setStatus(name, r.success ? 'Done' : 'Failed', r.success ? 'done' : 'fail');
    done++;
    fill.style.width = `${(done / list.length) * 100}%`;
  }
  fill.style.width = '100%';
  label.textContent = 'All tweaks applied.';
  toast('One-Click Optimize complete', 'success');
  btn.disabled = false;
  oneClickRunning = false;
  setTimeout(() => { progress.style.display = 'none'; fill.style.width = '0%'; }, 2500);
});

document.querySelectorAll('.card[data-tweak]').forEach(card => {
  const btn = card.querySelector('.btn-apply');
  const name = card.dataset.tweak;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    setStatus(name, 'Running', 'running');
    const r = await runWithTimeout(window.api.tweak(name));
    setStatus(name, r.success ? 'Done' : 'Failed', r.success ? 'done' : 'fail');
    toast(`${tweakNames[name]}: ${r.success ? 'Applied' : 'Failed'}`, r.success ? 'success' : 'error');
    btn.disabled = false;
  });
});

let pendingNuke = null;
document.querySelectorAll('.card[data-nuke]').forEach(card => {
  const btn = card.querySelector('.btn-nuke');
  const name = card.dataset.nuke;
  btn.addEventListener('click', () => {
    pendingNuke = name;
    document.getElementById('confirmDesc').textContent =
      `This will ${nukeNames[name].toLowerCase()}. This action is irreversible.`;
    document.getElementById('confirmWord').textContent = nukeWords[name];
    document.getElementById('confirmInput').value = '';
    document.getElementById('confirmGo').disabled = true;
    document.getElementById('confirmOverlay').style.display = 'flex';
    document.getElementById('confirmInput').focus();
  });
});

document.getElementById('confirmInput').addEventListener('input', e => {
  document.getElementById('confirmGo').disabled =
    e.target.value.trim().toUpperCase() !== nukeWords[pendingNuke];
});
document.getElementById('confirmInput').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !document.getElementById('confirmGo').disabled) document.getElementById('confirmGo').click();
  if (e.key === 'Escape') document.getElementById('confirmCancel').click();
});
document.getElementById('confirmCancel').addEventListener('click', () => {
  document.getElementById('confirmOverlay').style.display = 'none';
  pendingNuke = null;
});
document.getElementById('confirmGo').addEventListener('click', async () => {
  const name = pendingNuke;
  document.getElementById('confirmOverlay').style.display = 'none';
  pendingNuke = null;
  const btn = document.querySelector(`.card[data-nuke="${name}"] .btn-nuke`);
  btn.disabled = true;
  setStatus(name, 'Running', 'running');
  const r = await runWithTimeout(window.api.nuke(name), 15000);
  setStatus(name, r.success ? 'Done' : 'Failed', r.success ? 'done' : 'fail');
  toast(`${nukeNames[name]}: ${r.success ? 'Completed' : 'Failed'}`, r.success ? 'success' : 'error');
  btn.disabled = false;
});

document.querySelectorAll('.card').forEach(card => {
  const glow = card.querySelector('.card-glow');
  if (!glow) return;
  card.addEventListener('mousemove', e => {
    const rect = card.getBoundingClientRect();
    glow.style.setProperty('--mx', ((e.clientX - rect.left) / rect.width) * 100 + '%');
    glow.style.setProperty('--my', ((e.clientY - rect.top) / rect.height) * 100 + '%');
  });
});

const canvas = document.getElementById('particles');
const ctx = canvas.getContext('2d');
let mouse = { x: -9999, y: -9999 };
function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
window.addEventListener('resize', resize);
resize();
document.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });

const COUNT = 64, CONNECT = 150;
const pts = [];
for (let i = 0; i < COUNT; i++) pts.push({
  x: Math.random() * canvas.width, y: Math.random() * canvas.height,
  vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3,
  r: 1.3 + Math.random(),
});

function tick() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const p of pts) {
    p.x += p.vx; p.y += p.vy;
    if (p.x < 0) p.x = canvas.width; if (p.x > canvas.width) p.x = 0;
    if (p.y < 0) p.y = canvas.height; if (p.y > canvas.height) p.y = 0;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(231,178,92,0.4)'; ctx.fill();
  }
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const dx = pts[i].x - pts[j].x, dy = pts[i].y - pts[j].y, d = Math.hypot(dx, dy);
      if (d < CONNECT) {
        ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y);
        ctx.strokeStyle = `rgba(231,178,92,${(1 - d / CONNECT) * 0.12})`; ctx.lineWidth = 0.6; ctx.stroke();
      }
    }
    const dx = pts[i].x - mouse.x, dy = pts[i].y - mouse.y, d = Math.hypot(dx, dy);
    if (d < CONNECT * 1.6) {
      ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(mouse.x, mouse.y);
      ctx.strokeStyle = `rgba(255,122,69,${(1 - d / (CONNECT * 1.6)) * 0.28})`; ctx.lineWidth = 1; ctx.stroke();
    }
  }
  requestAnimationFrame(tick);
}
tick();
