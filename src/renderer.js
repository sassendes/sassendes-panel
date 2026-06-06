const tweakNames = {
  power: 'Power & CPU', network: 'Network', gpu: 'GPU', input: 'Input',
  privacy: 'Privacy & Debloat', visual: 'Visual Performance',
  gameboost: 'Game Boost', system: 'System',
};

const nukeNames = {
  store: 'Remove Store & Xbox', onedrive: 'Remove OneDrive',
  defender: 'Disable Defender', update: 'Disable Windows Update', edge: 'Remove Edge',
};

const nukeWords = {
  store: 'REMOVE-STORE', onedrive: 'REMOVE-ONEDRIVE',
  defender: 'DISABLE-DEFENDER', update: 'DISABLE-UPDATE', edge: 'REMOVE-EDGE',
};

function toast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0'; el.style.transform = 'translateX(100%)';
    el.style.transition = 'all 0.3s';
    setTimeout(() => el.remove(), 300);
  }, 3000);
}

function setStatus(id, text, cls) {
  const el = document.getElementById(`status-${id}`);
  if (!el) return;
  el.textContent = text;
  el.className = 'card-status' + (cls ? ' ' + cls : '');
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

  const tweakList = Object.keys(tweakNames);
  let done = 0;

  for (const name of tweakList) {
    label.textContent = `Applying ${tweakNames[name]}...`;
    setStatus(name, 'Running', 'running');
    const result = await window.api.tweak(name);
    setStatus(name, result.success ? 'Done' : 'Failed', result.success ? 'done' : 'fail');
    done++;
    fill.style.width = `${(done / tweakList.length) * 100}%`;
  }

  fill.style.width = '100%';
  label.textContent = 'All tweaks applied!';
  toast('One-Click Optimize complete!', 'success');
  btn.disabled = false;
  oneClickRunning = false;
  setTimeout(() => { progress.style.display = 'none'; fill.style.width = '0%'; }, 2000);
});

document.querySelectorAll('.card[data-tweak]').forEach(card => {
  const btn = card.querySelector('.btn-apply');
  const name = card.dataset.tweak;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    setStatus(name, 'Running', 'running');
    const result = await window.api.tweak(name);
    setStatus(name, result.success ? 'Done' : 'Failed', result.success ? 'done' : 'fail');
    toast(`${tweakNames[name]}: ${result.success ? 'Applied' : 'Failed'}`, result.success ? 'success' : 'error');
    btn.disabled = false;
  });
});

let pendingNuke = null;

document.querySelectorAll('.card[data-nuke]').forEach(card => {
  const btn = card.querySelector('.btn-nuke');
  const name = card.dataset.nuke;
  btn.addEventListener('click', () => {
    pendingNuke = name;
    const word = nukeWords[name];
    document.getElementById('confirmDesc').textContent =
      `This will ${nukeNames[name].toLowerCase()}. This action is irreversible.`;
    document.getElementById('confirmWord').textContent = word;
    document.getElementById('confirmInput').value = '';
    document.getElementById('confirmGo').disabled = true;
    document.getElementById('confirmOverlay').style.display = 'flex';
    document.getElementById('confirmInput').focus();
  });
});

document.getElementById('confirmInput').addEventListener('input', (e) => {
  const word = nukeWords[pendingNuke];
  document.getElementById('confirmGo').disabled = e.target.value.trim().toUpperCase() !== word;
});

document.getElementById('confirmInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !document.getElementById('confirmGo').disabled)
    document.getElementById('confirmGo').click();
  if (e.key === 'Escape')
    document.getElementById('confirmCancel').click();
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
  const result = await window.api.nuke(name);
  setStatus(name, result.success ? 'Done' : 'Failed', result.success ? 'done' : 'fail');
  toast(`${nukeNames[name]}: ${result.success ? 'Completed' : 'Failed'}`, result.success ? 'success' : 'error');
  btn.disabled = false;
});

const canvas = document.getElementById('particles');
const ctx = canvas.getContext('2d');
let pts = [];
let mouse = { x: -9999, y: -9999 };

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = document.documentElement.scrollHeight;
}
window.addEventListener('resize', resize);
resize();

const COUNT = 60;
const CONNECT_DIST = 150;

class Particle {
  constructor() {
    this.x = Math.random() * canvas.width;
    this.y = Math.random() * canvas.height;
    this.vx = (Math.random() - 0.5) * 0.3;
    this.vy = (Math.random() - 0.5) * 0.3;
    this.r = 1.5 + Math.random() * 1;
  }
  update() {
    this.x += this.vx;
    this.y += this.vy;
    if (this.x < 0) this.x = canvas.width;
    if (this.x > canvas.width) this.x = 0;
    if (this.y < 0) this.y = canvas.height;
    if (this.y > canvas.height) this.y = 0;
  }
  draw() {
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(168, 85, 247, 0.4)';
    ctx.fill();
  }
}

for (let i = 0; i < COUNT; i++) pts.push(new Particle());

function drawLines() {
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const dx = pts[i].x - pts[j].x, dy = pts[i].y - pts[j].y, dist = Math.sqrt(dx * dx + dy * dy)
      if (dist < CONNECT_DIST) {
        const a = (1 - dist / CONNECT_DIST) * 0.15
        ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y)
        ctx.strokeStyle = `rgba(168, 85, 247, ${a})`; ctx.lineWidth = 0.6; ctx.stroke()
      }
    }
    const dx = pts[i].x - mouse.x, dy = pts[i].y - mouse.y, dist = Math.sqrt(dx * dx + dy * dy)
    if (dist < CONNECT_DIST * 1.5) {
      const a = (1 - dist / (CONNECT_DIST * 1.5)) * 0.3
      ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(mouse.x, mouse.y)
      ctx.strokeStyle = `rgba(6, 182, 212, ${a})`; ctx.lineWidth = 1; ctx.stroke()
    }
  }
}

function tick() {
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  pts.forEach(p => { p.update(); p.draw() })
  drawLines()
  requestAnimationFrame(tick)
}

document.addEventListener('mousemove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY + window.scrollY;
  canvas.height = document.documentElement.scrollHeight;
});

document.addEventListener('scroll', () => {
  canvas.height = document.documentElement.scrollHeight;
});

tick();
document.querySelectorAll('.card').forEach(card => {
  const glow = card.querySelector('.card-glow');
  if (!glow) return;
  card.addEventListener('mousemove', (e) => {
    const rect = card.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    glow.style.setProperty('--mx', x + '%');
    glow.style.setProperty('--my', y + '%');
  });
});
