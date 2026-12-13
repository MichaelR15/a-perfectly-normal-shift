// V0.7a German Emergency-Service-Inspired MDT, Radio & Authoritative Supporting-Resource Simulation

export const FMS_STATUS_LABELS = {
  1: 'Status 1 · Einsatzbereit über Funk',
  2: 'Status 2 · Einsatzbereit auf Wache',
  3: 'Status 3 · Einsatz übernommen',
  4: 'Status 4 · Am Einsatzort',
  6: 'Status 6 · Nicht einsatzbereit (Decon/Restock)',
  7: 'Status 7 · Patient aufgenommen (Transport)',
  8: 'Status 8 · Am Zielkrankenhaus'
};

export function createMdtState() {
  return {
    incidentId: null,
    dispatchTime: '13:45',
    category: 'Standby',
    location: 'DRK Rettungswache Frankfurt · Bay 2',
    description: 'F-RK 9202 logged on for afternoon shift.',
    reportedPatient: 'No active incident',
    hazards: 'None reported',
    accessInfo: 'Station Bay 2',
    vehicleStatus: 2,
    destination: null,
    notes: [],
    radioLog: [],
    timeline: [{ time: 0, label: 'FMS Status 2 — Einsatzbereit auf Wache' }],
    resources: {
      nef: {
        id: 'nef',
        label: 'NEF Nordwest (Emergency Physician)',
        status: 'unrequested', // 'unrequested' | 'requested' | 'assigned' | 'delayed' | 'arrived' | 'unavailable' | 'hospital_only'
        etaSeconds: null,
        requestedAt: null,
        arrivedAt: null,
        interventionCompleted: false
      },
      jonas: {
        id: 'jonas',
        label: 'Supporting Driver Jonas (Fictional Staffing)',
        status: 'unrequested',
        etaSeconds: null,
        requestedAt: null,
        arrivedAt: null,
        drivingActive: false
      },
      police: {
        id: 'police',
        label: 'Landespolizei Frankfurt',
        status: 'unrequested',
        sceneSecured: false
      },
      schockraum: {
        id: 'schockraum',
        label: 'Receiving Hospital / Schockraum',
        status: 'unrequested',
        preAlertedAt: null,
        destinationName: null
      }
    }
  };
}

export function syncMdtForScene(mdt, scene, convSpec, shiftState, clockSeconds = 0) {
  if (!mdt || !scene) return;
  const id = scene.id;
  const t = Math.floor(clockSeconds);

  if (id === '02.07' || id === '03.01') {
    mdt.incidentId = 'FFM-2026-0418';
    mdt.dispatchTime = '14:27';
    mdt.category = 'Sturz in Wohnung (Fall at Home)';
    mdt.location = 'Leipziger Straße 18, Bockenheim (1. OG links)';
    mdt.description = 'Wife reports 74yo husband slipped in hallway, unable to stand, felt strange beforehand.';
    mdt.reportedPatient = 'Herr Weber, 74, conscious, speaking';
    mdt.hazards = 'Narrow 1. OG stairwell';
    mdt.accessInfo = 'Frau Weber opening front street door';
    mdt.vehicleStatus = id === '03.01' ? 3 : 2;
    mdt.destination = 'Agaplesion Markus Krankenhaus (planned)';
  } else if (id === '03.02') {
    mdt.vehicleStatus = 4;
  } else if (id === '03.09') {
    mdt.vehicleStatus = 7;
  } else if (id === '03.10') {
    mdt.vehicleStatus = 8;
  } else if (id === '04.01' || id === '04.02') {
    mdt.vehicleStatus = 6;
  } else if (id === '04.05' || id === '05.01') {
    mdt.vehicleStatus = 1;
    mdt.incidentId = null;
    mdt.category = 'Standby · Break';
    mdt.location = 'Main Embankment Apron';
    mdt.reportedPatient = 'No active incident';
  } else if (id === '05.09' || id === '06.01') {
    mdt.incidentId = 'FFM-2026-0482';
    mdt.dispatchTime = '17:48';
    mdt.category = 'PRIORITÄT 1 · Stichverletzung mehrfach';
    mdt.location = 'Taunusstraße Innenhof, Bahnhofsviertel';
    mdt.description = 'Aftermath of penetrating trauma in courtyard; police report suspect fled and perimeter held.';
    mdt.reportedPatient = 'Male approx. 30, heavy blood loss reported';
    mdt.hazards = 'Confirm police perimeter clearance before entry';
    mdt.accessInfo = 'Archway entrance; Landespolizei waving crew in';
    mdt.vehicleStatus = 3;
    mdt.destination = 'Universitätsklinikum Frankfurt · Schockraum 1';
    mdt.resources.police.status = 'arrived';
    mdt.resources.police.sceneSecured = true;

    const mode = shiftState?.supportingResources?.traumaBackupMode;
    if (mode === 'arrives_before_transport') {
      mdt.resources.nef.status = 'assigned';
      mdt.resources.nef.etaSeconds = 360;
    } else if (mode === 'arrives_late_on_scene') {
      mdt.resources.nef.status = 'delayed';
      mdt.resources.nef.etaSeconds = 540;
    } else if (mode === 'unavailable_before_transport') {
      mdt.resources.nef.status = 'unavailable';
      mdt.resources.nef.etaSeconds = null;
      mdt.resources.jonas.status = 'assigned';
      mdt.resources.jonas.etaSeconds = 180;
    } else if (mode === 'hospital_only') {
      mdt.resources.nef.status = 'hospital_only';
      mdt.resources.nef.etaSeconds = null;
      mdt.resources.jonas.status = 'assigned';
      mdt.resources.jonas.etaSeconds = 150;
      mdt.resources.schockraum.status = 'assigned';
      mdt.resources.schockraum.destinationName = 'Uniklinik Frankfurt Schockraum 1 (Direct Support)';
    }
  } else if (id === '06.02') {
    mdt.vehicleStatus = 4;
  } else if (id === '06.09' && shiftState?.supportingResources?.physicianArrived) {
    mdt.resources.nef.status = 'arrived';
    mdt.resources.nef.etaSeconds = 0;
    mdt.resources.nef.arrivedAt = t;
  } else if (id === '06.10' && shiftState?.supportingResources?.physicianArrived) {
    mdt.resources.nef.status = 'arrived';
    mdt.resources.nef.etaSeconds = 0;
    mdt.resources.nef.arrivedAt = t;
  } else if (id === '06.12') {
    if (shiftState?.supportingResources?.jonasDriving) {
      mdt.resources.jonas.status = 'arrived';
      mdt.resources.jonas.drivingActive = true;
      mdt.resources.jonas.arrivedAt = t;
    }
  } else if (id === '06.13' || id === '06.14') {
    mdt.vehicleStatus = 7;
  } else if (id === '06.16') {
    mdt.vehicleStatus = 8;
  } else if (id === '07.01') {
    mdt.vehicleStatus = 6;
  } else if (id === '07.05') {
    mdt.vehicleStatus = 1;
  } else if (id === '08.01') {
    if (mdt.incidentId !== 'FFM-2026-0519') mdt.resources = createMdtState().resources;
    mdt.incidentId = 'FFM-2026-0519';
    mdt.dispatchTime = '19:35';
    mdt.category = 'Schwindel / Schwäche (Evening Dizziness)';
    mdt.location = 'Sachsenhausen Altbau · 2. OG links';
    mdt.description = 'Markus Lindner, 46, self-referred via 112 for dizziness and weakness, responsive.';
    mdt.reportedPatient = 'Markus Lindner, 46, alert';
    mdt.hazards = 'Curving 2nd-floor Altbau stairwell';
    mdt.accessInfo = 'Buzzer 2. OG Lindner';
    mdt.vehicleStatus = 3;
    mdt.destination = 'Notaufnahme Sachsenhausen / Uniklinik';
    mdt.resources.jonas.status = 'assigned';
  } else if (id === '08.02') {
    mdt.vehicleStatus = 4;
  } else if (id === '08.05') {
    mdt.vehicleStatus = 7;
    mdt.resources.jonas.status = 'arrived';
    mdt.resources.jonas.drivingActive = true;
  } else if (id === '08.10') {
    mdt.vehicleStatus = 8;
  } else if (id === '09.01') {
    mdt.vehicleStatus = 2;
    mdt.incidentId = null;
    mdt.category = 'End of Shift · Station Bay 2';
    mdt.location = 'DRK Rettungswache Frankfurt';
  }
}

export function stepMdtTimers(mdt, dt, shiftState = null, clockSeconds = 0) {
  if (!mdt?.resources) return;
  for (const res of Object.values(mdt.resources)) {
    if (typeof res.etaSeconds === 'number' && res.etaSeconds > 0 && ['assigned', 'delayed', 'requested'].includes(res.status)) {
      res.etaSeconds = Math.max(0, Number((res.etaSeconds - dt).toFixed(1)));
      if (res.etaSeconds === 0) {
        res.status = 'arrived';
        res.arrivedAt = Math.floor(clockSeconds);
        mdt.timeline.push({ time: res.arrivedAt, label: `${res.label} arrived on scene` });
        if (res.id === 'nef' && shiftState?.supportingResources) {
          shiftState.supportingResources.physicianArrived = true;
        }
        if (res.id === 'jonas' && shiftState?.supportingResources) {
          res.drivingActive = true;
          shiftState.supportingResources.jonasDriving = true;
        }
      }
    }
  }
}

export function handleMdtRadioAction(mdt, { op, detail, actor, clockSeconds = 0 }) {
  const t = Math.floor(clockSeconds);
  if (op === 'request_nef_eta') {
    const nef = mdt.resources.nef;
    if (nef.status === 'unrequested') nef.status = 'requested';
    nef.requestedAt = nef.requestedAt ?? t;
    const reply =
      nef.status === 'arrived'
        ? 'NEF is already on scene.'
        : nef.status === 'unavailable'
          ? 'Leitstelle: No NEF available before transport in this scenario. Coordinate the current plan with dispatch.'
          : nef.status === 'hospital_only'
            ? 'Leitstelle: All city NEFs committed; Schockraum 1 alerted for direct hospital-only physician takeover.'
            : `Leitstelle: NEF status ${nef.status}, ETA approx. ${Math.ceil((nef.etaSeconds ?? 300) / 60)} min.`;
    mdt.radioLog.push({ at: t, actor, op, text: reply });
    mdt.timeline.push({ time: t, label: `${actor}: Requested NEF update` });
    return { text: reply };
  }

  if (op === 'pre_alert_hospital') {
    mdt.resources.schockraum.status = 'assigned';
    mdt.resources.schockraum.preAlertedAt = t;
    const dest = detail || mdt.destination || 'Receiving Notaufnahme';
    mdt.resources.schockraum.destinationName = dest;
    const reply = `Leitstelle: Pre-alert logged for ${dest}. Receiving team notified.`;
    mdt.radioLog.push({ at: t, actor, op, text: reply });
    mdt.timeline.push({ time: t, label: `${actor}: Pre-alerted ${dest}` });
    return { text: reply };
  }

  if (op === 'request_driver_jonas') {
    mdt.resources.jonas.requestedAt = mdt.resources.jonas.requestedAt ?? t;
    if (mdt.resources.jonas.status === 'unrequested') {
      mdt.resources.jonas.status = 'assigned';
      mdt.resources.jonas.etaSeconds = 120;
    }
    const driver = mdt.resources.jonas;
    const reply = driver.drivingActive ? 'Leitstelle: Jonas is currently driving F-RK 9202.'
      : driver.status === 'arrived' ? 'Leitstelle: Jonas is with the crew. Coordinate the agreed driving assignment.'
      : driver.status === 'unavailable' ? 'Leitstelle: Driver support is unavailable. Dispatch is reviewing the scenario plan.'
      : driver.status === 'hospital_only' ? 'Leitstelle: Driver support is arranged at the receiving hospital.'
      : ['assigned', 'requested', 'delayed'].includes(driver.status) ? `Leitstelle: Jonas is ${driver.status === 'delayed' ? 'delayed' : 'en route'}; ${Number.isFinite(driver.etaSeconds) ? `ETA approximately ${Math.ceil(driver.etaSeconds / 60)} min` : 'ETA not confirmed'}.`
      : 'Leitstelle: Jonas’s current availability is not confirmed.';
    mdt.radioLog.push({ at: t, actor, op, text: reply });
    mdt.timeline.push({ time: t, label: `${actor}: Confirmed driver Jonas` });
    return { text: reply };
  }

  if (op === 'set_status') {
    const code = Number(detail);
    if (!Number.isInteger(code) || !Object.hasOwn(FMS_STATUS_LABELS, code)) throw Error('Invalid FMS status code');
    mdt.vehicleStatus = code;
    mdt.timeline.push({ time: t, label: `${actor}: ${FMS_STATUS_LABELS[code]}` });
    return { text: FMS_STATUS_LABELS[code] };
  }

  throw Error(`Unknown MDT radio action: ${op}`);
}
