// Focused settings presentation. Preference changes retain the existing game actions.
let expanded = null;
const node = (tag, text, cls = '') => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  element.className = cls;
  return element;
};

export function buildSettingsMenu({ state, scene, prefs, actions }) {
  const header = node('header', undefined, 'surface-heading');
  const title = node('div');
  title.append(node('span', 'A perfectly normal shift', 'surface-eyebrow'), node('h2', 'Shift menu'));
  const button = (text, action, key, cls = '') => {
    const control = node('button', text, `menu-control ${cls}`);
    control.type = 'button'; control.onclick = action; control.dataset.focus = key;
    return control;
  };
  header.append(title, button('Return to scene', actions.close, 'menu-close', 'surface-close'));
  const body = node('div', undefined, 'surface-body');
  const quick = node('nav', undefined, 'menu-quick');
  quick.setAttribute('aria-label', 'Shift controls');
  quick.append(button(state.ownPause ? 'Resume shift' : 'Pause shift', actions.pause, 'pause', 'menu-primary'),
    button('Crew tasks', actions.work, 'menu-work'), button('Shift history', actions.history, 'open-log'));
  body.append(quick);

  const section = (id, label, content) => {
    const details = node('details', undefined, 'settings-section');
    details.name = 'shift-settings'; details.dataset.section = id; details.open = expanded === id;
    details.append(node('summary', label), ...content);
    details.ontoggle = () => {
      if (!details.isConnected) return;
      if (details.open) {
        expanded = id;
        for (const other of body.querySelectorAll('details[open]')) if (other !== details) other.open = false;
      } else if (expanded === id) expanded = null;
    };
    body.append(details);
  };
  const select = (label, key, selected, options, change) => {
    const row = node('label', undefined, 'setting-row');
    const control = node('select'); control.dataset.focus = key;
    for (const [value, text] of options) { const option = node('option', text); option.value = value; control.append(option); }
    control.value = selected; control.onchange = () => change(control.value);
    row.append(node('span', label), control); return row;
  };
  const toggle = (label, key, checked, change) => {
    const row = node('label', undefined, 'setting-row setting-toggle');
    const control = node('input'); control.type = 'checkbox'; control.dataset.focus = key;
    control.checked = checked; control.onchange = () => change(control.checked);
    row.append(node('span', label), control); return row;
  };
  section('dialogue', 'Dialogue & accessibility', [
    select('Reading pace', 'reading-pace', prefs.readingSpeed, [['relaxed','Relaxed'],['normal','Normal'],['fast','Brisk'],['manual','Continue when ready']], actions.speed),
    toggle('English translations', 'subtitles-toggle', prefs.subtitles, actions.subtitles),
    toggle('Reduced motion', 'motion-toggle', prefs.reducedMotion, actions.motion),
    button('Task hints & protocol reference', actions.accessibility, 'menu-accessibility')
  ]);
  section('picture', 'Picture', [
    select('Scene framing', 'fit', actions.fit ? 'fit' : 'cinema', [['cinema','Edge-to-edge cinema'],['fit','Show the full image']], value => actions.framing(value === 'fit')),
    button(document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen', actions.fullscreen, 'fullscreen')
  ]);
  const audio = button(!prefs.audioEnabled ? 'Enable game audio' : prefs.muted ? 'Unmute game audio' : 'Mute game audio', actions.audio, 'menu-audio-toggle');
  const sliders = [['Master volume','masterVolume'],['Ambience','ambientVolume'],['Monitor cues','cueVolume']].map(([label,key]) => {
    const row = node('label', undefined, 'setting-slider');
    const range = node('input'); range.type='range'; range.min='0'; range.max='100'; range.value=String(Math.round(prefs[key]*100)); range.dataset.focus='slider-'+key;
    const value=node('output',range.value+'%');
    range.oninput=()=>{value.textContent=range.value+'%';actions.volume(key,Number(range.value)/100)};
    row.append(node('span',label),range,value); return row;
  });
  section('sound', 'Sound', [audio,...sliders,node('p','Ambience and monitor cues. Character dialogue is text only.','settings-note')]);
  const status = state.paused ? state.ownPause ? 'The shift is paused.' : 'Your partner has paused the shift.' : !state.partnerOnline ? 'Waiting for your partner. Patient time is paused.' : 'The shift is live. Patient time continues while browsing.';
  body.append(node('p',status,'settings-note clock-state'),node('p',`${scene.location?.name || scene.title} · ${scene.clock}`,'settings-note'));
  return [header,body];
}
