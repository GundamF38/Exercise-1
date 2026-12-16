'use strict';
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusText = document.getElementById('status');
const scoreText = document.getElementById('score');
const livesText = document.getElementById('lives');
const levelText = document.getElementById('level');
const startButton = document.getElementById('startButton');
const pauseButton = document.getElementById('pauseButton');
const muteButton = document.getElementById('muteButton');
const W = canvas.width, H = canvas.height;
const paddle = { x: W / 2 - 65, y: H - 42, width: 130, height: 15, speed: 540 };
const ball = { x: W / 2, y: H - 56, radius: 9, vx: 190, vy: -245 };
const colors = ['#ff747f', '#ffb66d', '#ffe17c', '#7de0ae', '#72b9ff', '#bb9cff', '#f69de4'];
const keys = { left: false, right: false };
let bricks = [], particles = [], score = 0, lives = 3, level = 1;
let state = 'ready', previousState = 'playing', mouseX = null, lastTime = 0;
let muted = false, audioContext = null;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const speedForLevel = () => level === 1 ? 310 : 365;
const maxSpeed = () => level === 1 ? 390 : 440;

function unlockAudio() {
  if (muted) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioContext) audioContext = new AudioCtx();
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
  } catch (_) { /* Audio is optional if unavailable. */ }
}
function sound(kind) {
  if (muted || !audioContext || audioContext.state !== 'running') return;
  try {
    const now = audioContext.currentTime;
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const duration = kind === 'loss' ? .28 : kind === 'brick' ? .105 : .075;
    const frequency = kind === 'loss' ? 230 : kind === 'brick' ? 600 : 330;
    osc.type = kind === 'loss' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(frequency, now);
    osc.frequency.exponentialRampToValueAtTime(kind === 'loss' ? 85 : frequency * 1.25, now + duration);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(.075, now + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    osc.connect(gain); gain.connect(audioContext.destination);
    osc.start(now); osc.stop(now + duration + .01);
  } catch (_) { /* Never interrupt gameplay for sound. */ }
}
function updateHud() {
  scoreText.textContent = `Score: ${score}`;
  livesText.textContent = `Lives: ${lives}`;
  levelText.textContent = `Level: ${level} / 2`;
  pauseButton.disabled = !['playing', 'serve', 'paused'].includes(state);
  pauseButton.textContent = state === 'paused' ? 'Resume' : 'Pause';
  startButton.textContent = state === 'ready' ? 'Start Game' : 'Restart';
  if (state === 'won' || state === 'lost') startButton.textContent = 'Play Again';
  const messages = { ready: 'Ready to play', serve: 'Ready to serve', playing: 'Playing', paused: 'Paused', won: `Victory! Final score: ${score}`, lost: `Game over! Final score: ${score}` };
  statusText.textContent = messages[state];
}
function buildBricks() {
  bricks = [];
  const rows = level === 1 ? 5 : 7;
  const cols = level === 1 ? 10 : 12;
  const gap = 10, width = level === 1 ? 78 : 65, height = 22;
  const left = (W - (cols * width + (cols - 1) * gap)) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      bricks.push({ x: left + c * (width + gap), y: 57 + r * (height + 10), w: width, h: height, color: colors[r], alive: true });
    }
  }
}
function resetServe() {
  paddle.x = (W - paddle.width) / 2;
  ball.x = paddle.x + paddle.width / 2;
  ball.y = paddle.y - ball.radius - 2;
  const speed = speedForLevel();
  ball.vx = speed * .58;
  ball.vy = -Math.sqrt(speed * speed - ball.vx * ball.vx);
  mouseX = null;
  state = 'serve';
  updateHud();
}
function newGame() {
  score = 0; lives = 3; level = 1; particles = [];
  buildBricks(); resetServe();
}
function serve() {
  if (state === 'ready') newGame();
  if (state === 'serve') { state = 'playing'; updateHud(); }
}
function togglePause() {
  if (state === 'paused') state = previousState;
  else if (state === 'playing' || state === 'serve') { previousState = state; state = 'paused'; }
  updateHud();
}
function addBurst(brick) {
  for (let i = 0; i < 9; i++) {
    const angle = i * Math.PI * 2 / 9;
    particles.push({ x: brick.x + brick.w / 2, y: brick.y + brick.h / 2, vx: Math.cos(angle) * (65 + i * 8), vy: Math.sin(angle) * (65 + i * 8), life: .35, color: brick.color });
  }
}
function circleRectHit(rect) {
  const nearestX = clamp(ball.x, rect.x, rect.x + rect.w);
  const nearestY = clamp(ball.y, rect.y, rect.y + rect.h);
  const dx = ball.x - nearestX, dy = ball.y - nearestY;
  return dx * dx + dy * dy <= ball.radius * ball.radius;
}
function brickCollision(brick, oldX, oldY) {
  if (!circleRectHit(brick)) return false;
  brick.alive = false;
  score += 10;
  scoreText.textContent = `Score: ${score}`;
  addBurst(brick);
  sound('brick');
  const wasLeft = oldX + ball.radius <= brick.x;
  const wasRight = oldX - ball.radius >= brick.x + brick.w;
  const wasAbove = oldY + ball.radius <= brick.y;
  const wasBelow = oldY - ball.radius >= brick.y + brick.h;
  if ((wasLeft || wasRight) && !(wasAbove || wasBelow)) {
    ball.vx *= -1;
    ball.x = wasLeft ? brick.x - ball.radius - .1 : brick.x + brick.w + ball.radius + .1;
  } else if (wasAbove || wasBelow) {
    ball.vy *= -1;
    ball.y = wasAbove ? brick.y - ball.radius - .1 : brick.y + brick.h + ball.radius + .1;
  } else {
    // Corner/overlap fallback: reflect across the shallower penetration axis.
    const px = Math.min(Math.abs(ball.x + ball.radius - brick.x), Math.abs(brick.x + brick.w + ball.radius - ball.x));
    const py = Math.min(Math.abs(ball.y + ball.radius - brick.y), Math.abs(brick.y + brick.h + ball.radius - ball.y));
    if (px < py) ball.vx *= -1; else ball.vy *= -1;
  }
  return true;
}
function advanceBall(dt) {
  // Substeps prevent the ball tunnelling through narrow bricks or the paddle.
  const steps = Math.max(1, Math.ceil(Math.hypot(ball.vx, ball.vy) * dt / (ball.radius * .75)));
  const step = dt / steps;
  for (let i = 0; i < steps && state === 'playing'; i++) {
    const oldX = ball.x, oldY = ball.y;
    ball.x += ball.vx * step; ball.y += ball.vy * step;
    if (ball.x - ball.radius < 0) { ball.x = ball.radius; ball.vx = Math.abs(ball.vx); }
    if (ball.x + ball.radius > W) { ball.x = W - ball.radius; ball.vx = -Math.abs(ball.vx); }
    if (ball.y - ball.radius < 0) { ball.y = ball.radius; ball.vy = Math.abs(ball.vy); }
    if (ball.vy > 0 && oldY + ball.radius <= paddle.y && circleRectHit({ x: paddle.x, y: paddle.y, w: paddle.width, h: paddle.height })) {
      ball.y = paddle.y - ball.radius - .1;
      const offset = clamp((ball.x - (paddle.x + paddle.width / 2)) / (paddle.width / 2), -1, 1);
      const speed = clamp(Math.hypot(ball.vx, ball.vy) + 2, speedForLevel(), maxSpeed());
      const angle = offset * Math.PI * .38;
      ball.vx = speed * Math.sin(angle);
      ball.vy = -speed * Math.cos(angle);
      sound('paddle');
    }
    for (const brick of bricks) {
      if (brick.alive && brickCollision(brick, oldX, oldY)) break; // One hit per substep.
    }
    if (bricks.every(b => !b.alive)) {
      if (level === 1) { level = 2; particles = []; buildBricks(); resetServe(); }
      else { state = 'won'; updateHud(); }
      break;
    }
    if (ball.y - ball.radius > H) {
      lives--;
      sound('loss');
      if (lives === 0) { state = 'lost'; updateHud(); }
      else resetServe();
      break;
    }
  }
}
function update(dt) {
  if (state !== 'playing' && state !== 'serve') return;
  if (keys.left) paddle.x -= paddle.speed * dt;
  if (keys.right) paddle.x += paddle.speed * dt;
  if (!keys.left && !keys.right && mouseX !== null) paddle.x = mouseX - paddle.width / 2;
  paddle.x = clamp(paddle.x, 0, W - paddle.width);
  if (state === 'serve') { ball.x = paddle.x + paddle.width / 2; ball.y = paddle.y - ball.radius - 2; }
  else advanceBall(dt);
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  particles = particles.filter(p => p.life > 0);
}
function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#142640'; ctx.fillRect(0, 0, W, H);
  for (const brick of bricks) {
    if (!brick.alive) continue;
    ctx.fillStyle = brick.color; ctx.fillRect(brick.x, brick.y, brick.w, brick.h);
    ctx.fillStyle = '#ffffff33'; ctx.fillRect(brick.x + 3, brick.y + 3, brick.w - 6, 4);
  }
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life / .35, 0, 1);
    ctx.fillStyle = p.color; ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#5de0c3';
  ctx.beginPath(); ctx.roundRect(paddle.x, paddle.y, paddle.width, paddle.height, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2); ctx.fill();
  if (state !== 'playing') {
    const title = { ready: 'READY?', serve: `LEVEL ${level} - READY?`, paused: 'PAUSED', lost: 'GAME OVER', won: 'YOU WIN!' }[state];
    const subtitle = state === 'lost' || state === 'won' ? `Final score: ${score}  |  Click Play Again` : state === 'paused' ? 'Press Space or Resume' : 'Click Start / press Space to serve';
    ctx.fillStyle = '#07152bce'; ctx.fillRect(0, H / 2 - 60, W, 120);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = 'bold 34px Arial';
    ctx.fillText(title, W / 2, H / 2 - 10);
    ctx.font = '19px Arial'; ctx.fillText(subtitle, W / 2, H / 2 + 28);
  }
}
function frame(time) {
  const dt = Math.min((time - lastTime) / 1000 || 0, .025);
  lastTime = time;
  update(dt); draw(); requestAnimationFrame(frame);
}
startButton.addEventListener('click', () => { unlockAudio(); newGame(); serve(); });
pauseButton.addEventListener('click', () => { unlockAudio(); togglePause(); });
muteButton.addEventListener('click', () => {
  muted = !muted;
  muteButton.textContent = muted ? 'Unmute Sound' : 'Mute Sound';
  muteButton.setAttribute('aria-pressed', String(muted));
  if (!muted) unlockAudio();
});
canvas.addEventListener('mousemove', event => {
  const rect = canvas.getBoundingClientRect();
  mouseX = (event.clientX - rect.left) * W / rect.width;
});
window.addEventListener('keydown', event => {
  if (['ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  if (event.code === 'ArrowLeft') { keys.left = true; mouseX = null; }
  if (event.code === 'ArrowRight') { keys.right = true; mouseX = null; }
  if (event.repeat) return;
  if (event.code === 'Space') {
    unlockAudio();
    if (state === 'paused' || state === 'playing') togglePause();
    else if (state === 'lost' || state === 'won') { newGame(); serve(); }
    else serve();
  }
  if (event.code === 'KeyP') { unlockAudio(); togglePause(); }
});
window.addEventListener('keyup', event => {
  if (event.code === 'ArrowLeft') keys.left = false;
  if (event.code === 'ArrowRight') keys.right = false;
});
window.addEventListener('blur', () => { keys.left = false; keys.right = false; });
buildBricks(); updateHud(); requestAnimationFrame(frame);
