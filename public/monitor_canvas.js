// V0.4 Real-Time 60 FPS Corpuls-Inspired Schematic Waveform Renderer
// Renders live sweep ECG Lead II, SpO2 Plethysmogram (scaled by Perfusion Index), and Impedance Respiration
// strictly separated from DOM event handlers. Clearly labelled SIMULATED / SCHEMATIC.

export class CorpulsWaveformRenderer {
  constructor() {
    this.compactCanvas = null;
    this.fullCanvas = null;
    this.params = {
      ecgLive: false,
      spo2Live: false,
      respLive: false,
      hr: 78,
      rr: 16,
      perfusionIndex: 0.85,
      rhythm: 'sinus_regular',
      ectopyRate: 0,
      artefact: 0,
      paused: false
    };

    this.running = false;
    this.rafId = null;
    this.lastTs = 0;
    this.simTime = 0;
    this.cardiacPhase = 0;
    this.respPhase = 0;
    this.beatIndex = 0;
    this.isEctopicBeat = false;

    // Circular sweep buffer (240 samples = ~4 seconds of sweep window)
    this.bufLen = 240;
    this.writeIdx = 0;
    this.sampleAccum = 0;
    this.ecgBuf = new Float32Array(this.bufLen);
    this.plethBuf = new Float32Array(this.bufLen);
    this.respBuf = new Float32Array(this.bufLen);
    this.liveMaskEcg = new Uint8Array(this.bufLen);
    this.liveMaskSpo2 = new Uint8Array(this.bufLen);
    this.onVisibility = () => {
      if (document.hidden) this.stop();
      else this.ensureStarted();
    };
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  attachCompact(canvas) {
    if (this.compactCanvas !== canvas) {
      this.compactCanvas = canvas;
    }
    this.ensureStarted();
  }

  attachFull(canvas) {
    if (this.fullCanvas !== canvas) {
      this.fullCanvas = canvas;
    }
    this.ensureStarted();
  }

  updateParams(waveform, paused = false) {
    if (!waveform) {
      this.params.ecgLive = false;
      this.params.spo2Live = false;
      this.params.respLive = false;
      this.params.paused = paused;
      this.ensureStarted();
      return;
    }
    this.params.ecgLive = Boolean(waveform.ecgLive);
    this.params.spo2Live = Boolean(waveform.spo2Live);
    this.params.respLive = Boolean(waveform.respLive);
    this.params.hr = Math.max(35, Math.min(185, Number(waveform.hr) || 78));
    this.params.rr = Math.max(6, Math.min(45, Number(waveform.rr) || 16));
    this.params.perfusionIndex = Math.max(0.14, Math.min(1.0, Number(waveform.perfusionIndex) || 0.8));
    this.params.rhythm = waveform.rhythm || 'sinus_regular';
    this.params.ectopyRate = Number(waveform.ectopyRate) || 0;
    this.params.artefact = Number(waveform.artefact) || 0;
    this.params.paused = Boolean(paused);
    this.ensureStarted();
  }

  ensureStarted() {
    if (this.running || document.hidden || !this.visibleCanvases().length) return;
    this.running = true;
    this.lastTs = performance.now();
    const loop = ts => {
      if (!this.running) return;
      const visible = this.visibleCanvases();
      if (document.hidden || !visible.length) {
        this.stop();
        return;
      }
      const dt = Math.min(0.1, Math.max(0, (ts - this.lastTs) / 1000));
      this.lastTs = ts;

      const reduced = document.body.classList.contains('reduced-motion');
      if (!this.params.paused && !reduced) {
        this.advanceSamples(dt);
      } else if (this.simTime === 0) {
        // Populate a static legible schematic frame for reduced-motion accessibility
        this.advanceSamples(3.6);
      }

      if (visible.includes(this.compactCanvas)) {
        this.drawCompact(this.compactCanvas, reduced);
      }
      if (visible.includes(this.fullCanvas)) {
        this.drawFull(this.fullCanvas, reduced);
      }
      if (this.params.paused || reduced || !(this.params.ecgLive || this.params.spo2Live || this.params.respLive)) this.stop();
      else this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  visibleCanvases() {
    return [this.compactCanvas, this.fullCanvas].filter(canvas => canvas?.isConnected && canvas.getClientRects().length);
  }

  stop() {
    this.running = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
  }

  dispose() {
    this.stop();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.compactCanvas = this.fullCanvas = null;
  }

  // Realistic schematic Lead II P-QRS-T morphology over normalized cardiac cycle phase [0, 1)
  evalEcg(phase, ectopic, noise) {
    let v = 0;
    const gauss = (center, width, amp) => {
      const d = (phase - center) / width;
      return amp * Math.exp(-0.5 * d * d);
    };

    if (ectopic) {
      // Wide premature ventricular-style schematic complex + inverted T
      v += gauss(0.19, 0.032, 0.92);
      v += gauss(0.25, 0.038, -0.52);
      v += gauss(0.42, 0.07, -0.28);
    } else {
      // P wave
      v += gauss(0.12, 0.025, 0.14);
      // Q dip
      v += gauss(0.215, 0.009, -0.13);
      // Sharp R peak
      v += gauss(0.235, 0.011, 1.0);
      // S trough
      v += gauss(0.258, 0.012, -0.24);
      // T wave
      v += gauss(0.43, 0.048, 0.27);
    }
    return v + noise;
  }

  // Arterial SpO2 plethysmogram with dicrotic notch, delayed ~0.18 cycle from R-wave and scaled by Perfusion Index
  evalPleth(phase, pi, noise) {
    const p = (phase + 0.76) % 1.0;
    let v = 0;
    if (p < 0.24) {
      // Rapid systolic upstroke
      const u = p / 0.24;
      v = Math.sin(u * Math.PI * 0.5);
    } else if (p < 0.44) {
      // Systolic decay into dicrotic notch
      const u = (p - 0.24) / 0.2;
      v = 1.0 - 0.58 * u;
    } else if (p < 0.56) {
      // Dicrotic wave bounce
      const u = (p - 0.44) / 0.12;
      v = 0.42 + 0.13 * Math.sin(u * Math.PI);
    } else {
      // Diastolic exponential runoff
      const u = (p - 0.56) / 0.44;
      v = 0.42 * Math.exp(-2.8 * u);
    }
    return (v - 0.32) * pi + noise * 0.4;
  }

  advanceSamples(dt) {
    // 60 samples/sec -> 4.0 seconds across 240-sample sweep width
    const samplePeriod = 1 / 60;
    this.sampleAccum += dt;
    while (this.sampleAccum >= samplePeriod) {
      this.sampleAccum -= samplePeriod;
      this.simTime += samplePeriod;

      const effectiveHr = this.params.hr * (this.isEctopicBeat ? 1.24 : 1.0);
      this.cardiacPhase += (effectiveHr / 60) * samplePeriod;
      if (this.cardiacPhase >= 1.0) {
        this.cardiacPhase -= 1.0;
        this.beatIndex++;
        // Deterministic pseudo-random ectopy when clinically unstable
        const hash = Math.sin(this.beatIndex * 12.9898) * 43758.5453;
        const frac = hash - Math.floor(hash);
        this.isEctopicBeat = this.params.ectopyRate > 0 && frac < this.params.ectopyRate;
      }

      this.respPhase = (this.respPhase + (this.params.rr / 60) * samplePeriod) % 1.0;

      const artAmp = this.params.artefact * 0.14;
      const noise =
        artAmp > 0
          ? (Math.sin(this.simTime * 47) * 0.5 + Math.cos(this.simTime * 83) * 0.5) * artAmp
          : 0;

      const idx = this.writeIdx;
      this.liveMaskEcg[idx] = this.params.ecgLive ? 1 : 0;
      this.liveMaskSpo2[idx] = this.params.spo2Live ? 1 : 0;
      this.ecgBuf[idx] = this.params.ecgLive ? this.evalEcg(this.cardiacPhase, this.isEctopicBeat, noise) : 0;
      this.plethBuf[idx] = this.params.spo2Live
        ? this.evalPleth(this.cardiacPhase, this.params.perfusionIndex, noise)
        : 0;
      this.respBuf[idx] = this.params.respLive ? Math.sin(this.respPhase * Math.PI * 2) * 0.75 : 0;

      this.writeIdx = (this.writeIdx + 1) % this.bufLen;
    }
  }

  syncCanvasSize(canvas) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(120, canvas.clientWidth);
    const h = Math.max(24, canvas.clientHeight);
    const pixelWidth = Math.round(w * dpr);
    const pixelHeight = Math.round(h * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    canvas.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h, dpr };
  }

  drawSweepChannel(ctx, { buf, mask, yMid, yScale, w, color, live, offLabel, showOffLabel = true, reduced }) {
    if (!live) {
      ctx.save();
      ctx.strokeStyle = 'rgba(150, 184, 196, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(0, yMid);
      ctx.lineTo(w, yMid);
      ctx.stroke();
      ctx.fillStyle = 'rgba(216, 192, 140, 0.82)';
      ctx.font = '600 12px ui-monospace, Consolas, monospace';
      if (showOffLabel) ctx.fillText(offLabel, 8, yMid - 5);
      ctx.restore();
      return;
    }

    const gapSamples = reduced ? 0 : 10;
    const head = this.writeIdx;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.65;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();

    let penDown = false;
    for (let i = 0; i < this.bufLen; i++) {
      // Erase bar ahead of write cursor for authentic bedside monitor sweep
      const distAhead = (i - head + this.bufLen) % this.bufLen;
      if (!reduced && distAhead < gapSamples) {
        penDown = false;
        continue;
      }
      if (!mask[i]) {
        penDown = false;
        continue;
      }
      const x = (i / (this.bufLen - 1)) * w;
      const y = yMid - buf[i] * yScale;
      if (!penDown) {
        ctx.moveTo(x, y);
        penDown = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    // Bright phosphor cursor dot at sweep head
    if (!reduced) {
      const lastIdx = (head - 1 + this.bufLen) % this.bufLen;
      if (mask[lastIdx]) {
        const hx = (lastIdx / (this.bufLen - 1)) * w;
        const hy = yMid - buf[lastIdx] * yScale;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(hx, hy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawGrid(ctx, w, h, step = 16) {
    ctx.save();
    ctx.strokeStyle = 'rgba(105, 175, 145, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = step; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = step; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawCompact(canvas, reduced) {
    const { w, h } = this.syncCanvasSize(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#030b0d';
    ctx.fillRect(0, 0, w, h);
    this.drawGrid(ctx, w, h, 14);

    if (this.params.ecgLive) {
      this.drawSweepChannel(ctx, {
        buf: this.ecgBuf,
        mask: this.liveMaskEcg,
        yMid: h * 0.64,
        yScale: h * 0.44,
        w,
        color: '#76ef9e',
        live: true,
        offLabel: 'ECG LEADS OFF',
        reduced
      });
    } else if (this.params.spo2Live) {
      this.drawSweepChannel(ctx, {
        buf: this.plethBuf,
        mask: this.liveMaskSpo2,
        yMid: h * 0.56,
        yScale: h * 0.36,
        w,
        color: '#6fd8f5',
        live: true,
        offLabel: 'PLETH',
        reduced
      });
    } else {
      this.drawSweepChannel(ctx, {
        buf: this.ecgBuf,
        mask: this.liveMaskEcg,
        yMid: h * 0.55,
        yScale: h * 0.4,
        w,
        color: '#76ef9e',
        live: false,
        offLabel: 'LEADS OFF · CONNECT SENSORS',
        reduced
      });
    }
  }

  drawFull(canvas, reduced) {
    const { w, h } = this.syncCanvasSize(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#040c10';
    ctx.fillRect(0, 0, w, h);
    this.drawGrid(ctx, w, h, 18);

    const bandH = h / 3;

    // Channel divider lines & labels
    ctx.save();
    ctx.strokeStyle = 'rgba(160, 204, 218, 0.12)';
    ctx.beginPath();
    ctx.moveTo(0, bandH);
    ctx.lineTo(w, bandH);
    ctx.moveTo(0, bandH * 2);
    ctx.lineTo(w, bandH * 2);
    ctx.stroke();

    ctx.font = '600 12px ui-monospace, Consolas, monospace';
    ctx.fillStyle = 'rgba(118, 239, 158, 0.82)';
    ctx.fillText(this.params.ecgLive ? 'II · ECG (10 mm/mV)' : 'ECG · leads off', 8, 14);
    ctx.fillStyle = 'rgba(111, 216, 245, 0.82)';
    ctx.fillText(this.params.spo2Live ? `PLETH · SpO₂ (PI ${this.params.perfusionIndex.toFixed(2)})` : 'PLETH · sensor off', 8, bandH + 14);
    ctx.fillStyle = 'rgba(232, 212, 122, 0.82)';
    ctx.fillText(this.params.respLive ? 'RESP · impedance' : 'RESP · leads off', 8, bandH * 2 + 14);
    ctx.restore();

    this.drawSweepChannel(ctx, {
      buf: this.ecgBuf,
      mask: this.liveMaskEcg,
      yMid: bandH * 0.64,
      yScale: bandH * 0.42,
      w,
      color: '#76ef9e',
      live: this.params.ecgLive,
      offLabel: '4-LEAD ECG DISCONNECTED',
      showOffLabel: false,
      reduced
    });

    this.drawSweepChannel(ctx, {
      buf: this.plethBuf,
      mask: this.liveMaskSpo2,
      yMid: bandH * 1.58,
      yScale: bandH * 0.36,
      w,
      color: '#6fd8f5',
      live: this.params.spo2Live,
      offLabel: 'SpO₂ FINGER SENSOR OFF',
      showOffLabel: false,
      reduced
    });

    this.drawSweepChannel(ctx, {
      buf: this.respBuf,
      mask: this.liveMaskEcg,
      yMid: bandH * 2.55,
      yScale: bandH * 0.3,
      w,
      color: '#e8d47a',
      live: this.params.respLive,
      offLabel: 'RESP VIA ECG LEADS OFF',
      showOffLabel: false,
      reduced
    });
  }
}
