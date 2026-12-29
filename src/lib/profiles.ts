import { DEFAULT_PROFILES, defaultCase, type RecordData, type WorkspaceData } from './domain';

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
    for (const item of board.cases || []) {
      for (const id of item.profiles || []) ids.add(id);
      for (const step of item.steps || [])
        for (const id of Object.keys(step.profileUse || {})) ids.add(id);
    }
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

// A step without a mark for the profile follows its use case, so existing steps stay visible.
export const PROFILE_USES = ['Atende', 'Não usa'] as const;
export const stepProfileUse = (step: RecordData, profileId: string): string =>
  step.profileUse?.[profileId] || '';
export const stepServes = (step: RecordData, profileId: string) =>
  stepProfileUse(step, profileId) !== 'Não usa';

/** Profiles a step can mark: those of its use case, or all of them in the default case. */
export const stepProfiles = (
  state: WorkspaceData,
  item: RecordData,
  step: RecordData,
): RecordData[] =>
  item.isDefault
    ? selectableProfiles(state, Object.keys(step.profileUse || {}))
    : (state.profiles || []).filter((profile: RecordData) =>
        (item.profiles || []).includes(profile.id),
      );

export function withProfileUse(step: RecordData, profileId: string, use: string): RecordData {
  const { [profileId]: _, ...rest } = step.profileUse || {};
  return use ? { ...rest, [profileId]: use } : rest;
}

/** Short text for the step card and, in `detail`, the complete reading of the marks. */
export function profileUseSummary(state: WorkspaceData, item: RecordData, step: RecordData) {
  const profiles = stepProfiles(state, item, step);
  const names = (use: string) =>
    profiles.filter((row) => stepProfileUse(step, row.id) === use).map((row) => row.name as string);
  const [served, unused, unmarked] = [...PROFILE_USES, ''].map(names);
  const short = (label: string, list: string[]) =>
    label + ': ' + (list.length === 1 ? list[0] : list.length + ' perfis');
  return {
    label: unused.length
      ? short('Não usa', unused)
      : !served.length
        ? ''
        : unmarked.length
          ? short('Atende', served)
          : 'Atende todos os perfis',
    detail: [
      served.length && 'Atende: ' + served.join(', '),
      unused.length && 'Não usa: ' + unused.join(', '),
      unmarked.length && 'Sem marcação: ' + unmarked.join(', '),
    ]
      .filter(Boolean)
      .join('; '),
  };
}

export const casesFor = (board: RecordData, profileId: string): RecordData[] =>
  profileId === 'all'
    ? board.cases
    : board.cases.filter((item: RecordData) => caseAppliesTo(item, profileId));

/** The chosen case, or the default one when the choice does not serve the profile. */
export const visibleCase = (board: RecordData, chosenId?: string, profileId = 'all'): RecordData =>
  casesFor(board, profileId).find((item) => item.uid === chosenId) || defaultCase(board);

export function uniqueProfileName(state: WorkspaceData, base = 'Novo perfil') {
  const names = new Set((state.profiles || []).map((item: RecordData) => profileKey(item.name)));
  let name = base;
  for (let n = 2; names.has(profileKey(name)); n++) name = base + ' ' + n;
  return name;
}
