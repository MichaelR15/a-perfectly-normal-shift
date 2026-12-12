// Shared by the renderer and the reproducible media audit.
export const stagedSceneIds = ['06.17', '10.01', '10.02', '10.03'];
export function resolveSceneAsset(state) {
  const scene = state.scene;
  if (scene.id === '01.05') return 'B09';
  if (state.patient && ['ambulance_rear', 'in_ambulance'].includes(state.patient.location) && ['03.07', '06.11', '08.04'].includes(scene.id)) return 'B08';
  return scene.asset ?? null;
}
export function seriousScene(state) {
  const seriousHistory = state.personalHighlights?.seriousClinicalTone || Object.values(state.shiftState?.patientOutcomes ?? {}).some(outcome => ['loss', 'critical'].includes(outcome));
  return Boolean(state.patient?.careStatus === 'incident_closure' || seriousHistory && ['04.03', '06.17', '07.02', '09.02'].includes(state.scene.id));
}
export function usesSceneStaging(state) {
  return !resolveSceneAsset(state) || seriousScene(state) || stagedSceneIds.includes(state.scene.id);
}
