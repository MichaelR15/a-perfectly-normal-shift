import { MediaDirector } from './media_director.js';
import { CorpulsWaveformRenderer } from './monitor_canvas.js';
import { renderV07aWorkspace, clearV07aWorkspace } from './procedures_ui.js';
import { captionDurationMs } from './dialogue_timing.mjs';
import { SceneStage } from './scene_stage.js';
import { resolveSceneAsset } from './scene_media.mjs';
import { buildSettingsMenu } from './settings_ui.js';
import { acceptFullState, acceptTelemetry } from './state_sync.mjs';
import { RequestTransport } from './request_transport.mjs';

const app = document.querySelector('#app');
const toast = document.querySelector('#toast');

const director = new MediaDirector({
  imgFront: document.querySelector('#scene-image'),
  imgBack: document.querySelector('#scene-image-back'),
  videoEl: document.querySelector('#scene-video'),
  missingEl: document.querySelector('#missing'),
  missingTitleEl: document.querySelector('#missing-title'),
  cutawayEl: document.querySelector('#cutaway')
});
window.__apnsDirector = director;

const waveforms = new CorpulsWaveformRenderer();
const sceneStage = new SceneStage(document.getElementById('world'));

const AUTH_KEY = 'shift_auth_v04';
let auth = null;
let requestStorage;
try { requestStorage = sessionStorage; } catch {}
const transport = new RequestTransport({ storage: requestStorage });
try {
  auth = JSON.parse(sessionStorage.getItem(AUTH_KEY) || sessionStorage.getItem('shift_auth_v03') || 'null');
} catch {}

let state = null;
let assets = {};
let busy = false;
let launchReady = false;
let noticedMigrationSession = null;
let polling = false;
let epoch = 0;
let sceneKey = '';
let lineIndex = 0;
let lineTimer = null;
let menuOpen = false;
let transcriptOpen = false;
let clinicalOpen = false;
let surface = null;
let procedureId = null;
let clinicalTab = 'actions';
let treatmentOpen = false;
let corpulsExpanded = false;
let fit = false;
let screen = '';
let toastTimer = null;
let actionError = '';
let restoreFocus = null;
let measuredBottom = null;
let historyReturn = null;
let endingSession = null;
let endingPanel = 'landing';
let observedActionSeq = null;
let shiftHistory = { key: null, data: null, pending: false, error: '' };
const layoutObserver = new ResizeObserver(entries => {
  for (const entry of entries) document.documentElement.style.setProperty('--caption-height', `${Math.ceil(entry.target.getBoundingClientRect().height)}px`);
});

// SSE stream state
let streamAbort = null;
let presenceAbort = null;
let streamConnected = false;
let reconnectTimer = null;

const signatures = new Map();
const scrollContexts = new Map();

// V0.5 staged dialogue reveal queue (tracked by history index so SSE re-renders never replay)
const reveal = { convId: undefined, shown: 0, timer: null, shownAt: 0, initialised: false, pausedAt: null, manualReady: false, length: 0 };
let monitorTab = 'monitor';
const audioWatch = {
  sceneId: null,
  pending: false,
  partnerPending: false,
  nibp: false,
  alarmLevel: '',
  interventions: -1,
  interventionsInitialised: false,
  seenInterventions: new Set()
};

function showSurface(next, taskId = null, restoredMonitorTab = null) {
  const previous = surface;
  if (next === 'transcript' && previous && previous !== next) historyReturn = {
    surface: previous, procedureId, monitorTab,
    scroll: activeSurface()?.querySelector('.surface-body,.v07a-drawer-body')?.scrollTop ?? 0
  };
  if (!next) historyReturn = null;
  if (next && !previous) restoreFocus = document.activeElement;
  if (next === 'monitor' && previous !== next) monitorTab = restoredMonitorTab ?? 'monitor';
  surface = next;
  procedureId = taskId;
  clinicalOpen = next === 'actions' || next === 'record';
  clinicalTab = next === 'record' ? 'record' : 'actions';
  corpulsExpanded = next === 'monitor';
  treatmentOpen = next === 'observation-plan';
  transcriptOpen = next === 'transcript';
  menuOpen = next === 'menu';
  render();
  if (next === 'monitor' && previous !== next && !restoredMonitorTab) document.querySelector('#corpuls-root .surface-body')?.scrollTo(0, 0);
  if (!next) {
    (restoreFocus?.isConnected ? restoreFocus : document.querySelector('.work-launch'))?.focus({ preventScroll: true });
  }
  if (next && previous !== next) {
    const containers = { actions: 'clinical-drawer', record: 'clinical-drawer', monitor: 'corpuls-root', 'observation-plan': 'treatment-root', transcript: 'transcript', menu: 'menu' };
    const root = document.getElementById(containers[next]);
    root?.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }
}

function returnFromHistory() {
  const previous = historyReturn;
  historyReturn = null;
  showSurface(previous?.surface ?? null, previous?.procedureId ?? null, previous?.monitorTab ?? null);
  if (previous) activeSurface()?.querySelector('.surface-body,.v07a-drawer-body')?.scrollTo(0, previous.scroll);
}

async function startOrOpenProcedure(type) {
  if (!state || busy) return;
  const existing = state.procedures?.active?.find(instance => instance.type === type && ['in_progress', 'interrupted'].includes(instance.status));
  if (existing) return showSurface('procedures', existing.instanceId);
  const scene = state.scene?.id;
  await perform('procedure', { op: 'start', procedureType: type, interactive: true });
  if (actionError || state.scene?.id !== scene) return;
  const started = state.procedures?.active?.find(instance => instance.type === type);
  showSurface('procedures', started?.instanceId ?? type);
}

function syncReveal(s) {
  const hist = s.conv?.history || [];
  const id = s.conv?.id ?? null;
  let restoredPosition = false;
  if (id !== reveal.convId) {
    reveal.convId = id;
    // On first page load / reconnect show existing history instantly; new conversations stage from the start
    reveal.shown = reveal.initialised ? 0 : hist.length;
    reveal.shownAt = performance.now();
    clearTimeout(reveal.timer);
    reveal.timer = null;
    reveal.manualReady = false;
    reveal.pausedAt = null;
    if (!reveal.initialised) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(`caption-position-${s.id}-${s.role}`));
        if (saved?.conversation === id && saved.shown > 0 && saved.shown <= hist.length) {
          reveal.shown = saved.shown;
          reveal.shownAt = performance.now() - (saved.elapsed || 0);
          reveal.manualReady = Boolean(saved.manualReady);
          restoredPosition = true;
        }
      } catch {}
    }
  }
  reveal.initialised = true;
  if (hist.length !== reveal.length) {
    reveal.length = hist.length;
    if (!restoredPosition) reveal.manualReady = false;
  }
  const paused = s.paused || !s.partnerOnline;
  if (paused) {
    reveal.pausedAt ??= performance.now();
    clearTimeout(reveal.timer);
    reveal.timer = null;
    return reveal.shown >= hist.length && (director.prefs.readingSpeed === 'manual' ? reveal.manualReady : !hist.length || reveal.pausedAt - reveal.shownAt >= captionDurationMs(hist.at(-1), director.prefs.subtitles, director.prefs.readingSpeed));
  }
  if (reveal.pausedAt !== null) {
    reveal.shownAt += performance.now() - reveal.pausedAt;
    reveal.pausedAt = null;
  }
  if (reveal.shown > hist.length) reveal.shown = hist.length;
  if (!reveal.shown && hist.length) {
    reveal.shown = 1;
    reveal.shownAt = performance.now();
    reveal.manualReady = false;
  }
  const manual = director.prefs.readingSpeed === 'manual';
  if (manual) return reveal.shown >= hist.length && reveal.manualReady;
  // Alarms take priority over queued conversation. The transcript retains prior beats.
  if (hist.at(-1)?.kind === 'interrupt' && reveal.shown < hist.length) {
    clearTimeout(reveal.timer);
    reveal.timer = null;
    reveal.shown = hist.length;
    reveal.shownAt = performance.now();
  }
  if (reveal.shown < hist.length && !reveal.timer) {
    const visible = hist[reveal.shown - 1];
    const delay = Math.max(0, captionDurationMs(visible, director.prefs.subtitles, director.prefs.readingSpeed) - (performance.now() - reveal.shownAt));
    reveal.timer = setTimeout(() => {
      reveal.timer = null;
      reveal.shown = Math.min(reveal.shown + 1, (state?.conv?.history || []).length);
      reveal.shownAt = performance.now();
      director.playCue('message');
      render();
    }, delay);
  }
  if (reveal.shown < hist.length) return false;
  const remaining = captionDurationMs(hist.at(-1), director.prefs.subtitles, director.prefs.readingSpeed) - (performance.now() - reveal.shownAt);
  if (hist.length && s.turn && remaining > 0) {
    if (!reveal.timer) {
      reveal.timer = setTimeout(() => {
        reveal.timer = null;
        render();
      }, remaining);
    }
    return false;
  }
  return true;
}

async function skipReveal() {
  clearTimeout(reveal.timer);
  reveal.timer = null;
  const history = state?.conv?.history || [];
  if (director.prefs.readingSpeed === 'manual') {
    if (reveal.shown < history.length) {
      reveal.shown++;
      reveal.shownAt = performance.now();
    } else {
      const conversation = state.conv.id;
      await perform('caption_ack', { conversation, seq: history.length });
      if (!actionError && state.conv?.id === conversation) reveal.manualReady = true;
    }
    render();
    return;
  }
  reveal.shown = history.length;
  const last = state?.conv?.history?.at(-1);
  reveal.shownAt = performance.now() - captionDurationMs(last, director.prefs.subtitles, director.prefs.readingSpeed);
  render();
}

function detectAudioEvents(s) {
  const p = s.patient;
  const sceneId = s.scene?.id || null;
  if (audioWatch.sceneId && sceneId !== audioWatch.sceneId) director.playCue('transition');
  audioWatch.sceneId = sceneId;

  const list = p?.interventions || [];
  let newInterventionPlayed = false;
  if (!audioWatch.interventionsInitialised) {
    audioWatch.interventionsInitialised = true;
    for (let i = 0; i < list.length; i++) {
      const iv = list[i];
      audioWatch.seenInterventions.add(`${i}:${iv.at ?? ''}:${iv.agent ?? ''}:${iv.amount ?? ''}:${iv.route ?? ''}`);
    }
  } else {
    for (let i = 0; i < list.length; i++) {
      const iv = list[i];
      const key = `${i}:${iv.at ?? ''}:${iv.agent ?? ''}:${iv.amount ?? ''}:${iv.route ?? ''}`;
      if (!audioWatch.seenInterventions.has(key)) {
        audioWatch.seenInterventions.add(key);
        if (!newInterventionPlayed) {
          director.playCue('administered');
          newInterventionPlayed = true;
        }
      }
    }
  }

  const pend = Boolean(s.pending);
  const ppend = Boolean(s.partnerPending);
  if (!newInterventionPlayed && ((audioWatch.pending && !pend) || (audioWatch.partnerPending && !ppend))) {
    director.playCue('task_complete');
  }
  audioWatch.pending = pend;
  audioWatch.partnerPending = ppend;

  const nibp = Boolean(p?.equipment?.nibpCycle);
  if (nibp && !audioWatch.nibp) director.playCue('nibp_cuff');
  audioWatch.nibp = nibp;

  const alarms = p?.alarms || [];
  const level = alarms.some(a => a.level === 'critical') ? 'critical' : alarms.length ? 'medium' : '';
  if (level && level !== audioWatch.alarmLevel && !p?.equipment?.alarmPaused) {
    director.playCue(level === 'critical' ? 'alarm_critical' : 'alarm_medium');
  }
  audioWatch.alarmLevel = level;
  audioWatch.interventions = list.length;
}

const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};

function keyed(node, key) {
  node.dataset.focus = key;
  return node;
}

function btn(text, fn, disabled = false, cls = '') {
  const b = el('button', text, cls);
  b.type = 'button';
  b.disabled = disabled;
  b.onclick = fn;
  return b;
}

function notify(text) {
  toast.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.textContent = '';
  }, 4200);
}

async function api(route, data, override) {
  return transport.send(route, data, override || auth, { role: state?.role || null });
}

async function recoverPendingRequest() {
  const pending = transport.pending();
  if (!pending) return false;
  const changesAuth = ['create','join','replay','follow-replay'].includes(pending.route);
  if (pending.sessionId === auth?.id && !['create','join'].includes(pending.route) && !state) await refreshState();
  if (!['create','join'].includes(pending.route) && (pending.sessionId !== auth?.id || pending.role !== state?.role)) {
    transport.clearPending();
    return false;
  }
  const requestAuth = ['create','join'].includes(pending.route) ? { id: pending.sessionId } : auth;
  const response = await transport.send(pending.route, pending.data, requestAuth, { requestId: pending.requestId, role: pending.role });
  if (changesAuth) { save(response); await refreshState(); }
  else state = acceptFullState(state, response, auth?.id);
  return true;
}

async function confirmPendingBeforeAction() {
  if (!transport.pending()) return false;
  busy = true; render();
  try {
    const recovered = await recoverPendingRequest();
    if (recovered) notify('Last action confirmed. Review the current step before choosing again.');
  } catch (error) { notify(error.message); }
  finally { busy = false; render(); }
  return true;
}

async function loadShiftHistory(s) {
  const key = `${s.id}:${s.historyCursor?.transcript ?? s.transcript?.at(-1)?.seq ?? 0}:${s.historyCursor?.journal ?? s.journal?.at(-1)?.seq ?? s.actionRev}`;
  if (shiftHistory.session !== s.id) shiftHistory = { session: s.id, key: null, data: null, pending: false, error: '' };
  if (shiftHistory.key === key || Date.now() < (shiftHistory.retryAt || 0)) return;
  const requestAuth = auth;
  const request = { session: s.id, key, data: shiftHistory.data, pending: true, error: '' };
  shiftHistory = request;
  try {
    const cursor = request.data?.cursor || {};
    const data = await api(`history?transcriptAfter=${cursor.transcript || 0}&journalAfter=${cursor.journal || 0}`, undefined, requestAuth);
    if (auth === requestAuth && shiftHistory === request) request.data = {
      ...data,
      transcript: [...(request.data?.transcript || []), ...data.transcript],
      journal: [...(request.data?.journal || []), ...data.journal]
    };
  } catch (error) {
    if (auth === requestAuth && shiftHistory === request) {
      request.error = error.message;
      request.key = null;
      request.retryAt = Date.now() + 3000;
    }
  }
  finally {
    if (auth !== requestAuth || shiftHistory !== request) return;
    request.pending = false;
    signatures.delete('transcript');
    if (surface === 'transcript' && state?.id === s.id) render();
  }
}

function save(a) {
  if (auth?.id !== a.id || auth?.token !== a.token) {
    state = null;
    shiftHistory = { key: null, data: null, pending: false, error: '' };
  }
  auth = a;
  epoch++;
  try { sessionStorage.setItem(AUTH_KEY, JSON.stringify(a)); }
  catch { notify('Browser storage is unavailable. Keep this tab open to retain access to this shift.'); }
  transport.clearPending();
  sendHeartbeat();
  connectStream();
}

async function sendHeartbeat() {
  if (!auth?.id || !auth?.token) return;
  const requestAuth=auth;
  if(presenceAbort)presenceAbort.abort();
  const controller=new AbortController();presenceAbort=controller;
  const timeout=setTimeout(()=>controller.abort(),5000);
  try {
    await fetch('/api/presence?id='+encodeURIComponent(requestAuth.id),{
      method:'POST',headers:{Authorization:'Bearer '+requestAuth.token,'Content-Type':'application/json'},
      body:JSON.stringify({clientId:transport.client.id}),signal:controller.signal
    });
  } catch {} // State polling/stream recovery supplies visible connection status.
  finally { clearTimeout(timeout);if(presenceAbort===controller)presenceAbort=null; }
}

function disconnectStream() {
  clearTimeout(reconnectTimer);
  streamConnected = false;
  if (streamAbort) {
    try {
      streamAbort.abort();
    } catch {}
    streamAbort = null;
  }
}

async function connectStream() {
  disconnectStream();
  if (!auth?.id || !auth?.token) return;

  const myAuth = auth;
  const controller = new AbortController();
  streamAbort = controller;

  try {
    const res = await fetch('/api/stream?id=' + encodeURIComponent(myAuth.id), {
      headers: { Authorization: 'Bearer ' + myAuth.token },
      signal: controller.signal
    });
    if (!res.ok || !res.body) throw Error('SSE stream unavailable');
    if (auth !== myAuth) return;

    streamConnected = true;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      if (buf.length > 2 * 1024 * 1024) throw Error('Stream frame exceeded its size limit');
      let sep;
      while ((sep = buf.indexOf('\n\n')) !== -1) {
        const frame = buf.slice(0, sep);
        buf = buf.slice(sep + 2);
        if (!frame || frame.startsWith(':')) continue;
        let evType = 'message';
        let dataStr = '';
        for (const line of frame.split('\n')) {
          if (line.startsWith('event: ')) evType = line.slice(7).trim();
          else if (line.startsWith('data: ')) dataStr += line.slice(6);
        }
        if (!dataStr || auth !== myAuth) continue;
        const payload = JSON.parse(dataStr);
        if (evType === 'state') {
          const next = acceptFullState(state, payload, myAuth.id);
          if (next !== state) {
            state = next;
            render();
          }
        } else if (evType === 'telemetry') {
          applyTelemetryFrame(payload);
        }
      }
    }
  } catch {
    // Expected on abort or transient network reset; fallback poll & reconnect cover seamlessly
  } finally {
    if (streamAbort === controller) {
      streamConnected = false;
      streamAbort = null;
      if (auth === myAuth) {
        reconnectTimer = setTimeout(() => connectStream(), 1600);
      }
    }
  }
}

function applyTelemetryFrame(tv) {
  const next = acceptTelemetry(state, tv, auth?.id);
  if (next === state) return;
  const pausedChanged = state.paused !== tv.paused || state.partnerOnline !== tv.partnerOnline;
  state = next;

  waveforms.updateParams(state.patient?.waveform || null, Boolean(state.paused || !state.partnerOnline));
  syncTelemetryDomInPlace(state);
  syncActivity();
  if (pausedChanged) render();
}

function region(id, signature, build) {
  const node = document.getElementById(id);
  if (!node || signatures.get(id) === signature) return;
  signatures.set(id, signature);

  const focused = document.activeElement;
  const focusKey = node.contains(focused) ? focused?.dataset?.focus : undefined;
  const scroll = node.scrollTop;
  const bodyScroll = node.querySelector('.surface-body')?.scrollTop;
  const context = [state?.id, state?.scene?.id, id === 'clinical-drawer' ? clinicalTab : id === 'corpuls-root' ? monitorTab : ''].join('|');
  const sameContext = scrollContexts.get(id) === context;
  scrollContexts.set(id, context);

  node.replaceChildren(...build());
  node.scrollTop = scroll;
  if (sameContext && bodyScroll !== undefined) {
    const body = node.querySelector('.surface-body');
    if (body) body.scrollTop = bodyScroll;
  }

  if (focusKey) {
    const target = [...node.querySelectorAll('[data-focus]')].find(e => e.dataset.focus === focusKey);
    if (target && !target.disabled) {
      target.focus({ preventScroll: true });
    }
  }
}

async function perform(type, extra = {}) {
  if (busy || !state) return;
  if (await confirmPendingBeforeAction() || busy) return;
  busy = true;
  actionError = '';
  epoch++;
  const requestAuth = auth;
  render();
  try {
    if (type === 'reply' || type === 'choose' || type === 'ready') {
      director.playCue('dialogue');
    }
    const response = await api('action', { type, scene: state.scene?.id, ...extra }, requestAuth);
    if (auth === requestAuth) state = acceptFullState(state, response, requestAuth.id);
  } catch (e) {
    if (auth === requestAuth) {
      actionError = e.message;
      notify(e.message);
    }
  } finally {
    busy = false;
    render();
  }
}

function scheduleAutoLine(x) {
  clearTimeout(lineTimer);
  if (!x || x.multiNode || x.dialogue.length <= 1 || state?.beat?.length || state?.paused) return;
  if (lineIndex >= x.dialogue.length - 1) return;
  lineTimer = setTimeout(() => {
    if (state?.scene?.id === x.id && !state.beat?.length && lineIndex < x.dialogue.length - 1) {
      lineIndex++;
      render();
    }
  }, director.readingDelayMs());
}

function shell() {
  if (screen === 'play') return;
  screen = 'play';
  signatures.clear();
  app.replaceChildren();

  const progress = el('div', undefined, 'progress');
  progress.id = 'progress';
  progress.append(el('span'));
  app.append(progress);

  for (const [id, cls] of [
    ['hud', 'hud'],
    ['clinical', 'clinical'],
    ['treatment-root', 'treatment-root'],
    ['corpuls-root', ''],
    ['bottom', 'bottom'],
    ['work-caption', 'work-caption'],
    ['menu', 'menu'],
    ['transcript', 'transcript'],
    ['lobby-root', '']
  ]) {
    const n = el('div', undefined, cls);
    n.id = id;
    app.append(n);
  }

  const cl = document.getElementById('clinical');
  const live = el('div');
  live.id = 'clinical-live';
  const drawer = el('div');
  drawer.id = 'clinical-drawer';
  drawer.className = 'care-sheet';
  cl.append(live);
  app.append(drawer);
  const activity = el('aside', undefined, 'scene-activity');
  activity.id = 'scene-activity';
  activity.setAttribute('aria-live', 'polite');
  app.append(activity);
}

function syncActivity() {
  const root = document.getElementById('scene-activity');
  if (!root || !state) return;
  const s = state;
  if (s.saveNotice && noticedMigrationSession !== s.id) {
    noticedMigrationSession = s.id;
    notify(s.saveNotice);
  }
  root.replaceChildren();
  if (['menu', 'transcript'].includes(surface) && !actionError && !busy) {
    root.hidden = true;
    document.body.classList.remove('has-activity');
    return;
  }
  if (s.paused || !s.partnerOnline) {
    root.append(el('strong', s.paused ? 'Shift paused' : 'Waiting for connection'),
      el('span', s.paused ? 'Patient time and captions are paused.' : 'Patient time is paused. Your task will resume when both crew members are connected.', 'pause-explanation'));
    if (s.ownPause) root.append(btn('Resume shift', () => perform('pause', { value: false })));
  } else if (s.pending) {
    root.append(el('strong', s.pending.label), el('span', `${Math.ceil(s.pending.remaining)} seconds remaining`));
  } else if (s.partnerPending) {
    root.append(el('strong', `${s.partnerPending.actor} · ${s.partnerPending.label}`), el('span', `${Math.ceil(s.partnerPending.remaining)} seconds remaining`));
  }
  const request = s.procedures?.active.find(p => p.owner !== s.role && p.status === 'in_progress' &&
    (p.type === 'med_preparation' && p.steps.labelled && !p.steps.verified ||
      p.type === 'patient_movement' && (p.steps.prepared || p.steps.deployed) && !p.steps.partnerLifted));
  if (request && surface !== 'procedures') root.append(btn('Confirm with your partner', () => showSurface('procedures', request.instanceId)));
  if (actionError) root.append(el('strong', actionError, 'action-error'));
  if (busy) root.append(el('span', 'Saving action…'));
  root.hidden = !root.childElementCount;
  document.body.classList.toggle('has-activity', !root.hidden);
}

function activeSurface() {
  if (!state?.joined) return document.querySelector('.lobby');
  if (surface === 'monitor') return document.querySelector('#corpuls-root .corpuls-modal');
  const ids = { actions: 'clinical-drawer', record: 'clinical-drawer', monitor: 'corpuls-root', 'observation-plan': 'treatment-root', transcript: 'transcript', menu: 'menu' };
  return document.getElementById(ids[surface]) || document.querySelector('.v07a-drawer');
}

function syncSurface() {
  const modal = activeSurface();
  for (const id of ['hud', 'bottom', 'clinical-live', 'clinical-drawer', 'corpuls-root', 'treatment-root', 'transcript', 'menu', 'v07a-workspace']) {
    const node = document.getElementById(id);
    if (node) node.inert = Boolean(modal && node !== modal && !node.contains(modal));
  }
  if (modal) {
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    if (!modal.contains(document.activeElement) && !document.getElementById('work-caption')?.contains(document.activeElement)) modal.querySelector('button:not(:disabled), select:not(:disabled), input:not(:disabled)')?.focus({ preventScroll: true });
    for (const button of modal.querySelectorAll('button, select')) {
      if (busy && !button.disabled) {
        button.dataset.requestDisabled = 'true';
        button.disabled = true;
      } else if (!busy && button.dataset.requestDisabled) {
        button.disabled = false;
        delete button.dataset.requestDisabled;
      }
    }
  }
  const bottom = document.getElementById(surface && surface !== 'transcript' ? 'work-caption' : 'bottom');
  if (bottom) document.documentElement.style.setProperty('--caption-height', `${Math.ceil(bottom.getBoundingClientRect().height)}px`);
  if (bottom && bottom !== measuredBottom) {
    layoutObserver.disconnect();
    layoutObserver.observe(bottom);
    measuredBottom = bottom;
  }
  syncActivity();
  try {
    sessionStorage.setItem(`caption-position-${state.id}-${state.role}`, JSON.stringify({
      conversation: reveal.convId, shown: reveal.shown, manualReady: reveal.manualReady,
      elapsed: Math.max(0, (reveal.pausedAt ?? performance.now()) - reveal.shownAt)
    }));
  } catch {}
}

// Updates numerical vitals, cuff inflation progress, alarms, and timers IN-PLACE (0 DOM rebuilds, 0 focus loss!)
function syncTelemetryDomInPlace(s) {
  const x = s.scene;
  const p = s.patient;
  document.body.classList.toggle('has-clinical-alert', Boolean(p?.alarms?.length));
  for (const cue of document.querySelectorAll('.patient-cue')) if (cue.textContent !== p?.cues) cue.textContent = p?.cues || '';

  if (p) {
    const eq = p.equipment || {};
    const cuff = eq.nibpCycle;
    const topAlarm = p.alarms?.[0] || null;

    const clockEl = document.getElementById('cl-clock');
    if (clockEl) {
      const autoLabel = eq.autoNibpSeconds > 0 ? ` · Auto ${eq.autoNibpSeconds}s` : '';
      clockEl.textContent = `${s.clockSeconds}s${autoLabel}${s.paused || !s.partnerOnline ? ' · paused' : ''}`;
    }

    for (const alarmEl of [document.getElementById('cl-alarm-pill'), document.getElementById('cp-alarm-pill')].filter(Boolean)) {
      if (topAlarm) {
        alarmEl.hidden = false;
        alarmEl.textContent = eq.alarmPaused ? `Audio paused · ${topAlarm.text}` : topAlarm.text;
        alarmEl.className = `alarm-pill ${topAlarm.level}`;
      } else {
        alarmEl.hidden = true;
      }
    }

    const bpAgeEl = document.getElementById('cl-bp-age');
    if (bpAgeEl) {
      bpAgeEl.textContent = cuff
        ? `Cuff ${cuff.cuffPressure} mmHg…`
        : p.measurementAge !== null
          ? `NIBP ${p.measurementAge}s ago`
          : 'NIBP unmeasured';
    }

    const vHr = document.getElementById('cl-v-hr');
    if (vHr) vHr.textContent = p.hr !== null ? `${p.hr}` : 'OFF';
    const vSpo2 = document.getElementById('cl-v-spo2');
    if (vSpo2) vSpo2.textContent = p.spo2 !== null ? `${p.spo2}%` : 'OFF';
    const vRr = document.getElementById('cl-v-rr');
    if (vRr) vRr.textContent = p.rr !== null ? `${p.rr}` : 'OFF';
    const vBp = document.getElementById('cl-v-bp');
    if (vBp) {
      vBp.textContent = cuff ? `↑ ${cuff.cuffPressure}` : p.bp ? p.bp.join('/') : '—/—';
    }

    const nibpQuickBtn = document.getElementById('cl-quick-nibp');
    if (nibpQuickBtn) {
      nibpQuickBtn.disabled = busy || !s.joined || s.paused || !s.partnerOnline || Boolean(s.pending) || s.role === x?.location?.driverRole || p.careStatus !== 'crew' || Boolean(cuff);
      nibpQuickBtn.textContent = cuff
        ? `Inflating (${cuff.cuffPressure} mmHg)…`
        : p.bp
          ? '↻ Cycle NIBP cuff'
          : eq.nibpCuffApplied ? 'Measure blood pressure' : 'Set up blood pressure cuff';
    }

    const cueEl = document.getElementById('cl-cue');
    if (cueEl) {
      cueEl.textContent = p.cues || '';
      cueEl.className = 'notice' + (p.critical ? ' urgent' : '');
    }

    // Expanded Corpuls C3 Console live digits
    const cpHr = document.getElementById('cp-v-hr');
    if (cpHr) cpHr.textContent = p.hr !== null ? `${p.hr}` : '---';
    const cpSpo2 = document.getElementById('cp-v-spo2');
    if (cpSpo2) cpSpo2.textContent = p.spo2 !== null ? `${p.spo2}%` : '---';
    const cpPi = document.getElementById('cp-v-pi');
    if (cpPi) cpPi.textContent = p.perfusionIndex !== null ? `PI ${p.perfusionIndex}` : 'PI --';
    const cpRr = document.getElementById('cp-v-rr');
    if (cpRr) cpRr.textContent = p.rr !== null ? `${p.rr}` : '--';
    const cpBp = document.getElementById('cp-v-bp');
    if (cpBp) {
      cpBp.textContent = cuff ? `${cuff.cuffPressure}` : p.bp ? p.bp.join('/') : '---/--';
    }
    const cpMap = document.getElementById('cp-v-map');
    if (cpMap) cpMap.textContent = !cuff && p.map != null ? `(${p.map})` : '(--)';
    const cpAge = document.getElementById('cp-v-age');
    if (cpAge) {
      cpAge.textContent = cuff
        ? 'CUFF INFLATING'
        : p.measurementAge !== null
          ? `${p.measurementAge}s ago`
          : 'NO NIBP';
    }

    // V0.5.2 Continuous Sensors tab NIBP cycle progress updates on every 500ms telemetry frame
    const sNibpRow = document.getElementById('cp-sensor-nibp-row');
    if (sNibpRow) sNibpRow.className = 'sensor-row' + (cuff ? ' live' : '');
    const sNibpDot = document.getElementById('cp-sensor-nibp-dot');
    if (sNibpDot) sNibpDot.textContent = cuff ? '●' : '○';
    const sNibpDetail = document.getElementById('cp-sensor-nibp-detail');
    if (sNibpDetail) {
      const pct = cuff ? Math.round((cuff.progress || 0) * 100) : 0;
      sNibpDetail.textContent = cuff
        ? `${cuff.actor || 'Crew'} · cuff ${cuff.cuffPressure} mmHg · ${pct}%`
        : 'Idle';
    }
    const sNibpBar = document.getElementById('cp-sensor-nibp-bar');
    if (sNibpBar) sNibpBar.hidden = !cuff;
    const sNibpFill = document.getElementById('cp-sensor-nibp-fill');
    if (sNibpFill) sNibpFill.style.width = `${cuff ? Math.round((cuff.progress || 0) * 100) : 0}%`;
  }

  const confirmEl = document.getElementById('cl-confirm');
  if (confirmEl && x) {
    if (s.lastAction && s.lastAction.scene === x.id) {
      confirmEl.hidden = false;
      confirmEl.textContent = `✓ ${s.lastAction.text}`;
    } else {
      confirmEl.hidden = true;
    }
  }

  const progressEl = document.getElementById('cl-progress');
  if (progressEl) {
    const parts = [];
    if (s.pending) parts.push(`You: ${s.pending.label} (${Math.ceil(s.pending.remaining)}s)`);
    if (s.partnerPending) {
      parts.push(`${s.partnerPending.actor}: ${s.partnerPending.label} (${Math.ceil(s.partnerPending.remaining)}s)`);
    }
    if (parts.length) {
      progressEl.hidden = false;
      progressEl.textContent = parts.join(' · ');
    } else {
      progressEl.hidden = true;
    }
  }
}

function updateClinicalLive(s, x) {
  const cl = document.getElementById('clinical');
  if (!cl) return;
  const hasPatient = Boolean(s.patient);
  // Compact permanent monitor NEVER disappears during active patient care!
  cl.hidden = !hasPatient || s.patient.careStatus !== 'crew';
  if (cl.hidden) return;

  region('clinical-live', JSON.stringify([hasPatient, clinicalOpen, corpulsExpanded]), () => {
    const head = el('div', undefined, 'clinical-title');
    const left = el('div', undefined, 'clinical-heading');
    left.append(el('h3', hasPatient ? 'Corpuls C3' : 'Crew tasks'));
    if (hasPatient) {
      left.append(el('span', 'Sim', 'sim-tag'));
      const alarmPill = el('span', '', 'alarm-pill');
      alarmPill.id = 'cl-alarm-pill';
      alarmPill.hidden = true;
      left.append(alarmPill);
    }

    const headBtns = el('div', undefined, 'clinical-head-btns');
    if (hasPatient) {
      const expBtn = keyed(
        btn(
          corpulsExpanded ? 'Compact' : 'Expand ⤢',
          () => {
            showSurface(corpulsExpanded ? null : 'monitor');
          },
          false,
          'ghost'
        ),
        'expand-corpuls'
      );
      expBtn.setAttribute('aria-expanded', String(corpulsExpanded));
      expBtn.setAttribute('aria-label', corpulsExpanded ? 'Close expanded monitor' : 'Expand monitor');
      headBtns.append(expBtn);
    }

    head.append(left, headBtns);

    const nodes = [head];
    if (hasPatient) {
      const meta = el('div', undefined, 'clinical-meta-row');
      const clockEl = el('span', '');
      clockEl.id = 'cl-clock';
      const bpAgeEl = el('span', '');
      bpAgeEl.id = 'cl-bp-age';
      meta.append(clockEl, bpAgeEl);

      const traceWrap = el('div', undefined, 'trace-canvas-wrap');
      traceWrap.setAttribute('aria-hidden', 'true');
      const canvas = el('canvas');
      canvas.id = 'compact-ecg-canvas';
      traceWrap.append(canvas, el('em', 'simulated · schematic', 'trace-tag'));
      queueMicrotask(() => waveforms.attachCompact(canvas));

      const stats = el('div', undefined, 'stats');
      for (const [key, label] of [
        ['hr', 'HR'],
        ['spo2', 'SpO₂'],
        ['rr', 'RR'],
        ['bp', 'NIBP']
      ]) {
        const box = el('div', undefined, 'stat');
        box.dataset.vital = key;
        const val = el('b', '—');
        val.id = 'cl-v-' + key;
        box.append(el('small', label), val);
        stats.append(box);
      }

      const nibpRow = el('div', undefined, 'compact-nibp-bar');
      const quickNibp = keyed(
        btn('Measure blood pressure', () => {
          if (state.patient?.equipment.nibpCuffApplied) return perform('monitor_control', { control: 'trigger_nibp' });
          startOrOpenProcedure('spo2_nibp_setup');
        }, false, 'ghost'),
        'quick-nibp'
      );
      quickNibp.id = 'cl-quick-nibp';
      nibpRow.append(quickNibp);

      const cueEl = el('p', '', 'notice');
      cueEl.id = 'cl-cue';

      const confirmEl = el('div', '', 'action-confirm');
      confirmEl.id = 'cl-confirm';
      confirmEl.hidden = true;

      const progressEl = el('p', '', 'panel-note');
      progressEl.id = 'cl-progress';
      progressEl.hidden = true;

      nodes.push(meta, traceWrap, stats, nibpRow, cueEl, confirmEl, progressEl);
    } else {
      const confirmEl = el('div', '', 'action-confirm');
      confirmEl.id = 'cl-confirm';
      confirmEl.hidden = true;
      const progressEl = el('p', '', 'panel-note');
      progressEl.id = 'cl-progress';
      progressEl.hidden = true;
      nodes.push(confirmEl, progressEl);
    }
    return nodes;
  });

  waveforms.updateParams(s.patient?.waveform || null, Boolean(s.paused || !s.partnerOnline));
  syncTelemetryDomInPlace(s);
}

function renderCorpulsModal(s, x) {
  const root = document.getElementById('corpuls-root');
  if (!root) return;
  const p = s.patient;
  const open = Boolean(corpulsExpanded && p);
  root.hidden = !open;

  const eq = p?.equipment || {};
  const canOperate = s.joined && !s.paused && s.partnerOnline && !s.pending && p?.careStatus === 'crew' && s.role !== x.location?.driverRole;
  region(
    'corpuls-root',
    JSON.stringify([
      open,
      x.id,
      p?.careStatus,
      eq.ecgConnected,
      eq.spo2Connected,
      eq.nibpCuffApplied,
      eq.autoNibpSeconds,
      eq.alarmPaused,
      p?.alarms?.[0]?.code,
      Boolean(eq.nibpCycle),
      p?.observations,
      monitorTab,
      p?.map,
      p?.bp,
      eq.kitPrepared,
      eq.supinePositioned,
      Boolean(s.pending),
      s.joined, s.paused, s.partnerOnline
    ]),
    () => {
      if (!open) return [];
      const modal = el('section', undefined, 'corpuls-modal');
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-label', 'Corpuls C3 Interactive Monitor (Simulated)');

      const top = el('div', undefined, 'corpuls-topbar');
      const brand = el('div', undefined, 'corpuls-brand');
      brand.append(
        el('strong', 'Corpuls C3'),
        el('span', `${p.name || 'Patient'}${p.patientAge ? ` · ${p.patientAge}` : ''} · Simulation`, 'monitor-patient')
      );
      const alarm = el('span', p.alarms?.[0]?.text || '', 'alarm-pill ' + (p.alarms?.[0]?.level || ''));
      alarm.id = 'cp-alarm-pill'; alarm.hidden = !p.alarms?.length;
      brand.append(alarm);

      const closeBtn = keyed(
        btn(
          '×',
          () => {
            showSurface(null);
          },
          false,
          'surface-close'
        ),
        'close-corpuls'
      );
      closeBtn.setAttribute('aria-label', 'Close monitor');
      const back = keyed(btn('‹', () => showSurface('work'), false, 'monitor-back'), 'monitor-back');
      back.setAttribute('aria-label', 'Back to tasks');
      top.append(back, brand, closeBtn);

      const screenGrid = el('div', undefined, 'corpuls-screen');
      const wavePane = el('div', undefined, 'corpuls-wave-pane');
      const fullCanvas = el('canvas');
      fullCanvas.id = 'corpuls-full-canvas';
      wavePane.append(fullCanvas);
      if (monitorTab === 'monitor') queueMicrotask(() => waveforms.attachFull(fullCanvas));

      const digits = el('div', undefined, 'corpuls-digits');
      const makeDigit = (label, id, valText, color, subId = '', subText = '') => {
        const b = el('div', undefined, 'corpuls-digit-box');
        const leftCol = el('div');
        leftCol.append(el('span', label));
        if (subId) {
          const sub = el('small', subText);
          sub.id = subId;
          sub.style.display = 'block';
          sub.style.fontSize = '10px';
          leftCol.append(sub);
        }
        const st = el('strong', valText);
        st.id = id;
        st.style.color = color;
        b.append(leftCol, st);
        return b;
      };

      digits.append(
        makeDigit('HR (bpm)', 'cp-v-hr', p.hr !== null ? `${p.hr}` : '---', '#84f0a8'),
        makeDigit('SpO₂ (%)', 'cp-v-spo2', p.spo2 !== null ? `${p.spo2}%` : '---', '#74d9f5', 'cp-v-pi', p.perfusionIndex !== null ? `PI ${p.perfusionIndex}` : 'PI --'),
        makeDigit('RR (/min)', 'cp-v-rr', p.rr !== null ? `${p.rr}` : '--', '#e8d882'),
        makeDigit(
          'NIBP (mmHg)',
          'cp-v-bp',
          eq.nibpCycle ? `${eq.nibpCycle.cuffPressure}` : p.bp ? p.bp.join('/') : '---/--',
          '#f5c984',
          'cp-v-age',
          eq.nibpCycle ? 'CUFF INFLATING' : p.measurementAge !== null ? `${p.measurementAge}s ago` : 'NO NIBP'
        ),
        makeDigit('MAP (mmHg)', 'cp-v-map', !eq.nibpCycle && p.map != null ? `(${p.map})` : '(--)', '#f5c984')
      );
      screenGrid.append(digits, wavePane);

      // Softkey controls
      const softkeys = el('div', undefined, 'corpuls-softkeys');
      softkeys.append(
        keyed(
          btn(
            eq.nibpCycle ? 'Cuff inflating…' : eq.nibpCuffApplied ? 'Measure blood pressure' : 'Set up blood pressure cuff',
            () => eq.nibpCuffApplied ? perform('monitor_control', { control: 'trigger_nibp' }) : startOrOpenProcedure('spo2_nibp_setup'),
            !canOperate || Boolean(eq.nibpCycle),
            'primary'
          ),
          'cp-start-nibp'
        )
      );
      const options = el('details', undefined, 'work-details');
      options.append(el('summary', 'Monitor settings'));
      const interval = el('label', 'Blood pressure interval');
      const intervalSelect = el('select', undefined, 'v07a-select');
      for (const [seconds, label] of [[0, 'Manual'], [60, 'Every 60 seconds'], [120, 'Every 120 seconds']]) {
        const option = el('option', label);
        option.value = seconds;
        intervalSelect.append(option);
      }
      intervalSelect.value = eq.autoNibpSeconds ?? 0;
      intervalSelect.disabled = !canOperate;
      intervalSelect.onchange = () => perform('monitor_control', { control: 'set_auto_nibp', intervalSeconds: Number(intervalSelect.value) });
      interval.append(intervalSelect);
      options.append(interval);
      if (p.alarms?.length || eq.alarmPaused) softkeys.append(
        keyed(
          btn(
            eq.alarmPaused ? '🔇 Audio Paused (60s)' : '🔔 Pause Audio 60s',
            () => perform('monitor_control', { control: 'ack_alarm' }),
            !canOperate || eq.alarmPaused,
            eq.alarmPaused ? 'active-softkey' : ''
          ),
          'cp-ack-alarm'
        )
      );

      // NIBP & Observation Trend Table
      const trend = el('div', undefined, 'corpuls-trend');
      if (p.observations?.length) {
        const tbl = el('table');
        const thead = el('thead');
        const hrRow = el('tr');
        for (const h of ['Time', 'NIBP', 'HR', 'SpO₂', 'PI', 'Crew']) hrRow.append(el('th', h));
        thead.append(hrRow);
        const tbody = el('tbody');
        for (const o of [...p.observations].reverse()) {
          const tr = el('tr');
          for (const val of [
            `${o.at}s`,
            o.bp.join('/'),
            `${o.hr}`,
            `${o.spo2}%`,
            o.perfusionIndex !== undefined ? `${o.perfusionIndex}` : '—',
            o.actor
          ]) {
            tr.append(el('td', val));
          }
          tbody.append(tr);
        }
        tbl.append(thead, tbody);
        trend.append(tbl);
      } else {
        trend.append(el('p', 'No recorded oscillometric NIBP measurements in memory yet.', 'muted'));
      }

      const tabBar = el('div', undefined, 'corpuls-tabs');
      tabBar.setAttribute('role', 'tablist');
      for (const [id, lbl] of [
        ['monitor', 'Monitor'],
        ['trends', 'Trends'],
        ['sensors', 'Sensors']
      ]) {
        const t = keyed(
          btn(
            lbl,
            () => {
              monitorTab = id;
              render();
              document.querySelector('#corpuls-root .surface-body')?.scrollTo(0, 0);
            },
            false,
            'corpuls-tab' + (monitorTab === id ? ' active' : '')
          ),
          'cp-tab-' + id
        );
        t.setAttribute('role', 'tab');
        t.setAttribute('aria-selected', String(monitorTab === id));
        t.id = 'monitor-tab-' + id;
        t.setAttribute('aria-controls', 'monitor-panel');
        t.tabIndex = monitorTab === id ? 0 : -1;
        t.onkeydown = event => {
          const ids = ['monitor', 'trends', 'sensors'];
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          monitorTab = event.key === 'Home' ? ids[0] : event.key === 'End' ? ids.at(-1) : ids[(ids.indexOf(id) + (event.key === 'ArrowRight' ? 1 : 2)) % 3];
          render();
          document.getElementById('monitor-tab-' + monitorTab)?.focus({ preventScroll: true });
          document.querySelector('#corpuls-root .surface-body')?.scrollTo(0, 0);
        };
        tabBar.append(t);
      }
      const panelBody = (...nodes) => {
        const body = el('div', undefined, 'surface-body');
        body.id = 'monitor-panel'; body.setAttribute('role', 'tabpanel');
        body.setAttribute('aria-labelledby', 'monitor-tab-' + monitorTab);
        body.append(...nodes); return body;
      };

      if (monitorTab === 'trends') {
        const obs = p.observations || [];
        const pane = el('div', undefined, 'corpuls-trends');
        const series = [
          ['SYS', o => o.bp?.[0], '#f5c984'],
          ['MAP', o => o.map ?? (o.bp ? Math.round(o.bp[1] + (o.bp[0] - o.bp[1]) / 3) : null), '#f0a860'],
          ['HR', o => o.hr, '#84f0a8'],
          ['SpO₂', o => o.spo2, '#74d9f5'],
          ['PI', o => o.perfusionIndex, '#c9a0f5']
        ];
        if (obs.length < 2) {
          pane.append(el('p', 'Trends need at least two recorded measurements (simulated).', 'muted'));
        }
        for (const [name, pick, color] of series) {
          const vals = obs.map(pick).filter(v => typeof v === 'number');
          const row = el('div', undefined, 'trend-row');
          row.append(el('span', name, 'trend-name'));
          const NS = 'http://www.w3.org/2000/svg';
          const svg = document.createElementNS(NS, 'svg');
          svg.setAttribute('viewBox', '0 0 200 40');
          svg.setAttribute('preserveAspectRatio', 'none');
          svg.setAttribute('class', 'sparkline');
          svg.setAttribute('aria-hidden', 'true');
          if (vals.length >= 2) {
            const min = Math.min(...vals);
            const max = Math.max(...vals);
            const span = max - min || 1;
            const pts = vals
              .map((v, i) => `${((i / (vals.length - 1)) * 196 + 2).toFixed(1)},${(36 - ((v - min) / span) * 32).toFixed(1)}`)
              .join(' ');
            const line = document.createElementNS(NS, 'polyline');
            line.setAttribute('points', pts);
            line.setAttribute('fill', 'none');
            line.setAttribute('stroke', color);
            line.setAttribute('stroke-width', '2');
            svg.append(line);
          }
          row.append(svg, el('strong', vals.length ? String(vals.at(-1)) : '--', 'trend-last'));
          row.querySelector('.trend-last').style.color = color;
          pane.append(row);
        }
        const body = panelBody(pane, trend);
        modal.append(top, tabBar, body);
        return [modal];
      }

      if (monitorTab === 'sensors') {
        const pane = el('div', undefined, 'corpuls-sensor-list');
        if (p.cues) pane.append(el('p', p.cues, 'patient-cue'));
        const item = (label, ok, detail) => {
          const r = el('div', undefined, 'sensor-row' + (ok ? ' live' : ''));
          r.append(el('span', ok ? '●' : '○', 'sensor-dot'), el('strong', label), el('span', detail, 'muted'));
          return r;
        };
        const nibpRow = el('div', undefined, 'sensor-row' + (eq.nibpCycle ? ' live' : ''));
        nibpRow.id = 'cp-sensor-nibp-row';
        const nibpDot = el('span', eq.nibpCycle ? '●' : '○', 'sensor-dot');
        nibpDot.id = 'cp-sensor-nibp-dot';
        const nibpDetail = el(
          'span',
          eq.nibpCycle
            ? `${eq.nibpCycle.actor || 'Crew'} · cuff ${eq.nibpCycle.cuffPressure} mmHg · ${Math.round((eq.nibpCycle.progress || 0) * 100)}%`
            : 'Idle',
          'muted'
        );
        nibpDetail.id = 'cp-sensor-nibp-detail';
        nibpRow.append(nibpDot, el('strong', 'NIBP cycle'), nibpDetail);

        pane.append(
          item('ECG 4-lead', eq.ecgConnected, eq.ecgConnected ? 'Connected · HR/RR live' : 'Leads off'),
          item('SpO₂ clip', eq.spo2Connected, eq.spo2Connected ? 'Connected · pleth live' : 'Sensor off'),
          item('NIBP cuff', eq.nibpCuffApplied, eq.nibpCuffApplied ? 'Applied' : 'Standby'),
          nibpRow,
          item('Auto interval', Boolean(eq.autoNibpSeconds), eq.autoNibpSeconds ? `Every ${eq.autoNibpSeconds}s` : 'Manual'),
          item('Alarm audio', !eq.alarmPaused, eq.alarmPaused ? 'Paused 60s' : 'Active'),
          item('Treatment kit', Boolean(eq.kitPrepared), eq.kitPrepared ? `Prepared${eq.kitPreparedBy ? ' by ' + eq.kitPreparedBy : ''} (SIM)` : 'Not prepared'),
          item('Positioning', Boolean(eq.supinePositioned), eq.supinePositioned ? 'Supine' : 'Not repositioned')
        );
        const bar = el('div', undefined, 'tx-progress');
        bar.id = 'cp-sensor-nibp-bar';
        bar.hidden = !eq.nibpCycle;
        const fill = el('span');
        fill.id = 'cp-sensor-nibp-fill';
        fill.style.width = `${eq.nibpCycle ? Math.round((eq.nibpCycle.progress || 0) * 100) : 0}%`;
        bar.append(fill);
        pane.append(bar);
        const allowed = s.procedures?.available ?? [];
        const sensorActions = el('div', undefined, 'corpuls-softkeys');
        if (!eq.spo2Connected && allowed.includes('spo2_nibp_setup')) {
          sensorActions.append(btn('Fit finger sensor and cuff', () => startOrOpenProcedure('spo2_nibp_setup'), !canOperate));
        }
        if (!eq.ecgConnected && allowed.includes('ecg_placement')) {
          sensorActions.append(btn('Fit ECG leads', () => startOrOpenProcedure('ecg_placement'), !canOperate));
        }
        const body = panelBody(pane);
        modal.append(top, tabBar, body, sensorActions);
        return [modal];
      }

      const body = panelBody(screenGrid, options);
      modal.append(top, tabBar, body, softkeys);
      return [modal];
    }
  );
}

function syncLaunchControls() {
  for (const button of document.querySelectorAll('[data-launch]')) {
    button.disabled = !launchReady || busy;
    button.setAttribute('aria-busy', String(!launchReady || busy));
  }
  const status = document.querySelector('#launch-status');
  if (status) {
    status.hidden = launchReady && !busy;
    status.textContent = !launchReady ? 'Preparing your shift…' : busy ? 'Opening your shift…' : '';
  }
}

function render() {
  syncLaunchControls();
  if (!state) return;
  const s = state;
  if (s.lastAction?.seq !== observedActionSeq) {
    observedActionSeq = s.lastAction?.seq;
    const enquiry = ['ask_onset', 'ask_symptoms', 'ask_meds_allergies', 'ask_prior_episodes', 'check_patient_verbal'];
    if (surface === 'actions' && s.lastAction?.actor === (s.role === 'liv' ? 'Liv' : 'Michael') && enquiry.includes(s.lastAction.kind)) {
      surface = null;
      clinicalOpen = false;
      procedureId = null;
    }
  }
  const prefs = s.accessibility || {};
  const effectiveSpeed = prefs.readingSpeed || 'normal';
  if ((prefs.reducedMotion !== undefined && prefs.reducedMotion !== director.prefs.reducedMotion) ||
    effectiveSpeed !== director.prefs.readingSpeed) {
    const changedToManual = effectiveSpeed === 'manual' && director.prefs.readingSpeed !== 'manual';
    director.savePrefs({ reducedMotion: prefs.reducedMotion ?? director.prefs.reducedMotion,
      readingSpeed: effectiveSpeed });
    if (changedToManual) reveal.manualReady = false;
    clearTimeout(reveal.timer);
    reveal.timer = null;
  }
  document.body.classList.toggle('low-injury', prefs.injuryIntensity === 'low');
  document.body.classList.toggle('work-open', Boolean(surface));
  document.body.dataset.surface = surface || 'scene';
  if (s.finished) {
    clearTimeout(lineTimer);
    waveforms.updateParams(null, true);
    clearV07aWorkspace();
    renderReview(s);
    return;
  }

  shell();
  detectAudioEvents(s);
  const x = s.scene;
  app.dataset.scene = x.id;
  app.dataset.role = s.role;
  const nextKey = s.id + '|' + x.id;
  if (nextKey !== sceneKey) {
    sceneKey = nextKey;
    lineIndex = 0;
    treatmentOpen = false;
    corpulsExpanded = false;
    transcriptOpen = false;
    surface = null;
    procedureId = null;
    menuOpen = false;
    clinicalTab = 'actions';
    clinicalOpen = false;
    signatures.clear();
    scheduleAutoLine(x);
  }
  if (surface === 'procedures' && s.patient?.careStatus === 'receiving_staff') {
    surface = null;
    procedureId = null;
  }
  renderV07aWorkspace(s, payload => {
    const { type, ...rest } = payload;
    return perform(type, rest);
  }, { surface, procedureId, navigate: showSurface, assets, busy, actionError });
  document.body.classList.toggle('care-surface-open', Boolean(surface && !['menu', 'transcript', 'a11y'].includes(surface)));
  document.body.classList.toggle('surface-open', Boolean(surface));
  lineIndex = Math.min(lineIndex, Math.max(0, x.dialogue.length - 1));

  document.body.classList.toggle('in-care', s.patient?.careStatus === 'crew');
  document.body.classList.toggle('critical', Boolean(s.patient?.critical));

  const revealDone = x.multiNode ? syncReveal(s) : true;
  const historyLines = x.multiNode ? (s.conv?.history || []).slice(0, reveal.shown) : x.dialogue || [];
  const activeLine = x.multiNode ? historyLines.at(-1) : historyLines[lineIndex];
  document.querySelector('.bottom')?.classList.toggle('caption-empty', !activeLine?.text);
  const captionRibbon = document.getElementById('work-caption');
  captionRibbon.hidden = !surface || surface === 'transcript' || !s.joined || !activeLine?.text;
  region('work-caption', JSON.stringify([captionRibbon.hidden, activeLine, director.prefs.subtitles]), () => {
    if (captionRibbon.hidden) return [];
    const read = keyed(btn('', () => showSurface('transcript'), false, 'caption-read'), 'read-work-dialogue');
    read.append(el('span', activeLine.speaker, 'caption-speaker'), el('span', director.prefs.subtitles && activeLine.translation ? activeLine.translation : activeLine.text, 'caption-preview'), el('span', 'Read dialogue ↗', 'caption-open'));
    read.setAttribute('aria-label', 'Read full dialogue and translations');
    return [read];
  });

  const sceneAsset = resolveSceneAsset(s);
  sceneStage.update({ ...s, scene: { ...x, asset: sceneAsset } }, activeLine);
  director.setScene({
    assetId: sceneAsset,
    title: x.location?.name || x.title,
    sceneId: x.id,
    nodeId: activeLine?.nodeId || '',
    phase: x.phase || '',
    locationId: x.location?.id || '',
    speaker: activeLine?.speaker || '',
    critical: Boolean(s.patient?.critical),
    alarmPaused: Boolean(s.patient?.equipment?.alarmPaused),
    paused: Boolean(s.paused || !s.partnerOnline)
  });
  director.handleActionFeedback(
    s.lastAction,
    s.pending?.task || s.partnerPending?.task || null,
    Boolean(s.patient?.equipment?.nibpCycle)
  );

  const progressBar = document.querySelector('#progress span');
  if (progressBar) {
    if (s.mode === 'pilot') {
      const stepNo = Math.max(1, Number(x.id.split('.')[1]) || 1);
      progressBar.style.width = (Math.min(10, stepNo) / 10) * 100 + '%';
    } else {
      progressBar.style.width = (Math.min(9, Number(x.chapter) || 9) / 9) * 100 + '%';
    }
  }

  const audioActive = director.prefs.audioEnabled && !director.prefs.muted;

  region(
    'hud',
    JSON.stringify([
      x.id,
      x.title,
      x.phaseLabel,
      x.chapter,
      x.chapterTitle,
      x.clock,
      s.role,
      s.partnerOnline,
      s.joined,
      s.paused,
      menuOpen,
      clinicalOpen,
      corpulsExpanded,
      Boolean(s.patient),
      Boolean(x.tasks.length),
      audioActive
    ]),
    () => {
      const left = el('div', undefined, 'chapter');
      const meta = el('div', undefined, 'chapter-meta');
      const topRow = el('div', undefined, 'chapter-top-row');
      if (x.phaseLabel) {
        topRow.append(el('span', x.phaseLabel, 'phase-badge'));
      } else {
        topRow.append(el('span', 'FRANKFURT · EPISODE 02', 'eyebrow'));
      }
      const sceneInline = el('span', x.title, 'scene-inline');
      sceneInline.id = 'scene-label';
      topRow.append(sceneInline);
      meta.append(topRow, el('div', x.location?.name || x.chapterTitle, 'chapter-title'));
      left.append(el('span', x.chapter, 'chapter-no'), meta);

      const right = el('div', undefined, 'hud-right');

      const connection = el('span', undefined, 'pill');
      const roleName = s.role === 'liv' ? 'Liv' : 'Michael';
      const partnerName = s.role === 'liv' ? 'Michael' : 'Liv';
      connection.append(
        el('span', undefined, 'dot' + (s.partnerOnline ? ' online' : '')),
        el('span', roleName),
        el('span', s.partnerOnline ? `· ${partnerName} online` : s.joined ? '· Reconnecting' : '· Waiting')
      );
      right.append(connection);

      if (s.paused) right.append(el('span', 'Paused', 'pill paused-label'));

      const menuBtn = keyed(
        btn(
          menuOpen ? 'Close menu' : '☰ Menu',
          () => {
            showSurface(menuOpen ? null : 'menu');
          },
          false,
          'icon-btn'
        ),
        'menu'
      );
      menuBtn.setAttribute('aria-expanded', String(menuOpen));
      right.append(menuBtn);
      return [left, right];
    }
  );

  // Mode 1: Permanent compact monitor + collapsible clinical actions/record drawer
  updateClinicalLive(s, x);

  const drawer = document.getElementById('clinical-drawer');
  if (drawer) {
    drawer.hidden = !clinicalOpen;
    region(
      'clinical-drawer',
      JSON.stringify([
        x.id,
        clinicalOpen,
        clinicalTab,
        treatmentOpen,
        Boolean(s.pending),
        s.joined, s.paused, s.partnerOnline,
        x.tasks,
        Boolean(s.patient),
        Boolean(s.patient?.treatment),
        Boolean(s.patient?.treatmentWorkflow),
        s.patient?.findings,
        s.patient?.observations,
        s.patient?.interventions,
        s.patient?.patientDialogue
      ]),
      () => {
        if (!clinicalOpen) return [];
        const nodes = [el('div', undefined, 'care-sheet-heading')];
        nodes[0].append(
          btn('‹ Tasks', () => showSurface('work'), false, 'ghost'),
          el('h2', clinicalTab === 'record' ? 'Patient chart' : s.patient?.careStatus === 'receiving_staff' ? 'Clinical handover' : 'Crew actions'),
          btn('Close', () => showSurface(null), false, 'ghost')
        );
        if (!s.patient || clinicalTab === 'actions') {
          const tasks = el('div', undefined, 'task-list' + (x.tasks.length >= 4 ? ' compact-grid' : ''));
          const availableTasks = x.tasks.filter(task => !task.done);
          const primaryTasks = availableTasks.slice(0, 3);
          const more = el('details', undefined, 'work-details');
          more.name = 'care-actions';
          more.append(el('summary', 'More questions and actions'));
          for (const t of availableTasks) {
            const prefix = t.done ? '✓ ' : t.busy ? '… ' : '';
            const b = keyed(
              btn(
                prefix + (['nibp_measure', 'measure', 'reassess'].includes(t.id) && !s.patient?.equipment.nibpCuffApplied
                  ? 'Set up blood pressure cuff' : t.label),
                () => ['nibp_measure', 'measure', 'reassess'].includes(t.id) && !s.patient?.equipment.nibpCuffApplied
                  ? startOrOpenProcedure('spo2_nibp_setup') : perform('task', { task: t.id }),
                !s.joined || s.paused || !s.partnerOnline || Boolean(s.pending) || t.done || t.busy,
                t.done ? 'task-done' : ''
              ),
              'task-' + t.id
            );
            (primaryTasks.includes(t) ? tasks : more).append(b);
          }
          if (availableTasks.length > primaryTasks.length) tasks.append(more);
          if (!availableTasks.length) {
            tasks.append(el('p', x.tasks.length ? 'These scene actions are recorded. Return to the scene or review the chart.' : s.patient?.careStatus === 'crew' ? 'Patient care remains available.' : 'Crew records are available.', 'empty-tasks'));
          }
          const completed = x.tasks.filter(task => task.done);
          if (completed.length) {
            const record = el('details', undefined, 'work-details'); record.name = 'care-actions';
            record.append(el('summary', 'Asked and recorded'));
            const list = el('ul'); for (const task of completed) list.append(el('li', task.label));
            record.append(list); tasks.append(record);
          }
          nodes.push(tasks);

          if (s.patient?.treatmentWorkflow || s.patient?.treatment) {
            const txBtn = keyed(
              btn(
                'Hold and monitor',
                () => {
                  showSurface('observation-plan');
                },
                false,
                'treatment-toggle'
              ),
              'toggle-formulary'
            );
            txBtn.setAttribute('aria-expanded', String(treatmentOpen));
            nodes.push(txBtn);
          }
        } else {
          const rec = el('div', undefined, 'findings-box');
          if (s.patient.careStatus === 'crew' && s.patient.cues) {
            rec.append(el('h3', 'Current patient cues'), el('p', s.patient.cues, 'patient-cue'));
          }
          rec.append(el('h3', 'History and examination'));
          if (!s.patient.findings?.length) rec.append(el('p', 'No history or examination findings recorded yet.', 'empty-tasks'));
          for (const f of s.patient.findings || []) {
            const row = el('div', undefined, 'finding-row');
            row.append(el('strong', `${f.label} · ${f.actor} (${f.at}s)`), el('span', f.detail));
            rec.append(row);
          }
          if (s.patient.observations?.length) {
            rec.append(el('h3', 'Recorded measurements'));
            for (const observation of [...s.patient.observations].reverse()) {
              const obsRow = el('div', undefined, 'finding-row');
              obsRow.append(el('strong', `${observation.at}s · ${observation.actor || 'Recorded observation'}`),
                el('span', `NIBP ${observation.bp.join('/')} · HR ${observation.hr}${Number.isFinite(observation.map) ? ` · MAP ${observation.map}` : ''}${Number.isFinite(observation.spo2) ? ` · SpO₂ ${observation.spo2}%` : ''}${Number.isFinite(observation.perfusionIndex) ? ` · PI ${observation.perfusionIndex}` : ''}${Number.isFinite(observation.rr) ? ` · RR ${observation.rr}` : ''}`));
              rec.append(obsRow);
            }
          }
          rec.append(el('h3', 'Care and interventions'));
          if (!s.patient.interventions?.length) rec.append(el('p', 'No protocol entries recorded.'));
          for (const iv of s.patient.interventions || []) {
            const row = el('div', undefined, 'finding-row');
            row.append(
              el('strong', `Protocol (${iv.phase || 'care'}) · ${iv.actor} (${iv.at}s)`),
              el('span', `${iv.label} (${iv.amount} · ${iv.route})${iv.adverse ? ' ⚠ ' + iv.adverse : ''}`)
            );
            rec.append(row);
          }
          if (!s.patient.observations?.length) rec.append(el('h3', 'Recorded measurements'), el('p', 'No measurements recorded yet.', 'empty-tasks'));
          nodes.push(rec);
        }
        const body = el('div', undefined, 'surface-body'); body.append(...nodes.slice(1));
        return [nodes[0], body];
      }
    );
  }

  // Mode 2: Expanded Interactive Corpuls C3 Console
  renderCorpulsModal(s, x);

  const plan = document.getElementById('treatment-root');
  plan.hidden = !treatmentOpen || !s.patient?.treatmentWorkflow;
  region('treatment-root', JSON.stringify([plan.hidden, s.role, s.joined, s.paused, s.partnerOnline, s.pending, s.patient?.treatmentWorkflow, s.patient?.interventions]), () => {
    if (plan.hidden) return [];
    const wf = s.patient.treatmentWorkflow;
    const selected = wf.selectedAgent === 'monitor_hold';
    const reviewed = s.patient.interventions?.some(item => item.agent === 'monitor_hold');
    const locked = !s.joined || s.paused || !s.partnerOnline || Boolean(s.pending);
    const send = stage => perform('treatment_stage', { stage, agent: 'monitor_hold' });
    const controls = [el('div', undefined, 'care-sheet-heading')];
    controls[0].append(btn('‹ Tasks', () => showSurface('actions'), false, 'ghost'),
      el('h2', 'Hold and monitor'), btn('Close', () => showSurface(null), false, 'ghost'));
    if (reviewed) {
      controls.push(el('p', 'The observation plan has been recorded.'));
      if (!wf.reassessedAfterAdmin) controls.push(btn('Record response', () => send('note_response'), locked));
    } else if (!selected) {
      controls.push(el('p', s.role === 'liv' ? 'Choose the observation-only plan.' : 'Liv selects the plan.'));
      if (s.role === 'liv') controls.push(btn('Select observation plan', () => send('select'), locked));
    } else if (!wf.contraVerified) {
      controls.push(el('p', 'Review the known history and simulated protocol checks.'));
      controls.push(btn('Confirm checks', () => send('verify_contra'), locked));
    } else {
      controls.push(el('p', s.role === 'liv' ? 'Record the observation plan in the chart.' : 'Liv records the plan.'));
      if (s.role === 'liv') controls.push(btn('Record observation plan', () => send('administer'), locked || !wf.canAdminister));
    }
    const body = el('div', undefined, 'surface-body'); body.append(...controls.slice(1));
    return [controls[0], body];
  });

  const choiceStyle = s.conv?.choiceStyle || (x.phase === 'hospital_handover' ? 'handover' : 'banter');
  const bottomEl = document.getElementById('bottom');
  if (bottomEl) bottomEl.dataset.choiceStyle = choiceStyle;

  region(
    'bottom',
    JSON.stringify([
      x.id,
      x.multiNode,
      x.dialogue,
      x.choices,
      x.joint,
      x.jointPartnerChoice,
      lineIndex,
      s.joined,
      s.paused,
      s.partnerOnline,
      s.choice,
      s.ready,
      s.otherReady,
      Boolean(s.pending),
      s.turn,
      s.beat,
      s.conv?.nodeId,
      s.conv?.nodeRev,
      s.conv?.quiet,
      s.physicalGate?.direction,
      s.conv?.history,
      reveal.shown,
      revealDone,
      choiceStyle,
      director.prefs.readingSpeed,
      director.prefs.subtitles
    ]),
    () => {
      const d = el('section', undefined, 'dialogue-wrap');
      d.dataset.choiceStyle = choiceStyle;

      if (x.multiNode) {
        const hist = (s.conv?.history || []).slice(0, reveal.shown);
        if (!revealDone) {
          d.classList.add('revealing');
        }
        const trail = hist.slice(-2, -1);
        if (trail.length) {
          const trailBox = el('div', undefined, 'exchange-trail');
          for (const item of trail) {
            const row = el('div', undefined, 'trail-line');
            const spLow = item.speaker.toLowerCase();
            const tagCls =
              spLow === 'michael'
                ? 'michael'
                : spLow.includes('katja') || spLow.includes('lindner') || spLow.includes('patient')
                  ? 'patient'
                  : '';
            row.append(el('strong', item.speaker, tagCls), el('span', item.text));
            if (item.translation && director.prefs.subtitles) {
              row.append(el('span', item.translation, 'trail-sub'));
            }
            trailBox.append(row);
          }
          d.append(trailBox);
        }

        const currentLine = hist.at(-1);
        if (currentLine) {
          const spLow = currentLine.speaker.toLowerCase();
          const expr = director.resolveExpression(currentLine.speaker, currentLine.text, {
            critical: Boolean(s.patient?.critical),
            serious: x.phase === 'hospital_handover' && Boolean(s.patient?.critical),
            expression: currentLine.expression || null
          });

          const speechRow = el('div', undefined, 'active-speech-row');
          speechRow.classList.add('beat-enter');
          if (expr) speechRow.dataset.mood = expr.mood;

          const body = el('div', undefined, 'active-speech-body');
          const spkCls =
            'speaker' +
            (spLow === 'michael'
              ? ' michael'
              : spLow === 'scene' || spLow.includes('corpuls')
                ? ' scene'
                : spLow !== 'liv'
                  ? ' clinical-npc'
                  : '');
          if (currentLine.direction) body.append(el('p', currentLine.direction, 'silent-action'));
          body.append(el('span', currentLine.speaker, spkCls), el('p', currentLine.text, 'line'));
          if (currentLine.translation && director.prefs.subtitles) {
            body.append(el('p', currentLine.translation, 'translation'));
          }
          speechRow.append(body);
          d.append(speechRow);
        }

      } else {
        // Legacy Ch 01-07 / 09-10 dialogue presentation
        const spokenBeats = (s.beat || []).filter(b => b.kind !== 'reaction');
        const reactionBeat = (s.beat || []).find(b => b.kind === 'reaction');
        if (spokenBeats.length > 1) {
          const prev = spokenBeats[0];
          const trailBox = el('div', undefined, 'exchange-trail');
          const row = el('div', undefined, 'trail-line');
          row.append(el('strong', prev.speaker), el('span', prev.text));
          trailBox.append(row);
          d.append(trailBox);
        }
        const currentLine = spokenBeats.at(-1) || x.dialogue[lineIndex];
        if (currentLine) {
          const spLow = currentLine.speaker.toLowerCase();
          const spkCls = 'speaker' + (spLow === 'michael' ? ' michael' : spLow === 'scene' ? ' scene' : '');
          d.append(el('span', currentLine.speaker, spkCls), el('p', currentLine.text, 'line'));
          if (currentLine.translation && director.prefs.subtitles) {
            d.append(el('p', currentLine.translation, 'translation'));
          }
        }
        if (reactionBeat) d.append(el('p', reactionBeat.text, 'reaction-banner'));
      }

      const tools = el('div', undefined, 'dialogue-tools');
      if (!x.multiNode && x.dialogue.length > 1 && !(s.beat || []).length) {
        tools.append(
          keyed(
            btn(
              '‹',
              () => {
                clearTimeout(lineTimer);
                lineIndex = Math.max(0, lineIndex - 1);
                render();
              },
              lineIndex === 0,
              'ghost'
            ),
            'prev-line'
          ),
          el('span', `${lineIndex + 1} / ${x.dialogue.length}`, 'muted'),
          keyed(
            btn(
              'Next ›',
              () => {
                clearTimeout(lineTimer);
                lineIndex = Math.min(x.dialogue.length - 1, lineIndex + 1);
                render();
              },
              lineIndex === x.dialogue.length - 1,
              'ghost'
            ),
            'next-line'
          )
        );
      }
      tools.append(
        keyed(
          btn(
            'Transcript',
            () => {
              showSurface(transcriptOpen ? null : 'transcript');
            },
            false,
            'ghost'
          ),
          'transcript'
        )
      );
      if (x.phase === 'hospital_handover' && s.patient) {
        tools.append(
          keyed(
            btn(
              clinicalOpen && clinicalTab === 'record' ? 'Hide chart' : 'Consult Corpuls chart',
              () => {
                showSurface(clinicalTab === 'record' && clinicalOpen ? null : 'record');
              },
              false,
              'ghost'
            ),
            'consult-chart'
          )
        );
      }
      d.append(tools);
      if (x.multiNode && !revealDone) {
        tools.prepend(keyed(btn(director.prefs.readingSpeed === 'manual' ? 'Continue' : 'Skip ›', skipReveal,
          s.paused || !s.partnerOnline, 'ghost skip-reveal'), 'skip-reveal'));
      }

      // Right-hand Choice Cards / Minimal Partner Indicator
      const p = el('section', undefined, 'choices-panel');
      p.dataset.choiceStyle = choiceStyle;
      if (x.turnBased) {
        const own = s.turn === s.role || s.turn === 'joint';
        if (own && x.choices.length > 0 && revealDone) {
          const label = el('div', undefined, 'turn-label');
          const statusWrap = el('span', undefined, 'turn-status');
          statusWrap.append(
            el('span', undefined, 'turn-dot'),
            el('span', x.phase === 'hospital_handover' ? 'Your handover response' : 'Your response')
          );
          label.append(statusWrap);
          p.append(label);

          const opts = el('div', undefined, 'choices');
          x.choices.forEach((o, i) => {
            const b = keyed(
              btn(
                '',
                () => {
                  director.playCue('choice');
                  return perform('reply', {
                    choice: o.id,
                    ...(s.conv ? { nodeId: s.conv.nodeId, nodeRev: s.conv.nodeRev } : {})
                  });
                },
                !s.joined || s.paused || !s.partnerOnline || (!x.multiNode && Boolean(s.pending)),
                'choice cinematic-choice'
              ),
              'choice-' + o.id
            );
            const copy = el('span', undefined, 'choice-copy');
            if (o.direction && o.kind !== 'action') copy.append(el('small', o.direction, 'choice-direction'));
            copy.append(el('span', o.text));
            b.append(el('span', String(i + 1), 'key'), copy);
            b.style.setProperty('--stagger', `${i * 45}ms`);
            opts.append(b);
          });
          p.append(opts);
        } else {
          // Clean, unobtrusive minimal indicator when partner is choosing or scene is in quiet ambient lull
          p.classList.add('waiting-minimal');
          const label = el('div', undefined, 'turn-label');
          const statusWrap = el('span', undefined, 'turn-status');
          statusWrap.append(
            el('span', undefined, 'turn-dot'),
            el(
              'span',
              !revealDone ? 'Listening…' : s.turn
                ? `${s.turn === 'liv' ? 'Liv' : 'Michael'}…`
                : s.physicalGate
                  ? s.physicalGate.direction === 'unload' ? 'Receiving transfer required' : 'Cooperative loading required'
                : s.conv?.quiet
                  ? 'Scene continuing…'
                  : 'Transitioning…'
            )
          );
          label.append(statusWrap);
          p.append(label);
        }
        return [d, p];
      }

      // Legacy Simultaneous or Joint Decision scene (Chapters 01-07 & 09-10)
      const heading = el('div', undefined, 'choices-heading');
      heading.append(
        el('span', s.ready ? 'Choice confirmed' : 'Your choice'),
        el('span', s.otherReady ? 'Partner confirmed' : '')
      );
      p.append(heading);

      const choices = el('div', undefined, 'choices');
      x.choices.forEach((o, i) => {
        const selected = s.choice === o.id;
        const b = keyed(
          btn(
            '',
            () => {
              clearTimeout(lineTimer);
              lineIndex = Math.max(0, x.dialogue.length - 1);
              perform('choose', { choice: o.id });
            },
            !s.joined || s.paused || !s.partnerOnline || s.ready,
            'choice cinematic-choice' + (selected ? ' selected' : '')
          ),
          'choice-' + o.id
        );
        b.setAttribute('aria-pressed', String(selected));
        b.style.setProperty('--stagger', `${i * 45}ms`);
        b.append(el('span', String(i + 1), 'key'), el('span', o.text));
        choices.append(b);
      });
      p.append(choices);

      const confirm = keyed(
        btn(
          s.ready ? 'Waiting for partner…' : 'Confirm my choice',
          () => perform('ready'),
          !s.joined || s.paused || !s.partnerOnline || !s.choice || s.ready || Boolean(s.pending),
          'primary confirm'
        ),
        'confirm'
      );
      p.append(confirm);
      return [d, p];
    }
  );

  // Shift Menu
  const menu = document.querySelector('#menu');
  menu.hidden = !menuOpen;
  region(
    'menu',
    JSON.stringify([
      menuOpen,
      s.ownPause,
      s.paused, s.partnerOnline,
      fit,
      director.prefs.audioEnabled,
      director.prefs.muted,
      director.prefs.masterVolume,
      director.prefs.ambientVolume,
      director.prefs.cueVolume,
      director.prefs.subtitles,
      director.prefs.reducedMotion,
      director.prefs.readingSpeed
    ]),
    () => {
      if (!menuOpen) return [];
      return buildSettingsMenu({ state: s, scene: x, prefs: director.prefs, actions: {
        close: () => showSurface(null), work: () => showSurface('work'),
        history: () => showSurface('transcript'), accessibility: () => showSurface('a11y'),
        pause: () => perform('pause', { value: !s.ownPause }),
        speed: readingSpeed => perform('accessibility', { prefs: { readingSpeed } }),
        motion: reducedMotion => perform('accessibility', { prefs: { reducedMotion } }),
        subtitles: subtitles => { director.savePrefs({ subtitles }); render(); },
        fit, framing: value => { fit = value; document.body.classList.toggle('fit', fit); render(); },
        audio: async () => { await director.toggleAudio(); signatures.delete('hud'); signatures.delete('menu'); render(); },
        volume: (key,value) => director.savePrefs({ [key]: value }),
        fullscreen: async () => {
          try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await document.documentElement.requestFullscreen();
            signatures.delete('menu'); render();
          } catch { notify('Fullscreen is unavailable in this browser'); }
        }
      }});
    }
  );

  // Full Shift Transcript & Shared Log
  const trLog = document.querySelector('#transcript');
  document.querySelector('.choices-panel')?.toggleAttribute('inert', Boolean(surface));
  trLog.hidden = !transcriptOpen;
  if (transcriptOpen) loadShiftHistory(s);
  region('transcript', JSON.stringify([transcriptOpen, historyReturn, x.id, s.transcript, x.dialogue, s.journal, shiftHistory, director.prefs.readingSpeed, reveal.shown, revealDone, s.paused, s.partnerOnline]), () => {
    if (!transcriptOpen) return [];
    const head = el('div', undefined, 'transcript-head');
    head.append(
      el('h3', 'Shift history'),
      keyed(
        btn(
          historyReturn ? '‹ Back' : 'Close',
          returnFromHistory,
          false,
          'ghost'
        ),
        'close-transcript'
      )
    );
    const body = el('div', undefined, 'surface-body');
    if (shiftHistory.pending && !shiftHistory.data) body.append(el('p', 'Loading earlier dialogue and records…', 'muted'));
    if (shiftHistory.error) body.append(el('p', 'Earlier history is unavailable. Recent entries are shown.', 'action-error'), btn('Retry history', () => {
      shiftHistory.retryAt = 0; shiftHistory.key = null; loadShiftHistory(s);
    }));
    if (shiftHistory.data?.limitations?.legacyRetentionLimitReached || s.historyLimitations?.legacyRetentionLimitReached) {
      body.append(el('p', 'This older save may have lost earlier entries under its original history limit. All retained entries are shown.', 'muted'));
    }
    if (shiftHistory.data?.limitations?.legacyTranscriptUnavailable || s.historyLimitations?.legacyTranscriptUnavailable) {
      body.append(el('p', 'This older save predates full dialogue history. Its retained operational log is shown below.', 'muted'));
    }
    const lines = shiftHistory.data?.transcript?.length ? shiftHistory.data.transcript : s.transcript?.length ? s.transcript : s.conv?.history?.length ? s.conv.history : x.dialogue;
    for (const l of lines) {
      const entry = el('article', undefined, 'history-entry');
      entry.append(el('strong', l.speaker, 'history-speaker'));
      if (l.direction && l.kind !== 'action') entry.append(el('p', l.direction, 'silent-action'));
      entry.append(el('p', l.text));
      if (l.translation) entry.append(el('p', l.translation, 'history-translation'));
      body.append(entry);
    }
    body.append(el('h3', 'Clinical & operational log'));
    const journal = shiftHistory.data?.journal ?? s.journal;
    for (const j of journal) {
      const entry = el('p', undefined, 'history-event');
      entry.append(el('time', `${j.time}s`), el('span', j.text));
      body.append(entry);
    }
    if (!journal.length) body.append(el('p', 'No logged events yet.', 'muted'));
    if (x.multiNode && director.prefs.readingSpeed === 'manual' && !revealDone && s.conv?.history?.length) {
      const footer = el('div', undefined, 'history-reading');
      footer.append(keyed(btn(reveal.shown < s.conv.history.length ? 'Continue dialogue' : 'Mark current dialogue read', skipReveal,
        s.paused || !s.partnerOnline || busy, 'primary'), 'history-continue'));
      return [head, body, footer];
    }
    return [head,body];
  });

  // Private Session Invite Lobby
  region('lobby-root', JSON.stringify([s.joined, s.invite, s.id]), () => {
    if (s.joined) return [];
    const mask = el('div', undefined, 'lobby-mask');
    const p = el('section', undefined, 'lobby');
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'Invite your partner');
    p.append(
      el('div', 'PRIVATE LOCAL SESSION', 'eyebrow'),
      el('h2', 'Invite Liv'),
      el('p', 'Michael is ready. Open this invitation in a second browser window on this computer to play as Liv. Both crew members must be connected.')
    );
    const input = el('input', undefined, 'invite');
    input.readOnly = true;
    input.value = location.origin + '/?join=' + s.id + '&invite=' + s.invite;
    input.setAttribute('aria-label', 'Private invitation link');
    p.append(
      input,
      keyed(
        btn(
          'Copy invitation  ↗',
          async () => {
            try {
              await navigator.clipboard.writeText(input.value);
              notify('Invitation copied');
            } catch {
              input.select();
              notify('Copy the selected link');
            }
          },
          false,
          'primary'
        ),
        'copy-invite'
      )
    );
    const w = el('div', undefined, 'waiting');
    w.append(el('span', undefined, 'dot'), el('span', 'Waiting for your partner to join…'));
    p.append(w);
    return [mask, p];
  });
  syncSurface();
}

function renderReview(s) {
  app.dataset.scene = 'ending'; app.dataset.role = s.role;
  document.body.dataset.surface = 'ending';
  document.body.classList.remove('has-activity', 'critical');
  if (endingSession !== s.id) { endingSession = s.id; endingPanel = 'landing'; }
  const reviewSig = JSON.stringify([s.id, s.role, s.nextReplayId, s.outcomes, s.personalHighlights, endingPanel]);
  if (screen === 'review' && signatures.get('review') === reviewSig) return;
  screen = 'review';
  sceneKey = s.id;
  signatures.clear();
  signatures.set('review', reviewSig);
  app.replaceChildren();

  director.setScene({
    assetId: 'E01',
    title: 'End of Shift',
    sceneId: 'review',
    speaker: '',
    critical: false,
    paused: false
  });
  director.handleActionFeedback(null, null, false);
  document.body.classList.remove('work-open', 'in-care', 'care-surface-open', 'surface-open');
  sceneStage.update({ ...s, patient: null, scene: { id: 'ending', asset: null, location: { id: 'station_outside' } } });
  if (endingPanel === 'landing') {
    const closing = el('section', undefined, 'ending-shot');
    closing.append(el('h1', s.personalHighlights?.seriousClinicalTone ? 'A moment of quiet.' : 'Shift complete.'),
      el('p', s.personalHighlights?.seriousClinicalTone ? 'The radio is quiet. Take the time you need.' :
        s.mode === 'pilot' ? 'The receiving team takes over. Time to catch your breath.' : 'The engine settles as the night crew takes over.'));
    const actions = el('div', undefined, 'row');
    actions.append(btn('Review the shift', () => { endingPanel = 'review'; renderReview(s); }),
      btn('Play again', () => { endingPanel = 'replay'; renderReview(s); }));
    closing.append(actions);
    app.append(closing);
    return;
  }

  const seriousOutcome = Boolean(s.personalHighlights?.seriousClinicalTone);
  const p = el('section', undefined, 'review');
  p.append(btn('Return to the closing scene', () => { endingPanel = 'landing'; renderReview(s); }, false, 'ghost'));
  p.append(
    el('div', endingPanel === 'replay' ? 'Play again' : 'Shift review', 'eyebrow'),
    el('h1', endingPanel === 'replay' ? 'Another shift?' : seriousOutcome ? 'A moment to reflect.' : 'Well… relatively normal.'),
    el(
      'p',
      endingPanel === 'replay' ? 'Choose where to return. Your completed shift stays saved.' : 'Review the recorded care and crew moments. Medical outcomes and treatment codes belong to the fictional game model.'
    )
  );

  // 1. Optional Clinical & Teamwork Debrief
  const clinicalDetails = el('details');
  clinicalDetails.name = 'shift-review';
  clinicalDetails.append(el('summary', 'Optional clinical & teamwork debrief'));
  const severityLabels = {
    stable_baseline: 'Benign / haemodynamically stable baseline',
    variable: 'Intermittent / recurring positional drift',
    progressive_instability: 'Progressive underlying preload & vasomotor decline',
    overwhelming: 'Overwhelming underlying severity'
  };

  for (const o of s.outcomes) {
    const card = el('div', undefined, 'debrief-card');
    const routeLabels = {
      loss_on_scene: 'On-scene incident closure',
      loss_in_transit: 'Incident closure after stopping in transit',
      loss_at_bay: 'Receiving-bay incident closure',
      critical_transport: 'Critical transport and receiving transfer'
    };
    const route = routeLabels[o.route];
    const handover = 'Handover classification: ' + (o.handoverStyle || 'standard').replaceAll('_', ' ');
    card.append(
      el(
        'p',
        `Patient (${o.patientName || o.kind}): ${o.outcome} · ${o.route?.startsWith('loss_') ? route : handover}`
      ),
      el(
        'p',
        `Underlying illness severity: ${severityLabels[o.underlyingSeverity] || o.underlyingSeverity}`
      )
    );

    if (o.observationTimeline?.length) {
      const timelineStr = o.observationTimeline.map(ob => `${ob.at}s: ${ob.bp.join('/')} (HR ${ob.hr})`).join(' → ');
      const intervalStr = o.reassessmentIntervals?.length ? ` · Reassessment intervals: ${o.reassessmentIntervals.map(i => i + 's').join(', ')}` : '';
      card.append(el('p', `Measured NIBP timeline: ${timelineStr}${intervalStr}`));
    } else {
      card.append(el('p', 'Measured NIBP timeline: No blood pressure cuff measurements documented.'));
    }

    if (o.enquiriesAsked?.length) {
      card.append(el('p', `Clinical enquiries and exams: ${o.enquiriesAsked.map(key => key.replaceAll('_', ' ')).join(', ')}`));
    }

    for (const t of o.treatmentLog || []) {
      card.append(
        el(
          'p',
          `Protocol entry (${t.phase || 'care'} · ${t.label || t.agent} · ${t.amount} · ${t.route}): ${t.reviewNote || (t.appropriate ? 'matched fictional rules' : 'did not match fictional rules')}`
        )
      );
    }

    if (o.avoidableFactors?.length) {
      card.append(el('p', `Potentially avoidable process factors: ${o.avoidableFactors.join(' ')}`));
    }
    if (o.omissions?.length) card.append(el('p', `Gaps recorded: ${o.omissions.map(key => key.replaceAll('_', ' ')).join(', ')}.`));
    clinicalDetails.append(card);
  }
  clinicalDetails.append(el('p', 'Fictional test model and placeholder agents · not medical advice.', 'muted'));
  if (endingPanel === 'review') p.append(clinicalDetails);

  // 2. Separate Optional Personal Highlights Section (ungraded, never frames neglect as achievement)
  const ph = s.personalHighlights;
  if (ph && endingPanel === 'review') {
    const personalDetails = el('details', undefined, 'personal-details');
    personalDetails.name = 'shift-review';
    personalDetails.append(el('summary', 'Optional personal & crew highlights'));
    const list = el('div', undefined, 'highlight-list');

    if (ph.seriousClinicalTone) {
      list.append(
        el(
          'p',
          'Earlier banter aside, the crew left Notaufnahme focused on the patient outcome and clinical handover review.',
          'muted'
        )
      );
    }

    for (const h of ph.highlights || []) {
      list.append(el('div', h.summary, 'highlight-item'));
    }
    for (const touch of ph.touches || []) {
      if (!ph.highlights?.some(h => h.summary.includes(touch.summary))) {
        list.append(el('div', `Physical comedy: ${touch.summary}`, 'highlight-item'));
      }
    }
    if (ph.jokes?.length) {
      list.append(
        el(
          'p',
          `Remembered running jokes & callbacks: ${ph.jokes.map(j => j.replaceAll('_', ' ')).join(' · ')}`,
          'muted'
        )
      );
    }
    if (!list.childElementCount) {
      list.append(el('p', 'Kept things strictly business on this call.', 'muted'));
    }
    personalDetails.append(list);
    p.append(personalDetails);
  }

  if (endingPanel === 'replay' && s.role === 'michael' && !s.checkpoints?.length) {
    p.append(el('p', 'No replay chapters are available in this save.'), btn('Begin a new shift', () => launchSession({ mode: 'full' }), false, 'primary'));
  } else if (endingPanel === 'replay' && s.role === 'michael') {
    const chapterNames = { '01':'Arrival','02':'Rig readiness','03':'First call','04':'Reset','05':'Break','06':'Major incident','07':'Recovery','08':'Evening call','09':'End of shift','10':'After the shift' };
    const select = el('select');
    select.setAttribute('aria-label', 'Select replay chapter');
    for (const c of s.checkpoints) {
      const opt = el('option', `${Number(c)} · ${chapterNames[c] || 'Chapter'}`);
      opt.value = c;
      select.append(opt);
    }
    const variant = el('select');
    variant.setAttribute('aria-label', 'Select case variant');
    function populateVariants() {
      variant.replaceChildren();
      const def = el('option', 'Same case');
      def.value = '';
      variant.append(def);
      const random = el('option', 'New random variation'); random.value = '__random__'; variant.append(random);
      for (const v of s.replayVariants?.[select.value] || []) {
        const opt = el('option', v.label);
        opt.value = v.id;
        variant.append(opt);
      }
    }
    select.onchange = populateVariants;
    populateVariants();

    const startReplay = async (newSeed, caseVariant = null) => {
      if (busy) return;
      if (await confirmPendingBeforeAction() || busy) return;
      busy = true;
      try {
        save(await api('replay', { chapter: select.value, newSeed, caseVariant }));
        await refreshState();
        screen = '';
        render();
      } catch (e) {
        notify(e.message);
      } finally {
        busy = false;
        render();
      }
    };

    const row = el('div', undefined, 'replay-form');
    const chapterLabel = el('label', 'Chapter'); chapterLabel.append(select);
    const caseLabel = el('label', 'Case or variation'); caseLabel.append(variant);
    row.append(chapterLabel, caseLabel, btn('Play this chapter', () => startReplay(variant.value === '__random__', variant.value && variant.value !== '__random__' ? variant.value : null), false, 'primary'));
    p.append(row);
  } else if (endingPanel === 'replay') {
    const row = el('div', undefined, 'row');
    if (s.nextReplayId) {
      row.append(
        btn(
          'Join host replay  →',
          async () => {
            if (busy) return;
            if (await confirmPendingBeforeAction() || busy) return;
            busy = true;
            try {
              save(await api('follow-replay', {}));
              await refreshState();
              screen = '';
              render();
            } catch (e) {
              notify(e.message);
            } finally {
              busy = false;
              render();
            }
          },
          false,
          'primary'
        )
      );
    } else {
      row.append(el('p', 'Waiting for host if you want to replay another case variant.', 'muted'));
    }
    p.append(row);
  }
  if (endingPanel === 'review') p.append(btn('Play again', () => { endingPanel = 'replay'; renderReview(s); }, false, 'primary'));
  const reviewBack = p.firstElementChild;
  const reviewBody = el('div', undefined, 'surface-body');
  reviewBody.append(...Array.from(p.children).slice(1));
  p.replaceChildren(reviewBack, reviewBody);
  app.append(p);
}

async function fallbackRefresh() {
  if (!auth || busy || polling || streamConnected) return;
  polling = true;
  try {
    await refreshState();
    render();
  } catch (e) {
    notify(e.message);
  } finally {
    polling = false;
  }
}

async function refreshState() {
  const requestAuth = auth;
  if (!requestAuth?.id) return;
  const next = await api('state', undefined, requestAuth);
  if (auth === requestAuth) state = acceptFullState(state, next, requestAuth.id);
}

document.addEventListener('keydown', e => {
  if (!state || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.repeat && !['ArrowDown','ArrowUp'].includes(e.key)) return;
  const tag = document.activeElement?.tagName;
  const inFormField = ['INPUT', 'SELECT', 'TEXTAREA'].includes(tag);
  if (e.key === 'Tab' && activeSurface()) {
    const modal = activeSurface();
    const focusable = [...modal.querySelectorAll('button:not(:disabled), select:not(:disabled), input:not(:disabled), a[href], summary, canvas[tabindex="0"]'), ...document.querySelectorAll('#work-caption:not([hidden]) button')]
      .filter(node => node.getClientRects().length && !node.closest('[inert]'));
    const first = focusable[0];
    const last = focusable.at(-1);
    if (e.shiftKey && (document.activeElement === first || !focusable.includes(document.activeElement))) {
      e.preventDefault(); last?.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !focusable.includes(document.activeElement))) {
      e.preventDefault(); first?.focus();
    }
    return;
  }

  if (e.key === 'Escape') {
    if (state.finished) return;
    e.preventDefault();
    if (surface === 'transcript' && historyReturn) {
      returnFromHistory();
    } else if (surface) showSurface(null);
    else showSurface('menu');
    if (!surface && !document.querySelector('.work-launch:focus')) {
      (document.querySelector('.work-launch') || document.querySelector('[data-focus="menu"]'))?.focus();
    }
    return;
  }

  if (surface || inFormField || state.finished || !state.joined || busy) return;

  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const cards = [...document.querySelectorAll('.choices button:not(:disabled)')];
    if (cards.length) {
      e.preventDefault();
      const idx = cards.indexOf(document.activeElement);
      const nextIdx = e.key === 'ArrowDown' ? (idx + 1) % cards.length : (idx - 1 + cards.length) % cards.length;
      cards[nextIdx].focus();
      return;
    }
  }

  if ((e.key === 'c' || e.key === 'C') && tag !== 'BUTTON' && state.patient) {
    e.preventDefault();
    showSurface('monitor');
    return;
  }

  if ((e.key === 'm' || e.key === 'M') && tag !== 'BUTTON') {
    e.preventDefault();
    director.toggleAudio().then(() => {
      signatures.delete('hud');
      signatures.delete('menu');
      render();
    });
    return;
  }

  if ((e.key === 't' || e.key === 'T') && tag !== 'BUTTON') {
    e.preventDefault();
    showSurface('transcript');
    return;
  }

  if (state.paused || !state.partnerOnline) return;
  if (/^[1-9]$/.test(e.key)) {
    const o = state.scene?.choices?.[Number(e.key) - 1];
    if (o && !state.ready && !(state.scene?.multiNode && !syncReveal(state))) {
      e.preventDefault();
      if (state.scene.turnBased) {
        if (state.turn === state.role || state.turn === 'joint') {
          perform('reply', {
            choice: o.id,
            ...(state.conv ? { nodeId: state.conv.nodeId, nodeRev: state.conv.nodeRev } : {})
          });
        }
      } else {
        perform('choose', { choice: o.id });
      }
    }
  } else if (
    e.key === 'Enter' &&
    tag !== 'BUTTON' &&
    !state.scene?.turnBased &&
    state.choice &&
    !state.ready &&
    !state.pending
  ) {
    e.preventDefault();
    perform('ready');
  }
});

const q = new URLSearchParams(location.search);
try {
  if (q.has('join') && q.has('invite')) {
    transport.clearPending();
    history.replaceState({}, '', location.pathname);
    save(await api('join', { invite: q.get('invite') }, { id: q.get('join') }));
  }
  let manifest = {};
  try {
    manifest = await fetch('/media.json').then(r => r.json());
  } catch {}
  const assetList = await fetch('/asset-map').then(r => r.json());
  assets = Object.fromEntries(assetList.map(x => [x.id, x]));
  director.configure(manifest, assets);
} catch (e) {
  notify(e.message);
}

director.setScene({ assetId: 'E01', title: 'A Perfectly Normal Shift', sceneId: 'welcome' });

async function launchSession(payload) {
  if (busy) return;
  if (await confirmPendingBeforeAction() || busy) return;
  busy = true;
  render();
  try {
    save(await api('create', payload, {}));
    await refreshState();
    render();
  } catch (e) {
    notify(e.message);
  } finally {
    busy = false;
    render();
  }
}

for (const [id, mode] of [
  ['create', 'full'],
  ['opening', 'opening'],
  ['pilot', 'pilot']
]) {
  document.querySelector('#' + id)?.addEventListener('click', () => launchSession({ mode }));
}

document.querySelector('#create-custom')?.addEventListener('click', () =>
  launchSession({
    mode: 'full',
    caseVariants: {
      fall: document.querySelector('#sel-fall')?.value,
      trauma: document.querySelector('#sel-trauma')?.value,
      traumaBackupMode: document.querySelector('#sel-backup')?.value,
      evening: document.querySelector('#sel-evening')?.value
    }
  })
);

document.querySelector('#practice-chapter')?.addEventListener('click', () =>
  launchSession({
    mode: 'practice_chapter',
    chapter: document.querySelector('#sel-chapter')?.value || '02'
  })
);

document.querySelector('#practice-incident')?.addEventListener('click', () =>
  launchSession({
    mode: 'practice_incident',
    incident: document.querySelector('#sel-incident')?.value || 'fall'
  })
);

if (auth) {
  await sendHeartbeat();
  await fallbackRefresh();
  connectStream();
}
if (transport.pending()) {
  try { await recoverPendingRequest(); render(); }
  catch (error) { notify(error.message); }
}
launchReady = true;
syncLaunchControls();
setInterval(fallbackRefresh, 2500);
setInterval(sendHeartbeat, 4000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sendHeartbeat();});
