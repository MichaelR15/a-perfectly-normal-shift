// Versioned fictional game-object geometry, shared by rendering and authoritative proof checks.
// Coordinates describe the illustrated objects, not clinical placement guidance.
const point = (id, x, y, label) => ({ id, x, y, label });
const grid = (labels, x = 0.20, y = 0.36, dx = 0.20, dy = 0.28) => labels.map((label, i) => point(i + 1, x + (i % 4) * dx, y + Math.floor(i / 4) * dy, label));
export const TASK_SPACE = Object.freeze({ width: 1000, height: 600 });

export function taskGeometry(type, action, payload = {}) {
  const g = { scene: type, start: [0.17, 0.73], target: [0.70, 0.43], radius: 0.045, points: [], control: 'Work with the highlighted object' };
  if (type === 'ecg_placement') {
    const regions = { ra: [0.43, 0.32], la: [0.67, 0.32], rl: [0.43, 0.68], ll: [0.67, 0.68] };
    g.target = regions[payload.region] || regions.ra; g.control = `${String(payload.region || 'RA').toUpperCase()} electrode`;
  } else if (type === 'spo2_nibp_setup') {
    if (payload.region === 'finger_sensor') { g.target = [0.58, 0.46]; g.control = 'Finger sensor'; }
    else if (payload.region === 'hose_lock') { g.start = [0.26, 0.72]; g.target = [0.72, 0.74]; g.control = 'Pressure hose connector'; }
    else { g.points = [point(1,.40,.31,'Upper cuff edge'),point(2,.64,.31,'Outer fastening'),point(3,.64,.67,'Lower fastening'),point(4,.40,.67,'Inner cuff edge')]; g.control = 'Cuff fastening'; }
  } else if (type === 'physical_assessment') {
    g.target = ({ head_neuro:[.55,.20], chest_resp:[.55,.43], abdomen_pelvis:[.55,.64], extremities_perfusion:[.78,.60] })[payload.region] || [.55,.43];
    g.control = ({ head_neuro:'Head and responsiveness',chest_resp:'Chest and breathing',abdomen_pelvis:'Abdomen and pelvis',extremities_perfusion:'Hand and circulation' })[payload.region];
  } else if (type === 'med_preparation') {
    g.target = action === 'verify' ? [.73,.70] : [.23,.55];
    g.points = [point(1,.39,.37,'Top left label corner'),point(2,.73,.37,'Top right label corner'),point(3,.73,.66,'Bottom right label corner'),point(4,.39,.66,'Bottom left label corner')];
    g.control = action === 'verify' ? 'Independent label check' : action === 'administer' ? 'Authorisation control' : 'Preparation control';
  } else if (type === 'bleeding_control') {
    g.target = ({ forearm_bleed:[.73,.60], flank_bleed:[.66,.62], chest_wall_seal:[.64,.39] })[payload.siteId] || [.73,.60]; g.control = 'Selected dressing site';
  } else if (type === 'oxygen_ventilator_setup') {
    g.start = [.24,.70]; g.target = action === 'attach_mask' ? [.69,.40] : [.22,.32]; g.control = action === 'attach_mask' ? 'Mask' : 'Simulation preset dial';
  } else if (type === 'patient_movement') {
    const destinations = { deploy:[.72,.62], prepare_unload:[.72,.62], dock:[.76,.58], unload:[.30,.58], move_to_receiving:[.72,.58], transfer_to_staff:[.68,.46] };
    g.start = action === 'unload' ? [.76,.58] : action === 'transfer_to_staff' ? [.30,.46] : [.24,.62];
    g.target = destinations[action] || [.24,.62];
    g.points = [point(1,.31,.41,'Near head rail'),point(2,.70,.41,'Far head rail'),point(3,.70,.54,'Foot belt'),point(4,.31,.54,'Head belt')];
    g.control = action === 'verify' ? 'Your lifting handle' : action === 'move_route' ? 'Keep both handles level' : action === 'rails_belts' ? 'Rails and belt catches' : 'Stretcher handle';
  } else if (type === 'patient_positioning') {
    const positions = { supine:{start:[.30,.28],target:[.30,.46]},leg_elevation:{start:[.77,.50],target:[.77,.31]},semi_recumbent:{start:[.30,.46],target:[.30,.28]} };
    Object.assign(g,positions[payload.position] || positions.supine); g.control = payload.position === 'leg_elevation' ? 'Leg support' : 'Back support';
  } else if (type === 'decon_cleanup') {
    const id = payload.stepId;
    if (['remove_ppe','change_clothing','dispose_supplies'].includes(id)) { g.start = [.32,.42]; g.target = [.76,.64]; g.control = id === 'change_clothing' ? 'Clean uniform' : id === 'remove_ppe' ? 'Used PPE' : 'Used supplies'; }
    else if (id === 'replace_ppe' || id === 'restock_supplies') { g.points = grid(id === 'replace_ppe' ? ['Gloves','Mask','Eye protection','Apron','Gloves','Mask','Wipes','Clean pack'] : ['Electrodes','Dressings','Wipes','Labels','Sensor covers','Clean tubing','Gloves','Test kit']); g.control = 'Check and place each stock item'; }
    else if (id === 'confirm_readiness') { g.points = [point(1,.22,.35,'Monitor'),point(2,.72,.35,'Equipment bag'),point(3,.72,.72,'Clean supplies'),point(4,.22,.72,'Vehicle surfaces')]; g.control = 'Readiness check'; }
    else { g.points = [point(1,.29,.30,'Upper left surface'),point(2,.72,.30,'Upper right surface'),point(3,.72,.70,'Lower right surface'),point(4,.29,.70,'Lower left surface')]; g.control = 'Wipe the marked surface'; }
  } else if (type === 'equipment_inspection') {
    if (payload.item === 'pax_seals') g.points = grid(['Upper left latch','Upper centre latch','Upper right latch','Side latch','Lower left latch','Lower centre latch','Lower right latch','Zip seal']);
    else if (payload.item === 'oxygen_pressure') g.points = [point(1,.30,.26,'Valve'),point(2,.55,.36,'Cylinder gauge'),point(3,.70,.62,'Hose seal'),point(4,.30,.72,'Cylinder restraint')];
    else if (payload.item === 'ppe_stock') g.points = [point(1,.22,.51,'Glove pack'),point(2,.41,.51,'Masks'),point(3,.60,.51,'Eye protection'),point(4,.79,.51,'Aprons')];
    else g.points = [point(1,.76,.72,'Power control'),point(2,.43,.32,'Battery display'),point(3,.26,.73,'Lead connection'),point(4,.66,.49,'Status display')];
    g.control = payload.item === 'oxygen_pressure' ? 'Cylinder readiness' : payload.item === 'pax_seals' ? 'Bag fasteners' : payload.item === 'ppe_stock' ? 'PPE stock' : 'Monitor readiness';
  }
  if (action === 'verify' && type === 'patient_movement') g.target = [.24,.62];
  return g;
}

export function fitTaskSpace(width, height) {
  const scale = Math.min(width / TASK_SPACE.width, height / TASK_SPACE.height);
  return { scale, x: (width - TASK_SPACE.width * scale) / 2, y: (height - TASK_SPACE.height * scale) / 2 };
}
