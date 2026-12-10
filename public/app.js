import { MediaDirector } from './media_director.js';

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

let auth = null;
try {
  auth = JSON.parse(sessionStorage.getItem('shift_auth_v03') || 'null');
} catch {}

let state = null;
let assets = {};
let busy = false;
let polling = false;
let epoch = 0;
let sceneKey = '';
let lineIndex = 0;
let lineTimer = null;
let menuOpen = false;
let transcriptOpen = false;
let clinicalOpen = true;
let clinicalTab = 'actions';
let treatmentOpen = false;
let activeAgent = '';
let activeAmount = '';
let activeRoute = '';
let fit = false;
let screen = '';
let toastTimer = null;

const signatures = new Map();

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
  const a = override || auth;
  const r = await fetch('/api/' + route + (a?.id ? '?id=' + encodeURIComponent(a.id) : ''), {
    method: data === undefined ? 'GET' : 'POST',
    headers: {
      ...(a?.token ? { Authorization: 'Bearer ' + a.token } : {}),
      ...(data === undefined ? {} : { 'Content-Type': 'application/json' })
    },
    body: data === undefined ? undefined : JSON.stringify(data)
  });
  const j = await r.json();
  if (!r.ok) throw Error(j.error || 'Request failed');
  return j;
}

function save(a) {
  auth = a;
  epoch++;
  sessionStorage.setItem('shift_auth_v03', JSON.stringify(a));
}

function region(id, signature, build) {
  const node = document.getElementById(id);
  if (!node || signatures.get(id) === signature) return;
  signatures.set(id, signature);

  const focused = document.activeElement;
  const focusKey = node.contains(focused) ? focused?.dataset?.focus : undefined;
  const scroll = node.scrollTop;

  node.replaceChildren(...build());
  node.scrollTop = scroll;

  if (focusKey) {
    const target = [...node.querySelectorAll('[data-focus]')].find(e => e.dataset.focus === focusKey);
    if (target && !target.disabled) {
      target.focus({ preventScroll: true });
    }
  }
}

async function perform(type, extra = {}) {
  if (busy || !state) return;
  busy = true;
  epoch++;
  try {
    if (type === 'reply' || type === 'choose' || type === 'ready') {
      director.playCue('dialogue');
    }
    state = await api('action', { type, scene: state.scene?.id, ...extra });
    render();
  } catch (e) {
    notify(e.message);
  } finally {
    busy = false;
  }
}

function scheduleAutoLine(x) {
  clearTimeout(lineTimer);
  if (!x || x.dialogue.length <= 1 || state?.beat?.length || state?.paused) return;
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
    ['bottom', 'bottom'],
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
  cl.append(live, drawer);
}

function updateClinicalLive(s, x) {
  const cl = document.getElementById('clinical');
  if (!cl) return;
  const hasPatient = Boolean(s.patient);
  const hasTasks = x.tasks.length > 0;
  cl.hidden = !hasPatient && (!clinicalOpen || !hasTasks);
  if (cl.hidden) return;

  region('clinical-live', JSON.stringify([hasPatient, clinicalOpen]), () => {
    const head = el('div', undefined, 'clinical-title');
    const left = el('div', undefined, 'clinical-heading');
    left.append(el('h3', hasPatient ? 'Patient monitor' : 'Equipment & tasks'));
    if (hasPatient) left.append(el('span', 'Sim', 'sim-tag'));
    const toggleBtn = keyed(
      btn(
        clinicalOpen ? '−' : '+',
        () => {
          clinicalOpen = !clinicalOpen;
          render();
        },
        false,
        'ghost'
      ),
      'clinical-collapse'
    );
    toggleBtn.setAttribute('aria-label', clinicalOpen ? 'Collapse medical tools' : 'Expand medical tools');
    toggleBtn.setAttribute('aria-expanded', String(clinicalOpen));
    head.append(left, toggleBtn);

    const nodes = [head];
    if (hasPatient) {
      const meta = el('div', undefined, 'clinical-meta-row');
      const clockEl = el('span', '');
      clockEl.id = 'cl-clock';
      const bpAgeEl = el('span', '');
      bpAgeEl.id = 'cl-bp-age';
      meta.append(clockEl, bpAgeEl);

      const trace = el('div', undefined, 'trace');
      trace.setAttribute('aria-hidden', 'true');
      trace.innerHTML =
        '<svg viewBox="0 0 300 32"><path d="M0 22H17L24 18L29 22H40L45 27L51 3L56 30L62 22H88Q102 8 116 22H145L152 18L157 22H168L173 27L179 3L184 30L190 22H216Q230 8 244 22H300"/></svg><span class="trace-sweep"></span><em class="trace-tag">decorative</em>';

      const stats = el('div', undefined, 'stats');
      for (const [key, label] of [
        ['hr', 'HR'],
        ['spo2', 'SpO₂'],
        ['rr', 'RR'],
        ['bp', 'Last BP']
      ]) {
        const box = el('div', undefined, 'stat');
        box.dataset.vital = key;
        const val = el('b', '—');
        val.id = 'cl-v-' + key;
        box.append(el('small', label), val);
        stats.append(box);
      }

      const cueEl = el('p', '', 'notice');
      cueEl.id = 'cl-cue';

      const confirmEl = el('div', '', 'action-confirm');
      confirmEl.id = 'cl-confirm';
      confirmEl.hidden = true;

      const progressEl = el('p', '', 'panel-note');
      progressEl.id = 'cl-progress';
      progressEl.hidden = true;

      nodes.push(meta, trace, stats, cueEl, confirmEl, progressEl);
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

  // Update dynamic text fields in-place without recreating any buttons
  if (hasPatient) {
    const p = s.patient;
    const clockEl = document.getElementById('cl-clock');
    if (clockEl) {
      clockEl.textContent = `Sim ${s.clockSeconds}s · ${s.paused || !s.partnerOnline ? 'paused' : 'active'}`;
    }
    const bpAgeEl = document.getElementById('cl-bp-age');
    if (bpAgeEl) {
      bpAgeEl.textContent = p.measurementAge !== null ? `BP ${p.measurementAge}s ago` : 'BP unmeasured';
    }
    const vHr = document.getElementById('cl-v-hr');
    if (vHr) vHr.textContent = `${p.hr}`;
    const vSpo2 = document.getElementById('cl-v-spo2');
    if (vSpo2) vSpo2.textContent = `${p.spo2}%`;
    const vRr = document.getElementById('cl-v-rr');
    if (vRr) vRr.textContent = `${p.rr}`;
    const vBp = document.getElementById('cl-v-bp');
    if (vBp) vBp.textContent = p.bp ? p.bp.join('/') : '—';

    const cueEl = document.getElementById('cl-cue');
    if (cueEl) {
      cueEl.textContent = p.cues || '';
      cueEl.className = 'notice' + (p.critical ? ' urgent' : '');
    }
  }

  const confirmEl = document.getElementById('cl-confirm');
  if (confirmEl) {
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
    if (s.partnerPending) parts.push(`${s.partnerPending.actor}: ${s.partnerPending.label} (${s.partnerPending.remaining}s)`);
    if (parts.length) {
      progressEl.hidden = false;
      progressEl.textContent = parts.join(' · ');
    } else {
      progressEl.hidden = true;
    }
  }
}

function render() {
  if (!state) return;
  const s = state;
  if (s.finished) {
    clearTimeout(lineTimer);
    renderReview(s);
    return;
  }

  shell();
  const x = s.scene;
  const nextKey = s.id + '|' + x.id;
  if (nextKey !== sceneKey) {
    sceneKey = nextKey;
    lineIndex = 0;
    treatmentOpen = false;
    activeAgent = '';
    activeAmount = '';
    activeRoute = '';
    transcriptOpen = false;
    clinicalTab = 'actions';
    clinicalOpen = Boolean(s.patient) || x.tasks.length > 0;
    signatures.clear();
    scheduleAutoLine(x);
  }
  lineIndex = Math.min(lineIndex, Math.max(0, x.dialogue.length - 1));

  document.body.classList.toggle('in-care', Boolean(s.patient));
  document.body.classList.toggle('critical', Boolean(s.patient?.critical));

  const activeLine = s.beat?.filter(b => b.kind !== 'reaction').at(-1) || x.dialogue[lineIndex];
  director.setScene({
    assetId: x.asset,
    title: x.title,
    sceneId: x.id,
    speaker: activeLine?.speaker,
    critical: Boolean(s.patient?.critical),
    paused: Boolean(s.paused || !s.partnerOnline)
  });
  director.handleActionFeedback(s.lastAction, s.pending?.task || s.partnerPending?.task || null);

  const missingDesc = document.getElementById('missing-desc');
  if (missingDesc) missingDesc.textContent = x.description || 'Location reference pending · cooperative scene active';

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
      x.chapter,
      x.chapterTitle,
      x.clock,
      s.role,
      s.partnerOnline,
      s.joined,
      s.paused,
      menuOpen,
      clinicalOpen,
      Boolean(s.patient),
      Boolean(x.tasks.length),
      audioActive
    ]),
    () => {
      const left = el('div', undefined, 'chapter');
      const meta = el('div', undefined, 'chapter-meta');
      const topRow = el('div', undefined, 'chapter-top-row');
      const sceneInline = el('span', `${x.id} · ${x.title}`, 'scene-inline');
      sceneInline.id = 'scene-label';
      topRow.append(el('span', 'FRANKFURT · EPISODE 02', 'eyebrow'), sceneInline);
      meta.append(topRow, el('div', x.chapterTitle, 'chapter-title'));
      left.append(el('span', x.chapter, 'chapter-no'), meta);

      const right = el('div', undefined, 'hud-right');
      right.append(el('span', x.clock, 'pill'));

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

      const soundBtn = keyed(
        btn(
          audioActive ? '🔊 Sound' : '🔇 Sound',
          async () => {
            await director.toggleAudio();
            signatures.delete('hud');
            signatures.delete('menu');
            render();
          },
          false,
          'icon-btn'
        ),
        'hud-sound'
      );
      soundBtn.setAttribute('aria-pressed', String(audioActive));
      right.append(soundBtn);

      if (s.patient || x.tasks.length) {
        const toolsBtn = keyed(
          btn(
            clinicalOpen ? 'Hide tools' : 'Clinical tools',
            () => {
              clinicalOpen = !clinicalOpen;
              render();
            },
            false,
            'icon-btn'
          ),
          'tools'
        );
        toolsBtn.setAttribute('aria-expanded', String(clinicalOpen));
        right.append(toolsBtn);
      }

      const menuBtn = keyed(
        btn(
          menuOpen ? 'Close menu' : '☰ Menu',
          () => {
            menuOpen = !menuOpen;
            if (menuOpen) transcriptOpen = false;
            render();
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

  // Permanent monitor + non-destructive live update + contextual tools drawer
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
        s.joined,
        x.tasks,
        Boolean(s.patient),
        Boolean(s.patient?.treatment),
        s.patient?.findings,
        s.patient?.observations,
        s.patient?.interventions
      ]),
      () => {
        if (!clinicalOpen) return [];
        const nodes = [];
        if (s.patient) {
          const findingCount =
            (s.patient.findings?.length || 0) +
            (s.patient.observations?.length || 0) +
            (s.patient.interventions?.length || 0);
          const tabs = el('div', undefined, 'clinical-tabs');
          tabs.append(
            keyed(
              btn(
                `Actions (${x.tasks.length})`,
                () => {
                  clinicalTab = 'actions';
                  render();
                },
                false,
                'tab-btn' + (clinicalTab === 'actions' ? ' active' : '')
              ),
              'tab-actions'
            ),
            keyed(
              btn(
                `Record (${findingCount})`,
                () => {
                  clinicalTab = 'record';
                  render();
                },
                false,
                'tab-btn' + (clinicalTab === 'record' ? ' active' : '')
              ),
              'tab-record'
            )
          );
          nodes.push(tabs);
        }

        if (!s.patient || clinicalTab === 'actions') {
          const tasks = el('div', undefined, 'task-list' + (x.tasks.length >= 4 ? ' compact-grid' : ''));
          for (const t of x.tasks) {
            const prefix = t.done ? '✓ ' : t.busy ? '… ' : '';
            const b = keyed(
              btn(
                prefix + t.label,
                () => perform('task', { task: t.id }),
                !s.joined || Boolean(s.pending) || t.done || t.busy,
                t.done ? 'task-done' : ''
              ),
              'task-' + t.id
            );
            tasks.append(b);
          }
          if (!x.tasks.length) {
            tasks.append(el('p', 'Monitoring active · no extra actions in this beat.', 'empty-tasks'));
          }
          nodes.push(tasks);

          if (s.patient?.treatment) {
            const txBtn = keyed(
              btn(
                treatmentOpen ? 'Close test formulary' : 'Formulary · coded test options',
                () => {
                  treatmentOpen = !treatmentOpen;
                  render();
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
          for (const f of s.patient.findings || []) {
            const row = el('div', undefined, 'finding-row');
            row.append(el('strong', `${f.label} · ${f.actor} (${f.at}s)`), el('span', f.detail));
            rec.append(row);
          }
          if (s.patient.observations?.length) {
            const obsRow = el('div', undefined, 'finding-row');
            obsRow.append(
              el('strong', 'Timestamped BP & Pulse Log'),
              el(
                'span',
                s.patient.observations
                  .map(o => `${o.at}s: ${o.bp.join('/')} · HR ${o.hr}`)
                  .join('  |  ')
              )
            );
            rec.append(obsRow);
          }
          for (const iv of s.patient.interventions || []) {
            const row = el('div', undefined, 'finding-row');
            row.append(
              el('strong', `Simulated Entry · ${iv.actor} (${iv.at}s)`),
              el('span', `${iv.label} (${iv.amount} · ${iv.route})`)
            );
            rec.append(row);
          }
          if (!rec.childElementCount) {
            rec.append(el('p', 'No history, physical findings or BP recorded yet.', 'empty-tasks'));
          }
          nodes.push(rec);
        }
        return nodes;
      }
    );
  }

  // Separate contextual formulary overlay (Liv in 08.09) — preserves <select> focus across changes & polls
  const tr = document.querySelector('#treatment-root');
  tr.hidden = !treatmentOpen || !s.patient?.treatment;
  region(
    'treatment-root',
    JSON.stringify([
      x.id,
      Boolean(s.patient?.treatment),
      treatmentOpen,
      activeAgent,
      activeAmount,
      activeRoute,
      Boolean(s.pending),
      s.joined
    ]),
    () => {
      if (tr.hidden) return [];
      const box = el('div', undefined, 'formulary');
      box.setAttribute('role', 'region');
      box.setAttribute('aria-label', 'Fictional test formulary');

      const head = el('div', undefined, 'formulary-head');
      head.append(
        el('h3', 'Test formulary'),
        keyed(
          btn(
            'Close',
            () => {
              treatmentOpen = false;
              render();
            },
            false,
            'ghost'
          ),
          'formulary-close'
        )
      );
      box.append(head, el('p', 'Fictional agents & dose codes. Not clinical guidance.', 'panel-note'));

      const makeSelect = (label, focusKey, items, value, cb) => {
        const wrap = el('label', label, 'form-field');
        const sel = keyed(el('select'), focusKey);
        const blank = el('option', 'Select…');
        blank.value = '';
        sel.append(blank);
        for (const o of items) {
          const opt = el('option', typeof o === 'string' ? o : o.label);
          opt.value = typeof o === 'string' ? o : o.id;
          sel.append(opt);
        }
        sel.value = value;
        sel.onchange = () => cb(sel.value);
        wrap.append(sel);
        return wrap;
      };

      const selectedSpec = s.patient.treatment.find(v => v.id === activeAgent);
      box.append(
        makeSelect('Option', 'formulary-agent', s.patient.treatment, activeAgent, v => {
          activeAgent = v;
          activeAmount = selectedSpec?.id === v ? activeAmount : '';
          activeRoute = selectedSpec?.id === v ? activeRoute : '';
          const nextSpec = s.patient.treatment.find(item => item.id === v);
          if (nextSpec?.amounts?.length === 1) activeAmount = nextSpec.amounts[0];
          if (nextSpec?.routeOptions?.length === 1) activeRoute = nextSpec.routeOptions[0];
          render();
        })
      );

      if (selectedSpec) {
        box.append(
          el('p', selectedSpec.reference, 'panel-note'),
          makeSelect('Dose / code', 'formulary-amount', selectedSpec.amounts, activeAmount, v => {
            activeAmount = v;
            render();
          }),
          makeSelect('Route / mode', 'formulary-route', selectedSpec.routeOptions, activeRoute, v => {
            activeRoute = v;
            render();
          }),
          keyed(
            btn(
              'Record simulated entry',
              () => perform('treatment', { agent: activeAgent, amount: activeAmount, route: activeRoute }),
              !activeAmount || !activeRoute || Boolean(s.pending) || !s.joined,
              'primary'
            ),
            'formulary-submit'
          )
        );
      }
      return [box];
    }
  );

  // Bottom Cinematic Dialogue + Choice Cards
  region(
    'bottom',
    JSON.stringify([
      x.id,
      x.dialogue,
      x.joint,
      x.jointPartnerChoice,
      lineIndex,
      s.joined,
      s.choice,
      s.ready,
      s.otherReady,
      Boolean(s.pending),
      s.turn,
      s.beat,
      director.prefs.subtitles
    ]),
    () => {
      const d = el('section', undefined, 'dialogue-wrap');
      const spokenBeats = (s.beat || []).filter(b => b.kind !== 'reaction');
      const reactionBeat = (s.beat || []).find(b => b.kind === 'reaction');

      if (spokenBeats.length > 1) {
        const prev = spokenBeats[0];
        const hist = el('div', undefined, 'beat-history');
        hist.append(el('strong', prev.speaker), el('span', prev.text));
        d.append(hist);
      }

      const currentLine = spokenBeats.at(-1) || x.dialogue[lineIndex];
      if (currentLine) {
        const spkLower = currentLine.speaker.toLowerCase();
        const spkCls = 'speaker' + (spkLower === 'michael' ? ' michael' : spkLower === 'scene' ? ' scene' : '');
        d.append(el('span', currentLine.speaker, spkCls), el('p', currentLine.text, 'line'));
        if (currentLine.translation && director.prefs.subtitles) {
          d.append(el('p', currentLine.translation, 'translation'));
        }
      }

      if (reactionBeat) {
        d.append(el('p', reactionBeat.text, 'reaction-banner'));
      }

      const tools = el('div', undefined, 'dialogue-tools');
      if (x.dialogue.length > 1 && !spokenBeats.length) {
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
          el('span', `${lineIndex + 1} / ${x.dialogue.length}`, 'counter'),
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
            transcriptOpen ? 'Close log' : 'Transcript',
            () => {
              transcriptOpen = !transcriptOpen;
              if (transcriptOpen) menuOpen = false;
              render();
            },
            false,
            'ghost'
          ),
          'transcript'
        )
      );
      d.append(tools);

      const p = el('section', undefined, 'choices-panel');
      if (x.turnBased) {
        const own = s.turn === s.role;
        const label = el('div', undefined, 'turn-label');
        const statusWrap = el('span', undefined, 'turn-status');
        statusWrap.append(
          el('span', undefined, 'turn-dot'),
          el(
            'span',
            own
              ? 'Your turn to respond'
              : s.turn
                ? `${s.turn === 'liv' ? 'Liv' : 'Michael'} is choosing`
                : 'Moment playing out…'
          )
        );
        label.append(statusWrap);
        p.append(label);

        if (own) {
          const opts = el('div', undefined, 'choices');
          x.choices.forEach((o, i) => {
            const b = keyed(
              btn('', () => perform('reply', { choice: o.id }), !s.joined || Boolean(s.pending), 'choice cinematic-choice'),
              'choice-' + o.id
            );
            b.append(el('span', String(i + 1), 'key'), el('span', o.text));
            b.style.setProperty('--stagger', `${i * 55}ms`);
            opts.append(b);
          });
          p.append(opts);
          if (s.pending) p.append(el('p', 'Completing your clinical action…', 'hint'));
        } else if (s.turn) {
          p.append(
            el(
              'p',
              s.patient ? 'Clinical monitor and actions remain available while your partner responds.' : '',
              'hint'
            )
          );
        }
        return [d, p];
      }

      // Simultaneous or Joint Decision scene
      const heading = el('div', undefined, 'choices-heading');
      heading.append(
        el('span', x.joint ? 'Joint decision · shared options' : s.ready ? 'Response locked' : 'Your response'),
        el('span', s.otherReady ? 'Partner confirmed' : '')
      );
      p.append(heading);

      if (x.joint && x.jointPartnerChoice) {
        const partnerName = s.role === 'liv' ? 'Michael' : 'Liv';
        p.append(el('div', `${partnerName} proposes: “${x.jointPartnerChoice}”`, 'joint-proposal'));
      }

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
            !s.joined || s.ready,
            'choice cinematic-choice' + (selected ? ' selected' : '')
          ),
          'choice-' + o.id
        );
        b.setAttribute('aria-pressed', String(selected));
        b.style.setProperty('--stagger', `${i * 55}ms`);
        b.append(el('span', String(i + 1), 'key'), el('span', o.text));
        choices.append(b);
      });
      p.append(choices);

      const confirm = keyed(
        btn(
          s.ready ? 'Waiting for partner…' : x.joint ? 'Confirm joint approach  →' : 'Confirm and continue  →',
          () => perform('ready'),
          !s.joined || !s.choice || s.ready || Boolean(s.pending),
          'primary confirm'
        ),
        'confirm'
      );
      p.append(confirm);
      if (!s.joined || s.pending) {
        p.append(
          el('p', !s.joined ? 'Invite your partner to begin.' : 'Completing clinical action before advancing…', 'hint')
        );
      }
      return [d, p];
    }
  );

  // Shift Menu (Accessibility, Pause, Framing, Reading Speed, Reduced Motion, Subtitles, Adaptive Audio Mix)
  const menu = document.querySelector('#menu');
  menu.hidden = !menuOpen;
  region(
    'menu',
    JSON.stringify([
      menuOpen,
      s.ownPause,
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
      const prefs = director.prefs;
      const nodes = [
        el('div', 'SHIFT & ACCESSIBILITY MENU', 'label'),
        keyed(
          btn(s.ownPause ? 'Resume clinical clock' : 'Pause shift clock', () => perform('pause', { value: !s.ownPause })),
          'pause'
        ),
        keyed(
          btn(fit ? 'Framing: full image (letterbox)' : 'Framing: edge-to-edge cinema', () => {
            fit = !fit;
            document.body.classList.toggle('fit', fit);
            render();
          }),
          'fit'
        ),
        keyed(
          btn(prefs.reducedMotion ? 'Motion: reduced (instant cuts)' : 'Motion: film transitions', () => {
            director.savePrefs({ reducedMotion: !prefs.reducedMotion });
            render();
          }),
          'motion-toggle'
        ),
        keyed(
          btn(prefs.subtitles ? 'English subtitles: shown' : 'English subtitles: hidden', () => {
            director.savePrefs({ subtitles: !prefs.subtitles });
            render();
          }),
          'subtitles-toggle'
        ),
        keyed(
          btn(document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen', async () => {
            try {
              if (document.fullscreenElement) await document.exitFullscreen();
              else await document.documentElement.requestFullscreen();
              signatures.delete('menu');
              render();
            } catch {
              notify('Fullscreen not available in this browser');
            }
          }),
          'fullscreen'
        )
      ];

      // Reading speed controls
      const speedSec = el('div', undefined, 'menu-section');
      speedSec.append(el('div', 'Dialogue reading pace', 'panel-note'));
      const speedRow = el('div', undefined, 'speed-row');
      for (const [key, label] of [
        ['relaxed', 'Relaxed'],
        ['normal', 'Normal'],
        ['fast', 'Brisk']
      ]) {
        speedRow.append(
          keyed(
            btn(
              label,
              () => {
                director.savePrefs({ readingSpeed: key });
                scheduleAutoLine(x);
                render();
              },
              false,
              prefs.readingSpeed === key ? 'active' : ''
            ),
            'speed-' + key
          )
        );
      }
      speedSec.append(speedRow);
      nodes.push(speedSec);

      // Opt-in Procedural Audio & Volume Sliders
      const audioSec = el('div', undefined, 'menu-section');
      audioSec.append(
        keyed(
          btn(
            !prefs.audioEnabled
              ? 'Enable ambient & monitor audio'
              : prefs.muted
                ? 'Unmute synthesized audio'
                : 'Mute synthesized audio',
            async () => {
              await director.toggleAudio();
              signatures.delete('hud');
              signatures.delete('menu');
              render();
            }
          ),
          'menu-audio-toggle'
        )
      );

      const makeSlider = (label, key, val) => {
        const row = el('label', undefined, 'slider-row');
        const range = keyed(el('input'), 'slider-' + key);
        range.type = 'range';
        range.min = '0';
        range.max = '100';
        range.value = String(Math.round(val * 100));
        const pct = el('span', `${Math.round(val * 100)}%`);
        range.oninput = () => {
          const num = Number(range.value) / 100;
          pct.textContent = `${range.value}%`;
          director.savePrefs({ [key]: num });
        };
        row.append(el('span', label), range, pct);
        return row;
      };

      audioSec.append(
        makeSlider('Master', 'masterVolume', prefs.masterVolume),
        makeSlider('Ambience', 'ambientVolume', prefs.ambientVolume),
        makeSlider('Monitor cues', 'cueVolume', prefs.cueVolume),
        el('p', 'Procedural Web Audio synthesis · zero character voices.', 'panel-note')
      );
      nodes.push(audioSec);

      nodes.push(
        keyed(
          btn('Transcript & shared events', () => {
            transcriptOpen = !transcriptOpen;
            menuOpen = false;
            render();
          }),
          'open-log'
        ),
        el('p', `Reference asset: ${x.asset || 'location placeholder'} · Fictional simulation`, 'panel-note')
      );
      return nodes;
    }
  );

  // Scene Transcript & Shared Log
  const trLog = document.querySelector('#transcript');
  trLog.hidden = !transcriptOpen;
  region('transcript', JSON.stringify([transcriptOpen, x.id, x.dialogue, s.beat, s.journal]), () => {
    if (!transcriptOpen) return [];
    const head = el('div', undefined, 'transcript-head');
    head.append(
      el('h3', 'Scene transcript'),
      keyed(
        btn(
          'Close',
          () => {
            transcriptOpen = false;
            render();
          },
          false,
          'ghost'
        ),
        'close-transcript'
      )
    );
    const a = [head];
    for (const l of x.dialogue) {
      a.push(el('p', `${l.speaker}: ${l.text}`));
      if (l.translation) a.push(el('p', l.translation, 'muted'));
    }
    for (const b of s.beat || []) {
      a.push(el('p', `${b.speaker}: ${b.text}`));
    }
    a.push(el('h3', 'Recent shared events'));
    for (const j of s.journal) {
      a.push(el('p', `[${j.time}s] ${j.text}`));
    }
    if (!s.journal.length) a.push(el('p', 'No shared events yet.', 'muted'));
    return a;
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
      el('p', 'Open this single-use link in a separate private browser window to play Liv alongside Michael.')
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
}

function renderReview(s) {
  const reviewSig = JSON.stringify([s.id, s.role, s.nextReplayId, s.outcomes]);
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
  director.handleActionFeedback(null, null);

  const p = el('section', undefined, 'review');
  p.append(
    el('div', s.mode === 'pilot' ? 'PILOT COMPLETE · CHAPTER 08' : 'END OF SHIFT · EPISODE 02', 'eyebrow'),
    el('h1', 'Well… relatively normal.'),
    el(
      'p',
      'End-of-sequence summary. Clinical outcomes below reflect a fictional prototype state model pending qualified clinical review.'
    )
  );

  const details = el('details');
  details.append(el('summary', 'Optional clinical & teamwork debrief'));
  const severityLabels = {
    stable_baseline: 'Stable underlying course',
    variable: 'Variable / recurring symptom course',
    progressive_instability: 'Progressive underlying deterioration',
    overwhelming: 'Overwhelming underlying severity'
  };

  for (const o of s.outcomes) {
    const card = el('div', undefined, 'debrief-card');
    card.append(
      el(
        'p',
        `Case (${o.kind}): ${o.outcome} · Underlying course: ${severityLabels[o.underlyingSeverity] || o.underlyingSeverity}`
      ),
      el(
        'p',
        `Process & teamwork: ${o.observationCount ?? 0} BP check(s) logged · Handover: ${(o.handoverStyle || 'standard').replaceAll('_', ' ')}`
      )
    );
    const notes = [];
    if (o.delay) notes.push('delayed reassessment interval (>35s during change)');
    if (o.missedPriorities?.includes('mentioned_cue_not_verified')) notes.push('spoken cue went unverified');
    if (o.missedPriorities?.includes('escalation_not_pre_alerted')) notes.push('receiving escalation not pre-alerted');
    if (o.omissions?.length) notes.push(`omitted: ${o.omissions.join(', ')}`);
    if (o.complaint) notes.push('patient noted crew distraction during delayed check');
    card.append(
      el(
        'p',
        notes.length
          ? `Avoidable process gaps: ${notes.join(' · ')}`
          : 'No delayed reassessment or omitted core tasks recorded.'
      )
    );
    for (const t of o.treatmentLog || []) {
      card.append(
        el(
          'p',
          `Simulated formulary (${t.label || t.agent} · ${t.amount} · ${t.route}): ${t.reviewNote || (t.appropriate ? 'matched fictional test rules' : 'did not match fictional test rules')}`
        )
      );
    }
    details.append(card);
  }
  details.append(el('p', 'Fictional test model and coded placeholder options · not medical advice.', 'muted'));
  p.append(details);

  if (s.role === 'michael') {
    const select = el('select');
    select.setAttribute('aria-label', 'Select replay chapter');
    for (const c of s.checkpoints) {
      const opt = el('option', 'Chapter ' + c);
      opt.value = c;
      select.append(opt);
    }
    const variant = el('select');
    variant.setAttribute('aria-label', 'Select case variant');
    function populateVariants() {
      variant.replaceChildren();
      const def = el('option', 'Select specific variant…');
      def.value = '';
      variant.append(def);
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
      busy = true;
      try {
        save(await api('replay', { chapter: select.value, newSeed, caseVariant }));
        state = await api('state');
        screen = '';
        render();
      } catch (e) {
        notify(e.message);
      } finally {
        busy = false;
      }
    };

    const row = el('div', undefined, 'row');
    row.append(
      select,
      btn('Replay same case', () => startReplay(false)),
      btn('Replay new case', () => startReplay(true)),
      variant,
      btn(
        'Replay selected variant',
        () => {
          if (variant.value) startReplay(false, variant.value);
          else notify('Choose a case variant first.');
        },
        false,
        'primary'
      )
    );
    p.append(row);
  } else {
    const row = el('div', undefined, 'row');
    if (s.nextReplayId) {
      row.append(
        btn(
          'Join host replay  →',
          async () => {
            if (busy) return;
            busy = true;
            try {
              save(await api('follow-replay', {}));
              state = await api('state');
              screen = '';
              render();
            } catch (e) {
              notify(e.message);
            } finally {
              busy = false;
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
  app.append(p);
}

async function refresh() {
  if (!auth || busy || polling) return;
  polling = true;
  const mark = epoch;
  try {
    const next = await api('state');
    if (mark === epoch && !busy) {
      state = next;
      render();
    }
  } catch (e) {
    notify(e.message);
  } finally {
    polling = false;
  }
}

document.addEventListener('keydown', e => {
  if (!state || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = document.activeElement?.tagName;
  const inFormField = ['INPUT', 'SELECT', 'TEXTAREA'].includes(tag);

  if (e.key === 'Escape') {
    if (treatmentOpen) {
      treatmentOpen = false;
      render();
      document.querySelector('[data-focus="toggle-formulary"]')?.focus();
      return;
    }
    if (transcriptOpen) {
      transcriptOpen = false;
      render();
      document.querySelector('[data-focus="transcript"]')?.focus();
      return;
    }
    if (!state.finished) {
      menuOpen = !menuOpen;
      render();
      document.querySelector('[data-focus="menu"]')?.focus();
    }
    return;
  }

  if (inFormField || state.finished || !state.joined || busy) return;

  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const cards = [...document.querySelectorAll('.choices button:not(:disabled)')];
    if (cards.length) {
      e.preventDefault();
      const idx = cards.indexOf(document.activeElement);
      const nextIdx =
        e.key === 'ArrowDown'
          ? (idx + 1) % cards.length
          : (idx - 1 + cards.length) % cards.length;
      cards[nextIdx].focus();
      return;
    }
  }

  if (menuOpen || transcriptOpen) return;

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
    transcriptOpen = !transcriptOpen;
    render();
    return;
  }

  if (/^[1-9]$/.test(e.key) && tag !== 'BUTTON') {
    const o = state.scene.choices[Number(e.key) - 1];
    if (o && !state.ready) {
      e.preventDefault();
      clearTimeout(lineTimer);
      lineIndex = Math.max(0, state.scene.dialogue.length - 1);
      if (state.scene.turnBased) {
        if (state.turn === state.role && !state.pending) perform('reply', { choice: o.id });
      } else {
        perform('choose', { choice: o.id });
      }
    }
  } else if (
    e.key === 'Enter' &&
    tag !== 'BUTTON' &&
    !state.scene.turnBased &&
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
    save(await api('join', { invite: q.get('invite') }, { id: q.get('join') }));
    history.replaceState({}, '', location.pathname);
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

for (const [id, mode] of [
  ['create', 'full'],
  ['pilot', 'pilot']
]) {
  document.querySelector('#' + id)?.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    try {
      save(await api('create', { mode }, {}));
      state = await api('state');
      render();
    } catch (e) {
      notify(e.message);
    } finally {
      busy = false;
    }
  });
}

if (auth) await refresh();
setInterval(refresh, 1000);
