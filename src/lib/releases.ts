import { RELEASES, type RecordData, type WorkspaceData } from './domain';
import { canonicalPhase, isLegalDayOne } from './presentation';

// The step owns the release. Everything a feature shows is derived from its linked steps.
export const stepPhase = (step: RecordData) => {
  const phase = canonicalPhase(step.release);
  return RELEASES.includes(phase) ? phase : '';
};

export type StepLink = { board: RecordData; item: RecordData; step: RecordData; phase: string };

export function featureLinks(state: WorkspaceData): Map<string, StepLink[]> {
  const links = new Map<string, StepLink[]>();
  for (const board of state.boards)
    for (const item of board.cases)
      for (const step of item.steps)
        for (const id of new Set<string>(step.featureIds || [])) {
          if (!links.has(id)) links.set(id, []);
          links.get(id)!.push({ board, item, step, phase: stepPhase(step) });
        }
  return links;
}

/** Distinct releases of the linked steps, in roadmap order; '' means a step without release. */
export const linkPhases = (links: StepLink[] = []): string[] =>
  [...RELEASES, ''].filter((phase) => links.some((link) => link.phase === phase));

export type Visibility = { kind: 'scheduled' | 'undated' | 'no-step' | 'no-context'; text: string };
export function featureVisibility(
  state: WorkspaceData,
  id: string,
  links: StepLink[] = featureLinks(state).get(id) || [],
): Visibility {
  if (links.some((link) => link.phase))
    return {
      kind: 'scheduled',
      text: 'Na Timeline Aprofundada, nos marcos das etapas vinculadas.',
    };
  if (links.length)
    return {
      kind: 'undated',
      text: 'Na Timeline Aprofundada, em A definir: as etapas vinculadas ainda não têm marco.',
    };
  if (state.boards.some((board) => board.id === state.featureRouting?.[id]?.boardId))
    return {
      kind: 'no-step',
      text: 'Fora dos marcos da timeline: vincule a uma etapa para herdar o marco dela.',
    };
  return {
    kind: 'no-context',
    text: 'Fora dos marcos da timeline: escolha um contexto/produto e vincule a uma etapa.',
  };
}

const hasOwn = (record: RecordData | undefined, key: string) =>
  !!record && Object.hasOwn(record, key);
// Legal Day One is grouped with Day-1 but is a different classification.
const releaseKey = (value = '') =>
  isLegalDayOne(value)
    ? 'legal'
    : RELEASES.includes(canonicalPhase(value))
      ? canonicalPhase(value)
      : value;
const undefinedSource = (value?: string) => !value || value === 'Sem fase definida';

/**
 * Moves releases that were defined on features to their steps. Idempotent: it only acts while
 * featureRouting still has a release. A step receives a release only when it has none and every
 * linked feature points to the same value; anything else stays in featureReleaseArchive as pending.
 */
export function migrateFeatureReleases(state: WorkspaceData, matrix: RecordData): WorkspaceData {
  const routing: Record<string, RecordData> = state.featureRouting || {};
  const moved = Object.keys(routing).filter((id) => hasOwn(routing[id], 'release'));
  if (!moved.length) return state;
  const items: RecordData[] = state.featureCatalog ?? matrix.items;
  const source = new Map(items.map((item) => [item.id, item.marco_produto]));
  const links = featureLinks(state);
  const explicit = (id: string) => hasOwn(routing[id], 'release');
  const applied = new Map<RecordData, string>();
  const steps = new Set(moved.flatMap((id) => (links.get(id) || []).map((link) => link.step)));
  for (const step of steps) {
    if (step.release) continue;
    const values = new Set<string>();
    let raw = '';
    for (const id of new Set<string>(step.featureIds)) {
      if (explicit(id)) {
        values.add(releaseKey(routing[id].release));
        raw ||= routing[id].release;
      } else if (!undefinedSource(source.get(id))) values.add(releaseKey(source.get(id)));
    }
    const [value] = values;
    if (values.size === 1 && (value === 'legal' || RELEASES.includes(value)))
      applied.set(step, value === 'legal' ? raw : value);
  }
  for (const [step, release] of applied) step.release = release;
  state.featureReleaseArchive = [
    ...(state.featureReleaseArchive || []),
    ...moved.map((id) => ({
      featureId: id,
      release: routing[id].release,
      releaseReason: routing[id].releaseReason || '',
      migratedSteps: (links.get(id) || [])
        .filter((link) => applied.has(link.step))
        .map((link) => link.step.uid),
      resolved: false,
    })),
  ];
  state.featureRouting = Object.fromEntries(
    Object.entries(routing).map(([id, { release, releaseReason, ...rest }]) => [
      id,
      moved.includes(id) ? rest : routing[id],
    ]),
  );
  return state;
}

export type PendingRelease = {
  index: number;
  featureId: string;
  release: string;
  releaseReason: string;
  reason: string;
  links: StepLink[];
};
/** Former feature releases that the steps do not reproduce and nobody has reviewed yet. */
export function pendingReleases(state: WorkspaceData, matrix: RecordData): PendingRelease[] {
  const items: RecordData[] = state.featureCatalog ?? matrix.items;
  const all = featureLinks(state);
  return (state.featureReleaseArchive || []).flatMap((entry: RecordData, index: number) => {
    if (entry.resolved || !entry.release || !items.some((item) => item.id === entry.featureId))
      return [];
    const links = all.get(entry.featureId) || [];
    const differs = links.filter(
      (link) => releaseKey(link.step.release) !== releaseKey(entry.release),
    );
    if (links.length && !differs.length) return [];
    const reason = !links.length
      ? 'Não há etapa vinculada para receber este marco.'
      : differs.some((link) => link.step.release)
        ? 'Há etapa vinculada com outro marco definido.'
        : 'A etapa vinculada reúne funcionalidades com marcos diferentes.';
    return [
      {
        index,
        featureId: entry.featureId,
        release: entry.release,
        releaseReason: entry.releaseReason || '',
        reason,
        links,
      },
    ];
  });
}
