// Dependency-free V0.4 Media Director, Expression Resolver & Procedural Ambient Audio Mixer
// Audio provenance: 100% real-time Web Audio API synthesis (filtered rain/road noise + harmonic pads + Corpuls cues).
// Zero external audio files, zero paid generation, zero character voices.

const PREFS_KEY = 'shift_prefs_v04';

function loadPrefs() {
  const sysReduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const defaults = {
    audioEnabled: false,
    muted: false,
    masterVolume: 0.65,
    ambientVolume: 0.55,
    cueVolume: 0.7,
    subtitles: true,
    reducedMotion: sysReduced,
    readingSpeed: 'normal'
  };
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || localStorage.getItem('shift_prefs_v03') || 'null');
    if (!raw || typeof raw !== 'object') return defaults;
    return {
      ...defaults,
      ...raw,
      masterVolume: Math.max(0, Math.min(1, Number(raw.masterVolume ?? defaults.masterVolume))),
      ambientVolume: Math.max(0, Math.min(1, Number(raw.ambientVolume ?? defaults.ambientVolume))),
      cueVolume: Math.max(0, Math.min(1, Number(raw.cueVolume ?? defaults.cueVolume)))
    };
  } catch {
    return defaults;
  }
}

const EXPR_COORDS = {
  calm: [0, 0],
  serious: [1, 0],
  concerned: [2, 0],
  glare: [3, 0],
  talking: [0, 1],
  cheeky: [1, 1],
  smirk: [2, 1],
  laugh: [3, 1],
  surprised: [0, 2],
  flustered: [1, 2],
  deadpan: [2, 2],
  warm: [3, 2]
};

export class MediaDirector {
  constructor({ imgFront, imgBack, videoEl, missingEl, missingTitleEl, cutawayEl }) {
    this.imgFront = imgFront;
    this.imgBack = imgBack;
    this.videoEl = videoEl;
    this.missingEl = missingEl;
    this.missingTitleEl = missingTitleEl;
    this.cutawayEl = cutawayEl;

    this.manifest = {};
    this.assets = {};
    this.preloaded = new Set();
    this.worldKey = '';
    this.currentUrl = '';
    this.lastActionSeq = 0;
    this.lastCritical = false;

    this.prefs = loadPrefs();
    this.ctx = null;
    this.masterGain = null;
    this.ambientGain = null;
    this.cueGain = null;
    this.humOscA = null;
    this.humOscB = null;
    this.noiseSource = null;
    this.noiseFilter = null;
    this.currentProfile = 'none';

    this.applyMotionClass();
  }

  configure(manifest, assets) {
    this.manifest = manifest || {};
    this.assets = assets || {};
    this.preloadAssets(['EXPR_Michael_01_Master', 'EXPR_Liv_01_Master']);
  }

  savePrefs(patch = {}) {
    Object.assign(this.prefs, patch);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs));
    } catch {}
    this.applyMotionClass();
    this.syncAudioGains();
  }

  applyMotionClass() {
    document.body.classList.toggle('reduced-motion', Boolean(this.prefs.reducedMotion));
    if (this.prefs.reducedMotion && this.videoEl && !this.videoEl.paused) {
      this.videoEl.pause();
    }
  }

  readingDelayMs() {
    if (this.prefs.readingSpeed === 'relaxed') return 5200;
    if (this.prefs.readingSpeed === 'fast') return 2200;
    return 3600;
  }

  preloadAssets(ids = []) {
    for (const id of ids) {
      const url = this.assets[id]?.url;
      if (!url || this.preloaded.has(url)) continue;
      this.preloaded.add(url);
      const im = new Image();
      im.decoding = 'async';
      im.src = url;
    }
  }

  // Resolve temporary approved character expression portrait from 4x3 master sheet
  resolveExpression(speaker, text = '', { critical = false, serious = false, expression = null } = {}) {
    const who = (speaker || '').toLowerCase();
    const sheetId =
      who === 'michael' ? 'EXPR_Michael_01_Master' : who === 'liv' ? 'EXPR_Liv_01_Master' : null;
    const url = sheetId ? this.assets[sheetId]?.url : '';
    if (!url) return null;

    let mood = 'talking';
    const t = text || '';
    if (expression && EXPR_COORDS[expression]) {
      mood = expression;
    } else if (critical || /jokes off|dropped fast|markedly unstable|No jokes on that one/i.test(t)) {
      mood = /sorry|Oh nooo|discrepancy/i.test(t) ? 'concerned' : 'serious';
    } else if (serious || /Oh nooo|Our delay|got a bit too loose|didnt get his full/i.test(t)) {
      mood = 'concerned';
    } else if (/GIHIHI|HA\.|PFFFT|laughing/i.test(t)) {
      mood = 'laugh';
    } else if (/^OI\.|WHATTT|WOWWWW|EXCUSE ME\?|THEY DID NOT|By WHO|SHUT UP|RUDE\./.test(t)) {
      mood = 'surprised';
    } else if (/neither of us is complaining|pink|Oh\?|Shut uppp|nearly giving me compliments|sincere|decent coffee/i.test(t)) {
      mood = 'flustered';
    } else if (/Impossible\.|Ughhh|Tragic|battery acid|Obviously\.|six foot of pure elbows/i.test(t)) {
      mood = 'deadpan';
    } else if (/Keep talking and ur walking|idiot|dead\.|slander/i.test(t)) {
      mood = 'glare';
    } else if (/Bet I could|Define normal|Told u Id win|bold|steel vault|calming presence|angel/i.test(t)) {
      mood = 'smirk';
    } else if (/Ohhh|in a hurry|time to ourselves|faulttt|rematch|dare u/i.test(t)) {
      mood = 'cheeky';
    } else if (/Thank|alles Gute|Evening, Herr Lindner|bleiben Sie ruhig/i.test(t)) {
      mood = 'warm';
    } else {
      mood = 'calm';
    }

    const [col, row] = EXPR_COORDS[mood] || EXPR_COORDS.calm;
    return {
      url,
      mood,
      posX: `${(col / 3) * 100}%`,
      posY: `${(row / 2) * 100}%`
    };
  }

  setScene({
    assetId,
    title,
    sceneId,
    nodeId = '',
    phase = '',
    locationId = '',
    speaker = '',
    critical = false,
    alarmPaused = false,
    paused = false
  }) {
    const entry = this.manifest[sceneId] || {};
    const clip = !this.prefs.reducedMotion ? entry.loop : null;
    const url = this.assets[assetId]?.url || '';

    // Node-level dynamic camera framing (independent of scene ID alone)
    let framing = entry.framing || 'wide';
    if (critical) framing = 'monitor_tension';
    else if (nodeId && /bump|brush|gihihi|distract|bold|victory/i.test(nodeId)) framing = 'crew_focus';
    else if (phase === 'hospital_handover' || phase === 'initial_assessment') framing = 'clinical_close';

    const seqType = entry.sequenceType || (sceneId?.startsWith('06.') ? 'trauma_incident' : phase === 'response_journey' ? 'response_journey' : phase === 'transport' ? 'transport' : 'scene_dialogue');
    document.body.dataset.framing = framing;
    document.body.dataset.sequenceType = seqType;
    document.body.dataset.speaker = (speaker || '').toLowerCase();
    document.body.dataset.phase = phase || '';
    document.body.dataset.location = locationId || '';

    if (Array.isArray(entry.preload)) {
      this.preloadAssets(entry.preload);
    }
    if (this.manifest._cutaways) {
      this.preloadAssets(Object.values(this.manifest._cutaways).map(c => c.asset));
    }

    const defaultAmbient = sceneId?.startsWith('06.') ? 'critical' : 'station_evening';
    this.setAmbientProfile(paused ? 'paused' : critical ? 'critical' : entry.ambient || defaultAmbient);

    if (critical && !this.lastCritical && !alarmPaused) {
      this.playCue('urgent');
    }
    this.lastCritical = Boolean(critical);

    const key = `${sceneId || ''}|${assetId || ''}|${url}|${title || ''}|${clip || ''}`;
    if (key === this.worldKey) {
      if (this.videoEl && !this.videoEl.hidden) {
        if (paused || this.prefs.reducedMotion) this.videoEl.pause();
        else this.videoEl.play().catch(() => {});
      }
      return;
    }
    this.worldKey = key;

    if (this.videoEl) {
      this.videoEl.hidden = true;
      this.videoEl.pause();
      this.videoEl.removeAttribute('src');
      this.videoEl.load();
      if (clip) {
        this.videoEl.muted = true;
        this.videoEl.oncanplay = () => {
          if (this.worldKey === key && !this.prefs.reducedMotion) {
            this.videoEl.hidden = false;
            this.missingEl.hidden = true;
            if (!paused) this.videoEl.play().catch(() => { this.videoEl.hidden = true; });
          }
        };
        this.videoEl.onerror = () => {
          this.videoEl.hidden = true;
        };
        this.videoEl.src = clip;
      }
    }

    if (this.missingTitleEl) this.missingTitleEl.textContent = title || '';

    const prevUrl = !this.imgFront.hidden ? this.currentUrl : '';
    if (prevUrl && this.imgBack && !this.prefs.reducedMotion && url !== prevUrl) {
      this.imgBack.src = prevUrl;
      this.imgBack.hidden = false;
    } else if (this.imgBack) {
      this.imgBack.hidden = true;
    }

    if (!url) {
      this.currentUrl = '';
      this.imgFront.hidden = true;
      this.imgFront.removeAttribute('src');
      this.missingEl.hidden = false;
      if (this.imgBack) setTimeout(() => { if (!this.currentUrl) this.imgBack.hidden = true; }, 450);
      return;
    }

    const reveal = () => {
      if (this.worldKey !== key) return;
      this.currentUrl = url;
      this.imgFront.hidden = false;
      this.missingEl.hidden = true;
      this.imgFront.classList.remove('scene-enter');
      if (!this.prefs.reducedMotion) {
        void this.imgFront.offsetWidth;
        this.imgFront.classList.add('scene-enter');
      }
      if (this.imgBack) {
        setTimeout(() => {
          if (this.worldKey === key) this.imgBack.hidden = true;
        }, this.prefs.reducedMotion ? 0 : 620);
      }
    };

    this.imgFront.onload = reveal;
    this.imgFront.onerror = () => {
      if (this.worldKey === key) {
        this.imgFront.hidden = true;
        this.missingEl.hidden = false;
        if (this.imgBack) this.imgBack.hidden = true;
      }
    };
    this.imgFront.src = url;
    if (this.imgFront.complete && this.imgFront.naturalWidth) {
      reveal();
    }
  }

  handleActionFeedback(lastAction, pendingTask, cuffInflating = false) {
    const cutMap = this.manifest._cutaways || {};
    if (this.cutawayEl) {
      const effectiveTask = pendingTask || (cuffInflating ? 'nibp_measure' : null);
      const spec = effectiveTask ? cutMap[effectiveTask] : null;
      const url = spec ? this.assets[spec.asset]?.url : '';
      if (spec && url) {
        const img = this.cutawayEl.querySelector('img');
        const cap = this.cutawayEl.querySelector('span');
        if (img && img.getAttribute('src') !== url) img.src = url;
        if (cap) cap.textContent = spec.caption;
        this.cutawayEl.hidden = false;
      } else {
        this.cutawayEl.hidden = true;
      }
    }

    if (lastAction?.seq && lastAction.seq !== this.lastActionSeq) {
      const isInitialSync = this.lastActionSeq === 0;
      this.lastActionSeq = lastAction.seq;
      if (!isInitialSync) {
        if (lastAction.kind === 'urgent_interrupt') this.playCue('alarm_critical');
        else if (['measure', 'reassess', 'nibp_measure', 'monitor_nibp', 'auto_nibp'].includes(lastAction.kind)) {
          this.playCue('observation');
        } else if (
          lastAction.kind === 'treatment_admin' ||
          lastAction.kind === 'treatment_prep' ||
          lastAction.kind === 'treatment_select' ||
          lastAction.kind === 'verify_contra'
        ) {
          this.playCue('confirm');
        } else if (lastAction.kind === 'proc_step' && /completed|secured|accepted|confirmed vehicle|administered|started fictional/.test(lastAction.text)) {
          this.playCue('task_complete');
        } else if (lastAction.kind === 'proc_verify') {
          this.playCue('confirm');
        } else if (lastAction.kind !== 'treatment') {
          this.playCue('soft');
        }
      }
    }
  }

  async enableAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();
      this.cueGain = this.ctx.createGain();

      this.ambientGain.connect(this.masterGain);
      this.cueGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.humOscA = this.ctx.createOscillator();
      this.humOscB = this.ctx.createOscillator();
      const humFilter = this.ctx.createBiquadFilter();
      const humSubGain = this.ctx.createGain();

      this.humOscA.type = 'sine';
      this.humOscB.type = 'triangle';
      this.humOscA.frequency.value = 56;
      this.humOscB.frequency.value = 112;
      humFilter.type = 'lowpass';
      humFilter.frequency.value = 145;
      humSubGain.gain.value = 0.08;

      this.humOscA.connect(humFilter);
      this.humOscB.connect(humFilter);
      humFilter.connect(humSubGain);
      humSubGain.connect(this.ambientGain);
      this.humOscA.start();
      this.humOscB.start();
      this.humSubGain = humSubGain;

      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.025 * white) / 1.025;
        data[i] = last * 0.5;
      }
      this.noiseSource = this.ctx.createBufferSource();
      this.noiseSource.buffer = buf;
      this.noiseSource.loop = true;
      this.noiseFilter = this.ctx.createBiquadFilter();
      this.noiseFilter.type = 'lowpass';
      this.noiseFilter.frequency.value = 240;
      const noiseGain = this.ctx.createGain();
      noiseGain.gain.value = 0.14;
      this.noiseSource.connect(this.noiseFilter);
      this.noiseFilter.connect(noiseGain);
      noiseGain.connect(this.ambientGain);
      this.noiseSource.start();
      this.noiseSubGain = noiseGain;
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.savePrefs({ audioEnabled: true, muted: false });
    this.applyProfileParameters(this.currentProfile);
    return true;
  }

  toggleAudio() {
    if (!this.prefs.audioEnabled || !this.ctx) {
      return this.enableAudio();
    }
    this.savePrefs({ muted: !this.prefs.muted });
    return Promise.resolve(!this.prefs.muted);
  }

  syncAudioGains() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const active = this.prefs.audioEnabled && !this.prefs.muted;
    this.masterGain.gain.setTargetAtTime(active ? this.prefs.masterVolume : 0, now, 0.08);
    this.ambientGain.gain.setTargetAtTime(this.prefs.ambientVolume, now, 0.12);
    this.cueGain.gain.setTargetAtTime(this.prefs.cueVolume, now, 0.08);
  }

  setAmbientProfile(profile) {
    if (profile === this.currentProfile) return;
    this.currentProfile = profile;
    this.applyProfileParameters(profile);
  }

  applyProfileParameters(profile) {
    if (!this.ctx || !this.humOscA || !this.noiseFilter) return;
    const now = this.ctx.currentTime;
    const presets = {
      paused: { fA: 48, fB: 96, hum: 0.015, noiseFreq: 120, noise: 0.02 },
      station_evening: { fA: 50, fB: 100, hum: 0.03, noiseFreq: 180, noise: 0.06 },
      cab_rain_response: { fA: 61, fB: 122, hum: 0.08, noiseFreq: 420, noise: 0.17 },
      rain_curbside: { fA: 45, fB: 90, hum: 0.02, noiseFreq: 560, noise: 0.16 },
      dispatch_interior: { fA: 55, fB: 110, hum: 0.05, noiseFreq: 210, noise: 0.09 },
      scene_quiet: { fA: 46, fB: 92, hum: 0.022, noiseFreq: 150, noise: 0.045 },
      ambulance_transit: { fA: 58, fB: 116, hum: 0.075, noiseFreq: 265, noise: 0.14 },
      ambulance_tense: { fA: 64, fB: 128, hum: 0.092, noiseFreq: 320, noise: 0.16 },
      critical: { fA: 69, fB: 138, hum: 0.11, noiseFreq: 360, noise: 0.18 },
      hospital_bay: { fA: 52, fB: 104, hum: 0.038, noiseFreq: 195, noise: 0.075 }
    };
    const p = presets[profile] || presets.station_evening;
    this.humOscA.frequency.setTargetAtTime(p.fA, now, 0.4);
    this.humOscB.frequency.setTargetAtTime(p.fB, now, 0.4);
    this.humSubGain.gain.setTargetAtTime(p.hum, now, 0.35);
    this.noiseFilter.frequency.setTargetAtTime(p.noiseFreq, now, 0.4);
    this.noiseSubGain.gain.setTargetAtTime(p.noise, now, 0.35);
  }

  playCue(kind) {
    if (!this.cueLog) this.cueLog = [];
    const audible = Boolean(this.ctx && this.prefs.audioEnabled && !this.prefs.muted);
    this.cueLog.push({ kind, at: Date.now(), audible });
    if (this.cueLog.length > 80) this.cueLog.shift();
    if (!audible) return;
    const now = this.ctx.currentTime;
    const tone = (freq, startOffset, duration, gainPeak = 0.09, type = 'sine') => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      g.gain.setValueAtTime(0.0001, now + startOffset);
      g.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(g);
      g.connect(this.cueGain);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (kind === 'urgent' || kind === 'alarm_critical') {
      // Critical: rapid high triple-burst, repeated
      for (let i = 0; i < 2; i++) {
        tone(987.77, i * 0.5, 0.11, 0.14, 'square');
        tone(987.77, i * 0.5 + 0.14, 0.11, 0.14, 'square');
        tone(987.77, i * 0.5 + 0.28, 0.11, 0.14, 'square');
      }
    } else if (kind === 'alarm_medium') {
      tone(659.25, 0, 0.22, 0.1, 'triangle');
      tone(523.25, 0.26, 0.26, 0.09, 'triangle');
    } else if (kind === 'observation' || kind === 'nibp_done') {
      tone(523.25, 0, 0.11, 0.075, 'sine');
      tone(659.25, 0.11, 0.15, 0.08, 'sine');
    } else if (kind === 'nibp_cuff') {
      // Pump whirr: low buzzy sweep
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(70, now);
      osc.frequency.linearRampToValueAtTime(110, now + 0.9);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.03, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
      osc.connect(g);
      g.connect(this.cueGain);
      osc.start(now);
      osc.stop(now + 1);
    } else if (kind === 'confirm' || kind === 'choice') {
      tone(440, 0, 0.1, 0.07, 'sine');
      tone(554.37, 0.1, 0.14, 0.07, 'sine');
    } else if (kind === 'message') {
      tone(880, 0, 0.05, 0.035, 'sine');
      tone(1174.66, 0.06, 0.07, 0.03, 'sine');
    } else if (kind === 'task_complete') {
      tone(523.25, 0, 0.08, 0.06, 'triangle');
      tone(659.25, 0.08, 0.08, 0.06, 'triangle');
      tone(783.99, 0.16, 0.16, 0.06, 'triangle');
    } else if (kind === 'administered') {
      tone(392, 0, 0.18, 0.06, 'sine');
      tone(587.33, 0.02, 0.3, 0.05, 'sine');
      tone(783.99, 0.2, 0.35, 0.04, 'sine');
    } else if (kind === 'transition') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.6);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.05, now + 0.2);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
      osc.connect(g);
      g.connect(this.cueGain);
      osc.start(now);
      osc.stop(now + 0.8);
    } else if (kind === 'dialogue') {
      tone(340, 0, 0.06, 0.032, 'sine');
    } else {
      tone(392, 0, 0.08, 0.048, 'sine');
    }
  }
}
