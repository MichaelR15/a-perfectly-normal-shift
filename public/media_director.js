// Dependency-free V0.3 Media Director & Procedural Ambient Audio Mixer
// Audio provenance: 100% real-time Web Audio API synthesis (filtered noise + sine/triangle oscillators).
// Zero external audio files, zero paid generation, zero character voices.

const PREFS_KEY = 'shift_prefs_v03';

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
    readingSpeed: 'normal' // 'relaxed' | 'normal' | 'fast'
  };
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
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
    this.cutawayTimer = null;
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

  setScene({ assetId, title, sceneId, speaker, critical = false, paused = false }) {
    const entry = this.manifest[sceneId] || {};
    const clip = !this.prefs.reducedMotion ? entry.loop : null;
    const url = this.assets[assetId]?.url || '';
    const framing = entry.framing || 'wide';
    const key = `${sceneId || ''}|${assetId || ''}|${url}|${title || ''}|${clip || ''}`;

    document.body.dataset.framing = framing;
    document.body.dataset.speaker = (speaker || '').toLowerCase();

    if (Array.isArray(entry.preload)) {
      this.preloadAssets(entry.preload);
    }
    if (this.manifest._cutaways) {
      this.preloadAssets(Object.values(this.manifest._cutaways).map(c => c.asset));
    }

    // Update ambient profile independently of visual key
    this.setAmbientProfile(paused ? 'paused' : critical ? 'critical' : entry.ambient || 'station_evening');

    if (critical && !this.lastCritical) {
      this.playCue('urgent');
    }
    this.lastCritical = Boolean(critical);

    if (key === this.worldKey) {
      if (this.videoEl && !this.videoEl.hidden) {
        if (paused || this.prefs.reducedMotion) this.videoEl.pause();
        else this.videoEl.play().catch(() => {});
      }
      return;
    }
    this.worldKey = key;

    // Reset optional inline muted video loop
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

    // Cross-dissolve using dual image buffer so transitions never flash blank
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

  handleActionFeedback(lastAction, pendingTask) {
    // Show non-blocking cutaway card while a mapped equipment task is running
    const cutMap = this.manifest._cutaways || {};
    if (this.cutawayEl) {
      const spec = pendingTask ? cutMap[pendingTask] : null;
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
        if (lastAction.kind === 'urgent_interrupt') this.playCue('urgent');
        else if (lastAction.kind === 'measure' || lastAction.kind === 'reassess') this.playCue('observation');
        else if (lastAction.kind === 'treatment') this.playCue('confirm');
        else this.playCue('soft');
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

      // Gentle low-frequency cabin / ambient bed
      this.humOscA = this.ctx.createOscillator();
      this.humOscB = this.ctx.createOscillator();
      const humFilter = this.ctx.createBiquadFilter();
      const humSubGain = this.ctx.createGain();

      this.humOscA.type = 'sine';
      this.humOscB.type = 'triangle';
      this.humOscA.frequency.value = 56;
      this.humOscB.frequency.value = 112;
      humFilter.type = 'lowpass';
      humFilter.frequency.value = 140;
      humSubGain.gain.value = 0.08;

      this.humOscA.connect(humFilter);
      this.humOscB.connect(humFilter);
      humFilter.connect(humSubGain);
      humSubGain.connect(this.ambientGain);
      this.humOscA.start();
      this.humOscB.start();
      this.humSubGain = humSubGain;

      // Soft filtered air/road texture buffer (2s seamlessly looped procedural brown noise)
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 0.5;
      }
      this.noiseSource = this.ctx.createBufferSource();
      this.noiseSource.buffer = buf;
      this.noiseSource.loop = true;
      this.noiseFilter = this.ctx.createBiquadFilter();
      this.noiseFilter.type = 'lowpass';
      this.noiseFilter.frequency.value = 220;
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
      dispatch_interior: { fA: 55, fB: 110, hum: 0.05, noiseFreq: 210, noise: 0.09 },
      scene_quiet: { fA: 46, fB: 92, hum: 0.025, noiseFreq: 150, noise: 0.05 },
      ambulance_transit: { fA: 58, fB: 116, hum: 0.075, noiseFreq: 260, noise: 0.14 },
      ambulance_tense: { fA: 63, fB: 126, hum: 0.09, noiseFreq: 310, noise: 0.16 },
      critical: { fA: 68, fB: 136, hum: 0.105, noiseFreq: 350, noise: 0.18 },
      hospital_bay: { fA: 52, fB: 104, hum: 0.04, noiseFreq: 190, noise: 0.08 }
    };
    const p = presets[profile] || presets.station_evening;
    this.humOscA.frequency.setTargetAtTime(p.fA, now, 0.4);
    this.humOscB.frequency.setTargetAtTime(p.fB, now, 0.4);
    this.humSubGain.gain.setTargetAtTime(p.hum, now, 0.35);
    this.noiseFilter.frequency.setTargetAtTime(p.noiseFreq, now, 0.4);
    this.noiseSubGain.gain.setTargetAtTime(p.noise, now, 0.35);
  }

  playCue(kind) {
    if (!this.ctx || !this.prefs.audioEnabled || this.prefs.muted) return;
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

    if (kind === 'urgent') {
      tone(587.33, 0, 0.16, 0.14, 'triangle');
      tone(880, 0.18, 0.22, 0.15, 'triangle');
    } else if (kind === 'observation') {
      tone(523.25, 0, 0.12, 0.08, 'sine');
      tone(659.25, 0.12, 0.16, 0.08, 'sine');
    } else if (kind === 'confirm') {
      tone(440, 0, 0.11, 0.07, 'sine');
      tone(554.37, 0.1, 0.14, 0.07, 'sine');
    } else if (kind === 'dialogue') {
      tone(330, 0, 0.07, 0.035, 'sine');
    } else {
      tone(392, 0, 0.09, 0.05, 'sine');
    }
  }
}
