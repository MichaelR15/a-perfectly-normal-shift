import test from 'node:test';
import assert from 'node:assert/strict';
import { CorpulsWaveformRenderer } from '../public/monitor_canvas.js';
import { MediaDirector } from '../public/media_director.js';

test('Monitor schedules no frames when hidden, disconnected, paused or reduced-motion static', () => {
  const previous = Object.fromEntries(['document','requestAnimationFrame','cancelAnimationFrame'].map(key => [key, globalThis[key]]));
  const frames = new Map(), listeners = new Map();
  let nextId = 0, reduced = false, visible = false, draws = 0;
  globalThis.document = { hidden: false, body: { classList: { contains: () => reduced } },
    addEventListener: (key, fn) => listeners.set(key, fn), removeEventListener: key => listeners.delete(key) };
  globalThis.requestAnimationFrame = fn => { frames.set(++nextId, fn); return nextId; };
  globalThis.cancelAnimationFrame = id => frames.delete(id);
  const flush = () => { const scheduled = [...frames.values()]; frames.clear(); for (const fn of scheduled) fn(performance.now() + 16); };
  const renderer = new CorpulsWaveformRenderer();
  renderer.drawCompact = () => draws++;
  const canvas = { isConnected: true, getClientRects: () => visible ? [{}] : [] };
  try {
    renderer.attachCompact(canvas);
    assert.equal(frames.size, 0);
    visible = true;
    renderer.attachCompact(canvas);
    flush();
    assert.equal(draws, 1);
    assert.equal(frames.size, 0, 'Leads-off display is static');
    renderer.updateParams({ ecgLive: true });
    flush();
    assert.equal(frames.size, 1);
    document.hidden = true; listeners.get('visibilitychange')();
    assert.equal(frames.size, 0);
    document.hidden = false; listeners.get('visibilitychange')();
    flush();
    assert.equal(frames.size, 1);
    renderer.updateParams({ ecgLive: true }, true);
    flush();
    assert.equal(frames.size, 0);
    reduced = true;
    renderer.updateParams({ ecgLive: true }, false);
    flush();
    assert.equal(frames.size, 0);
    reduced = false;
    renderer.updateParams({ ecgLive: true }, false);
    canvas.isConnected = false;
    flush();
    assert.equal(frames.size, 0);
    renderer.dispose();
    assert.equal(listeners.size, 0);
  } finally {
    renderer.dispose();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
    }
  }
});

test('A late video readiness callback respects a newer pause and scene', () => {
  const previous = { document: globalThis.document, localStorage: globalThis.localStorage };
  let plays = 0;
  globalThis.document = { body: { dataset: {}, classList: { toggle() {} } } };
  globalThis.localStorage = { getItem: () => null };
  const video = { hidden: true, paused: true, pause() { this.paused = true; },
    play() { plays++; this.paused = false; return Promise.resolve(); }, removeAttribute() {}, load() {} };
  try {
    const director = new MediaDirector({ imgFront: { hidden: true, removeAttribute() {} }, videoEl: video, missingEl: { hidden: false } });
    director.manifest = { first: { loop: '/first.mp4' }, second: { loop: '/second.mp4' } };
    director.setAmbientProfile = () => {};
    director.setScene({ sceneId: 'first', paused: false });
    const oldReady = video.oncanplay;
    director.setScene({ sceneId: 'first', paused: true });
    oldReady();
    assert.equal(plays, 0);
    assert.equal(video.paused, true);
    director.setScene({ sceneId: 'second', paused: true });
    oldReady();
    assert.equal(video.hidden, true, 'Old scene cannot reveal the new video');
    video.oncanplay();
    assert.equal(plays, 0);
    director.setScene({ sceneId: 'second', paused: false });
    assert.equal(plays, 1);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
    }
  }
});
