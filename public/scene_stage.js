// Original local scene staging. Approved reference images remain unchanged.
// Room layouts are fictional dramatic staging pending production and clinical review.
import { seriousScene, usesSceneStaging } from './scene_media.mjs';
export class SceneStage {
  constructor(world) {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'scene-stage';
    this.canvas.setAttribute('aria-hidden', 'true');
    world.prepend(this.canvas);
    this.signature = '';
    this.observer = new ResizeObserver(() => {
      this.signature = '';
      if (this.state) this.update(this.state, this.beat);
    });
    this.observer.observe(world);
  }

  update(state, beat) {
    this.state = state;
    this.beat = beat;
    const x = state.scene;
    const serious = seriousScene(state);
    const staged = usesSceneStaging(state);
    this.canvas.hidden = !staged;
    document.body.classList.toggle('staged-scene', staged);
    document.body.classList.toggle('serious-scene', serious);
    if (!staged) return;
    const location = x.location?.id || '';
    const patientLocation = state.patient?.location;
    const kind = /^10\.(01|02)$/.test(x.id) || /crew_room|crewroom/.test(location) ? 'crew_room' :
      ['landing', 'stairs'].includes(patientLocation) ? 'stairs' :
      /courtyard|trauma_scene/.test(location) && !/bay|hospital/.test(location) ? 'courtyard' :
      /receiv|bay|handover|notaufnahme|schock/.test(location) ? 'hospital' :
      /flat|weber|lindner|apartment/.test(location) ? 'apartment' :
      /rtw_|rear_compartment|drk_cab/.test(location) ? 'ambulance' : 'outside';
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const signature = [x.id, kind, patientLocation, state.patient?.careStatus, state.patient?.equipment?.spo2Connected, serious, width, height].join('|');
    if (signature === this.signature) return;
    this.signature = signature;
    this.canvas.width = Math.round(width * Math.min(devicePixelRatio, 2));
    this.canvas.height = Math.round(height * Math.min(devicePixelRatio, 2));
    const c = this.canvas.getContext('2d');
    c.setTransform(this.canvas.width / 1600, 0, 0, this.canvas.height / 900, 0, 0);
    this.paint(c, kind, state, serious);
  }

  paint(c, kind, state, serious) {
    const rect = (x, y, w, h, fill) => { c.fillStyle = fill; c.fillRect(x, y, w, h); };
    const line = (points, color, width = 2) => {
      c.beginPath(); c.moveTo(...points[0]);
      for (const point of points.slice(1)) c.lineTo(...point);
      c.strokeStyle = color; c.lineWidth = width; c.stroke();
    };
    const poly = (points, color) => {
      c.beginPath(); c.moveTo(...points[0]);
      for (const point of points.slice(1)) c.lineTo(...point);
      c.closePath(); c.fillStyle = color; c.fill();
    };
    const gradient = c.createLinearGradient(0, 0, 0, 900);
    const warm = kind === 'apartment' || kind === 'stairs' || kind === 'crew_room';
    gradient.addColorStop(0, warm ? '#645342' : '#354752');
    gradient.addColorStop(1, '#101c23');
    rect(0, 0, 1600, 900, gradient);
    if (kind === 'outside' || kind === 'courtyard') {
      rect(0, 0, 1600, 510, kind === 'courtyard' ? '#38454b' : '#182a36');
      for (let col = 0; col < 10; col++) {
        const h = 180 + (col * 67 % 180);
        rect(col * 175, 510 - h, 145, h, col % 2 ? '#293942' : '#24323c');
        for (let row = 0; row < 4; row++) rect(col * 175 + 24, 520 - h + row * 55, 36, 22, row % 2 ? '#73735c' : '#283b44');
      }
      poly([[0, 520], [1600, 520], [1600, 900], [0, 900]], '#263640');
      for (let row = 0; row < 7; row++) line([[0, 540 + row * row * 8], [1600, 540 + row * row * 8]], '#51626a55');
      if (kind === 'courtyard') {
        rect(1080, 135, 260, 470, '#142129');
        c.beginPath(); c.arc(1210, 160, 130, Math.PI, 0); c.fillStyle = '#142129'; c.fill();
        rect(95, 200, 150, 270, '#263e4a');
      } else {
        rect(960, 470, 300, 28, '#4b5050');
        rect(985, 500, 22, 95, '#202f36'); rect(1210, 500, 22, 95, '#202f36');
      }
      for (let i = 0; i < 90; i++) {
        const x = i * 181 % 1600; const y = i * 97 % 850;
        line([[x, y], [x - 9, y + 23]], '#b6cdd520', 1);
      }
    } else {
      poly([[0, 0], [480, 135], [480, 575], [0, 900]], warm ? '#584638' : '#2d414a');
      poly([[1600, 0], [1230, 135], [1230, 575], [1600, 900]], warm ? '#493e35' : '#2b3d45');
      poly([[0, 900], [480, 575], [1230, 575], [1600, 900]], warm ? '#514035' : '#344b52');
      for (let i = 0; i < 8; i++) line([[480 + i * 110, 575], [i * 260 - 150, 900]], '#b0aba315');
      rect(730, 180, 230, 380, '#1c2b30');
      rect(745, 195, 200, 355, warm ? '#6b5744' : '#5f8288');
      rect(912, 380, 8, 55, '#c2bfa2');
      rect(1070, 225, 110, 160, '#132935');
      rect(1080, 235, 90, 140, '#53737b');
      line([[1125, 235], [1125, 375]], '#afc6be', 5);
      if (kind === 'apartment') {
        rect(250, 445, 330, 120, '#79654d');
        rect(265, 410, 300, 50, '#aa9070');
        rect(280, 560, 25, 120, '#302e2a'); rect(525, 560, 25, 120, '#302e2a');
        rect(1040, 505, 200, 20, '#8b7658'); rect(1060, 525, 15, 110, '#3a352d');
        rect(1200, 525, 15, 110, '#3a352d');
        rect(1110, 475, 36, 30, '#dad9c4');
        rect(610, 280, 7, 250, '#a99d79');
        poly([[570, 288], [657, 288], [641, 240], [585, 240]], '#d5b985');
      }
      if (kind === 'crew_room') {
        rect(315, 430, 390, 130, '#625347'); rect(330, 400, 360, 48, '#87705a');
        rect(650, 520, 420, 32, '#8a7254'); rect(680, 552, 20, 150, '#403d35'); rect(1010, 552, 20, 150, '#403d35');
        rect(745, 478, 43, 42, '#c4cabb'); rect(922, 478, 43, 42, '#aab8af');
        rect(420, 220, 160, 110, '#1b2c37'); rect(430, 230, 140, 90, '#273e4b');
        line([[500, 230],[500, 320]], '#899c96', 5);
      }
      if (kind === 'ambulance') {
        rect(115, 240, 445, 190, '#a0a8a04d'); rect(140, 260, 170, 140, '#38505a'); rect(330, 260, 205, 140, '#405660');
        rect(1040, 425, 340, 52, '#536a6c'); rect(1070, 477, 38, 190, '#3c535b'); rect(1320, 477, 38, 190, '#3c535b');
        line([[180, 452],[535, 452]], '#a8c3bb', 9); line([[615, 115],[615, 370]], '#c0cbbb', 8);
        rect(760, 90, 260, 14, '#d5e9df'); rect(142, 290, 95, 72, '#213a44');
      }
      if (kind === 'hospital') {
        rect(70, 315, 500, 13, '#9bb5b4'); rect(1260, 315, 340, 13, '#9bb5b4');
        rect(1010, 455, 220, 40, '#75989a'); rect(1025, 495, 20, 120, '#263c44');
        rect(1180, 495, 20, 120, '#263c44');
        rect(675, 75, 350, 12, '#d5e9df');
      }
      if (kind === 'stairs') {
        for (let i = 0; i < 7; i++) {
          rect(450 - i * 30, 490 + i * 42, 600 + i * 60, 40, i % 2 ? '#6e6252' : '#584d42');
        }
        line([[300, 680], [630, 300]], '#9a9c91', 10);
      }
    }
    const withCrew = Boolean(state.patient && state.patient.careStatus !== 'receiving_staff');
    if (withCrew) {
      const cx = kind === 'apartment' ? 840 : 820;
      const location = state.patient.location;
      const seated = location === 'apartment_chair' && !state.patient.equipment?.supinePositioned;
      const onFloor = ['hallway_floor', 'courtyard_ground'].includes(location);
      if (seated) {
        rect(cx - 70, 425, 140, 185, '#48595c');
        rect(cx - 60, 595, 185, 32, '#48595c');
        rect(cx - 45, 620, 15, 70, '#26363b'); rect(cx + 100, 620, 15, 70, '#26363b');
        poly([[cx - 20, 470], [cx + 35, 470], [cx + 75, 600], [cx + 125, 652], [cx - 30, 652]], '#66878d');
        c.beginPath(); c.ellipse(cx + 6, 445, 28, 36, 0, 0, Math.PI * 2); c.fillStyle = '#b3a18b'; c.fill();
      } else {
        const y = onFloor ? 700 : 555;
        if (!onFloor) {
          rect(cx - 100, y, 420, 70, '#192d39');
          rect(cx - 75, y + 63, 18, 95, '#9aadae'); rect(cx + 270, y + 63, 18, 95, '#9aadae');
        }
        poly([[cx - 45, y - 20], [cx + 260, y], [cx + 290, y + 60], [cx - 60, y + 55]], '#66878d');
        c.beginPath(); c.ellipse(cx - 53, y - 24, 28, 36, -0.3, 0, Math.PI * 2); c.fillStyle = '#b3a18b'; c.fill();
      }
      rect(cx + 365, 490, 100, 90, '#172731'); rect(cx + 377, 503, 76, 55, '#10262a');
      if (state.patient.equipment?.spo2Connected) line([[cx + 380, 540], [cx + 390, 540], [cx + 399, 518], [cx + 411, 548], [cx + 425, 528], [cx + 447, 535]], '#7ecfc1', 3);
    }
    const light = c.createRadialGradient(850, 250, 30, 800, 350, 820);
    light.addColorStop(0, warm ? '#ffe2ae20' : '#d4ffff12'); light.addColorStop(1, '#020b1499');
    rect(0, 0, 1600, 900, light);
    if (serious) rect(0, 0, 1600, 900, '#0c172a55');
  }
}
