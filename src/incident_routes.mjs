export const INCIDENT_ROUTES = {
  fall: { loading: '03.07', departure: '03.08', transport: ['03.09'], handover: '03.10', hospital: 'Agaplesion Markus Krankenhaus' },
  trauma: { loading: '06.11', departure: '06.12', transport: ['06.13', '06.14', '06.15'], handover: '06.16', hospital: 'Uniklinik Frankfurt' },
  evening: { loading: '08.04', departure: '08.05', transport: ['08.05', '08.06', '08.07', '08.08', '08.09'], handover: '08.10', hospital: 'Universitätsklinikum' }
};

export function patientLocation(patient) {
  return patient?.patientLocation ?? patient?.physiology?.patientLocation ?? null;
}

export function setPatientLocation(patient, location) {
  patient.patientLocation = location;
  if (patient.physiology) patient.physiology.patientLocation = location;
}

export function fictionalLoss(patient) {
  return Boolean(patient && (patient.stability <= 0 || (patient.base.unsurvivable && patient.stability < 25)));
}

function routeConversation(base, phase, location, opening, tasks, options = []) {
  const id = base.id + '_' + phase;
  return {
    ...base, id, phase, phaseLabel: location.subtitle, location, asset: null,
    stableAsset: null, tasks, entryNode: id, interruptOnTimeout: null,
    nodes: {
      [id]: {
        speaker: options.length ? 'liv' : 'auto',
        choiceStyle: 'clinical', topic: phase,
        opening: [{ speaker: 'Narrator', kind: 'env', text: opening }],
        ...(options.length ? {
          choices: options.map(([suffix, text]) => ({ id: id + '_' + suffix, text, next: 'ADVANCE_SCENE' }))
        } : { next: 'QUIET' })
      }
    }
  };
}

export function receivingBay(base, route, location) {
  const inside = location === 'receiving_area';
  return routeConversation(base, 'receiving_bay', {
    id: base.location.id + (inside ? '_transfer_area' : '_receiving_bay'),
    name: route.hospital + (inside ? ' · Receiving area' : ' · Ambulance receiving bay'),
    subtitle: inside ? 'Receiving staff ready for transfer' : 'Parked · Cooperative unloading required',
    indoor: true, inVehicle: false, moving: false, driverRole: null
  }, 'The ambulance stops in the receiving bay. The receiving team clears a path from the rear doors.', []);
}

export function lossClosure(base, routeState) {
  const arrival = routeState.outcome === 'loss_at_bay';
  const transit = routeState.outcome === 'loss_in_transit';
  const spec = routeConversation(base, routeState.outcome, routeState.location,
    arrival ? 'The receiving team asks the crew to stay in the bay. Liv lowers the radio and takes a breath.'
      : transit ? 'The ambulance pulls over. Liv lets dispatch know where they have stopped.'
        : 'The crew stays with the patient. Liv calls dispatch from the scene.',
    [], [
      ['account', 'Let’s record what we actually saw and what we did. Dispatch has the incident from here.'],
      ['pause', 'Give me a moment. Then we can confirm the incident closure with dispatch together.']
    ]);
  for (const choice of spec.nodes[spec.entryNode].choices) {
    choice.autoExchange = [{speaker:'Narrator',kind:'env',text: arrival
      ? 'After the receiving incident team takes over in the bay, the crew recovers its empty stretcher and equipment. Dispatch releases them from this incident.'
      : 'Later, an incident support team takes over at the recorded location. The crew recovers its empty stretcher and equipment before dispatch releases them from this incident.'}];
  }
  return { ...spec, title: 'Incident closure', fictionalClosure: true };
}

export function unstableTransport(base) {
  return routeConversation(base, 'critical_transport', { ...base.location, subtitle: 'Critical transport · Care takes priority' },
    'The conversation stops as the patient’s condition changes. The crew turns its attention back to the patient.',
    base.tasks, [
      ['update', 'Let’s give receiving an update based on what we’ve actually checked.'],
      ['focus', 'Keep talking me through what you see. We’ll stay focused on the patient.']
    ]);
}

export function lossAftermath(base, phase) {
  const location = {
    id: 'incident_support_staging', name: 'Crew support and vehicle staging',
    subtitle: phase === 'loss_cleanup' ? 'Vehicle and equipment check' : 'Crew reflection',
    indoor: phase === 'loss_cleanup', inVehicle: phase === 'loss_cleanup', moving: false, driverRole: null
  };
  return routeConversation(base, phase, location, phase === 'loss_cleanup'
    ? 'After dispatch releases the crew, they return to staging to check the vehicle and the equipment they used.'
    : 'The crew takes a quiet moment after the incident closure.', base.tasks,
  phase === 'loss_cleanup' ? [
    ['check', 'We’ll check what was actually used and clean or replace it before we sign off.'],
    ['space', 'I’ll give you some space while we get the vehicle sorted.']
  ] : [
    ['talk', 'We can talk through what happened and make sure we leave room for the things we still don’t know.'],
    ['quiet', 'Can we sit quietly for a minute? We can pick up the review when we’re ready.']
  ]);
}
