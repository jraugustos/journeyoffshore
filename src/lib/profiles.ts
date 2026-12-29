import { DEFAULT_PROFILES, type RecordData, type WorkspaceData } from './domain';

// Links store the profile ID. The four original profiles use their own name as ID, so
// selections recorded before this registry existed keep resolving without being rewritten.
export const profileKey = (name: unknown) =>
  String(name ?? '')
    .trim()
    .toLocaleLowerCase('pt-BR');

function linkedProfiles(state: RecordData) {
  const ids = new Set<string>();
  for (const board of state.boards || []) {
    for (const row of board.profiles || []) if (row.group) ids.add(row.group);
    for (const offer of board.offers || []) {
      for (const id of Object.keys(offer.eligibility || {})) ids.add(id);
      for (const id of Object.keys(offer.eligibilityNotes || {})) ids.add(id);
    }
    for (const item of board.cases || []) for (const id of item.profiles || []) ids.add(id);
  }
  return ids;
}

// Idempotent and deterministic: runs on every read and on import.
export function ensureProfiles<T extends RecordData>(state: T): T {
  const current: RecordData[] = Array.isArray(state.profiles) ? state.profiles : [];
  const profiles = Array.isArray(state.profiles)
    ? [...current]
    : DEFAULT_PROFILES.map((name) => ({ id: name, name, description: '', status: 'Ativo' }));
  const ids = new Set(profiles.map((item) => item.id));
  const names = new Set(profiles.map((item) => profileKey(item.name)));
  for (const id of linkedProfiles(state)) {
    if (ids.has(id) || !id.trim()) continue;
    let name = id.trim();
    for (let n = 1; names.has(profileKey(name)); n++)
      name = `${id.trim()} (vínculo anterior${n > 1 ? ' ' + n : ''})`;
    profiles.push({ id, name, description: '', status: 'Ativo' });
    ids.add(id);
    names.add(profileKey(name));
  }
  if (!Array.isArray(state.profiles) || profiles.length !== current.length)
    (state as RecordData).profiles = profiles;
  return state;
}

export const profileName = (state: WorkspaceData, id: string) =>
  state.profiles?.find((item: RecordData) => item.id === id)?.name || id;

// Inactive profiles leave new choices but stay visible wherever they are already linked.
export const selectableProfiles = (state: WorkspaceData, linked: string[] = []): RecordData[] =>
  (state.profiles || []).filter(
    (item: RecordData) => item.status !== 'Inativo' || linked.includes(item.id),
  );

// The default case is the common reference of its front, so it applies to every profile.
export const caseAppliesTo = (item: RecordData, profileId: string) =>
  !!item.isDefault || (item.profiles || []).includes(profileId);

export const caseProfileNames = (state: WorkspaceData, item: RecordData): string[] =>
  (item.isDefault
    ? selectableProfiles(state, item.profiles).map((profile) => profile.id)
    : item.profiles || []
  ).map((id: string) => profileName(state, id));

export function uniqueProfileName(state: WorkspaceData, base = 'Novo perfil') {
  const names = new Set((state.profiles || []).map((item: RecordData) => profileKey(item.name)));
  let name = base;
  for (let n = 2; names.has(profileKey(name)); n++) name = base + ' ' + n;
  return name;
}
