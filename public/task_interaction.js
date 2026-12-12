import { taskPresentation, drawTaskObject } from './task_visuals.js';
const attempts = new Map();
const points = [[0.15, 0.65], [0.38, 0.3], [0.64, 0.65], [0.85, 0.3]];

export function mountInteraction(root, { challenge, procedureType, reducedMotion, paused, blockedReason, error, onComplete, onRestart }) {
  if (!root) return;
  const key = challenge.token;
  if (!attempts.has(key)) attempts.set(key, { progress: 0, count: 0, order: [], x: 0.15, y: 0.5, sent: false });
  if (attempts.size > 30) attempts.delete(attempts.keys().next().value);
  const attempt = attempts.get(key);
  let pressed = false;
  let previousTime = performance.now();
  attempt.elapsed ??= 0;
  let feedbackNotice = null;
  root.replaceChildren();
  const instruction = document.createElement('p');
  instruction.textContent = challenge.instruction;
  const presentation = taskPresentation(procedureType, challenge.action, challenge.payload);
  if (presentation.instruction) instruction.textContent = presentation.instruction;
  const objectName = document.createElement('strong');
  objectName.className = 'interaction-object'; objectName.textContent = presentation.title;
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 400;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-disabled', String(paused));
  canvas.setAttribute('aria-label', `${presentation.title}. ${instruction.textContent}`);
  const progress = document.createElement('progress');
  progress.max = 1;
  progress.setAttribute('aria-label', 'Current interaction progress');
  const feedback = document.createElement('p');
  feedback.className = 'interaction-feedback';
  feedback.setAttribute('role', 'status');
  feedback.textContent = error ? `${error} Restart the interaction when ready.` : attempt.sent ? 'Recording the completed step…' : paused ? blockedReason : `${Math.round(attempt.progress * 100)}% complete`;
  const restart = document.createElement('button');
  restart.textContent = 'Restart interaction';
  restart.className = 'work-back';
  restart.disabled = paused;
  restart.onclick = onRestart;
  root.append(objectName, instruction, canvas, progress, feedback, restart);
  const c = canvas.getContext('2d');
  c.scale(2,2);

  function notice(text) {
    feedbackNotice = { text, until: performance.now() + Math.max(1800, 350 + text.split(/\s+/).length * 220) };
    feedback.textContent = text;
  }

  function finish(values) {
    if (attempt.sent || paused) return;
    attempt.sent = true;
    feedback.textContent = 'Recording the completed step…';
    onComplete({ token: challenge.token, values });
  }

  function target() {
    return [0.5 + (reducedMotion ? 0 : Math.sin(attempt.elapsed * 1.2) * 0.08), 0.5];
  }

  function release() {
    const wasPressed = pressed;
    pressed = false;
    if (challenge.mode === 'hold') {
      if (attempt.progress >= 0.7 && attempt.progress <= 0.9) finish([attempt.progress]);
      else if (!attempt.sent) {
        attempt.progress = 0;
        notice('Release in the highlighted band. Try again when ready.');
      }
    }
    if (wasPressed && challenge.mode === 'drag' && Math.abs(attempt.x - 0.8) <= 0.1 && Math.abs(attempt.y - 0.5) <= 0.15) attempt.progress = 1;
  }

  function select(number) {
    if (attempt.sent || paused) return;
    const next = attempt.order.length + 1;
    if (number === next) { attempt.order.push(number); feedbackNotice = null; }
    else { attempt.order = []; notice('Follow the highlighted point first.'); }
    attempt.progress = attempt.order.length / 4;
  }

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    attempt.x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    attempt.y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    if (challenge.mode === 'trace' && pressed) {
      const point = points[attempt.order.length];
      if (point && Math.hypot((attempt.x - point[0]) / Math.max(0.1, 22 / rect.width), (attempt.y - point[1]) / Math.max(0.1, 22 / rect.height)) < 1) select(attempt.order.length + 1);
    }
  }

  canvas.onpointerdown = event => {
    if (paused || attempt.sent) return;
    event.preventDefault();
    if (challenge.mode === 'drag') {
      const rect = canvas.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      if (Math.hypot((x - attempt.x) / Math.max(0.12, 24 / rect.width), (y - attempt.y) / Math.max(0.12, 24 / rect.height)) > 1) {
        notice('Grab the bright marker first, then drag it to the highlighted stop.');
        return;
      }
    }
    canvas.focus({ preventScroll: true });
    feedbackNotice = null;
    canvas.setPointerCapture(event.pointerId);
    pressed = true;
    updatePointer(event);
    if (challenge.mode === 'repeat') { attempt.count++; attempt.progress = Math.min(1, attempt.count / 8); }
    if (challenge.mode === 'sequence') {
      const number = Math.round((attempt.x - 0.15) / (0.7 / 3)) + 1;
      const rect = canvas.getBoundingClientRect();
      if (Math.abs(attempt.x - (0.15 + (number - 1) * 0.7 / 3)) < Math.max(0.08, 22 / rect.width) && Math.abs(attempt.y - 0.5) < Math.max(0.18, 22 / rect.height)) select(number);
      else notice('Click the highlighted catch.');
    }
  };
  canvas.onpointermove = event => { if (pressed || challenge.mode === 'steady') updatePointer(event); };
  canvas.onpointerup = release;
  canvas.onpointercancel = () => { pressed = false; };
  canvas.onblur = () => { pressed = false; };
  canvas.onkeydown = event => {
    if (paused || attempt.sent) return;
    if ([' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '1', '2', '3', '4'].includes(event.key)) event.preventDefault();
    if (['ArrowLeft', 'ArrowRight'].includes(event.key)) attempt.x = Math.max(0, Math.min(1, attempt.x + (event.key === 'ArrowLeft' ? -0.04 : 0.04)));
    if (['ArrowUp', 'ArrowDown'].includes(event.key)) attempt.y = Math.max(0, Math.min(1, attempt.y + (event.key === 'ArrowUp' ? -0.04 : 0.04)));
    if (/^[1-4]$/.test(event.key) && ['trace', 'sequence'].includes(challenge.mode) && !event.repeat) select(Number(event.key));
    if ([' ', 'Enter'].includes(event.key)) {
      feedbackNotice = null;
      pressed = true;
      if (challenge.mode === 'repeat' && !event.repeat) { attempt.count++; attempt.progress = Math.min(1, attempt.count / 8); }
      if (challenge.mode === 'drag' && Math.hypot(attempt.x - 0.8, attempt.y - 0.5) <= 0.1) attempt.progress = 1;
    }
  };
  canvas.onkeyup = event => { if ([' ', 'Enter'].includes(event.key)) release(); };

  function dot(x, y, color, radius = 15) {
    c.beginPath(); c.arc(x * 600, y * 200, radius, 0, Math.PI * 2); c.fillStyle = color; c.fill();
  }

  function draw(time) {
    if (!root.isConnected) return;
    const dt = Math.min(0.08, (time - previousTime) / 1000);
    previousTime = time;
    if (!paused && !attempt.sent) attempt.elapsed += dt;
    c.clearRect(0, 0, 600, 200);
    drawTaskObject(c, presentation, attempt.progress);
    if (challenge.mode === 'hold') {
      c.fillStyle = '#91c9b34d'; c.fillRect(420, 65, 120, 50);
      if (pressed && !paused && !attempt.sent) attempt.progress = Math.min(1, attempt.progress + dt / (challenge.seconds / 0.7));
      c.fillStyle = '#b9ddd8'; c.fillRect(0, 80, attempt.progress * 600, 20);
      if (attempt.progress >= 1 && !attempt.sent) { pressed = false; attempt.progress = 0; notice('The guide filled past the band. Try again.'); }
    } else if (challenge.mode === 'drag') {
      dot(0.8, 0.5, '#79bfa54d', 30);
      c.strokeStyle = '#b9ddd866'; c.beginPath(); c.moveTo(40, 100); c.lineTo(attempt.x * 600, attempt.y * 200); c.stroke();
      dot(attempt.x, attempt.y, '#b9ddd8');
      if (attempt.progress === 1 && attempt.elapsed >= challenge.seconds) finish([attempt.x, attempt.y]);
    } else if (challenge.mode === 'steady') {
      const [x, y] = target();
      dot(x, y, '#79bfa555', 35);
      dot(attempt.x, attempt.y, '#cbe7e1', 9);
      if (pressed && !paused && !attempt.sent) {
        const inside = Math.hypot((attempt.x - x) * 3, attempt.y - y) <= 0.17;
        attempt.progress = inside ? Math.min(1, attempt.progress + dt / challenge.seconds) : Math.max(0, attempt.progress - dt * 0.4);
      }
      if (attempt.progress === 1) finish([1]);
    } else if (['trace', 'sequence'].includes(challenge.mode)) {
      for (let i = 0; i < 4; i++) {
        const [x, y] = challenge.mode === 'trace' ? points[i] : [0.15 + i * 0.7 / 3, 0.5];
        dot(x, y, i < attempt.order.length ? '#7db7a2' : i === attempt.order.length ? '#dce8bd' : '#6a879055', 22);
        c.fillStyle = '#07151e'; c.font = 'bold 36px system-ui'; c.textAlign = 'center'; c.fillText(String(i + 1), x * 600, y * 200 + 12);
      }
      if (attempt.progress === 1 && attempt.elapsed >= challenge.seconds) finish([...attempt.order]);
    } else {
      for (let i = 0; i < 8; i++) dot(0.1 + i * 0.8 / 7, 0.5, i < attempt.count ? '#aed6bf' : '#58798166', 9);
      if (attempt.count >= 8 && attempt.elapsed >= challenge.seconds) finish([attempt.count]);
    }
    progress.value = attempt.progress;
    const percent = Math.round(attempt.progress * 100);
    const message = attempt.sent ? 'Recording the completed step…' : error ? `${error} Restart the interaction when ready.` : paused ? blockedReason :
      feedbackNotice && time < feedbackNotice.until ? feedbackNotice.text : `${percent}% complete`;
    if (feedback.textContent !== message) {
      feedback.setAttribute('aria-live', /^\d+% complete$/.test(message) ? 'off' : 'polite');
      feedback.textContent = message;
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
  canvas.focus({ preventScroll: true });
}
