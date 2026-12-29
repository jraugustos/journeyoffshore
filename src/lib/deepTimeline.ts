import { RELEASES, type RecordData, type WorkspaceData } from './domain';
import { isLegalDayOne } from './presentation';
import { featureLinks, stepPhase } from './releases';

export const STUDY_PHASES = ['', ...RELEASES];

// Each use case is one row. Its markers come exclusively from its blueprint steps.
export type StudyPhase = { phase: string; steps: RecordData[] };
export type StudyRow = { item: RecordData; phases: StudyPhase[] };
export function deepTimeline(
  state: WorkspaceData,
  matrix: RecordData,
): {
  macro: RecordData;
  contexts: { board: RecordData; rows: StudyRow[]; unlinked: RecordData[] }[];
}[] {
  const features = new Map<string, RecordData>(
    matrix.items.map((item: RecordData) => [item.id, item]),
  );
  const linked = featureLinks(state);
  // Features classified in a context but not linked to any step have no release to follow.
  // They are listed apart instead of silently missing.
  const unlinked = (boardId: string) =>
    matrix.items.filter(
      (item: RecordData) =>
        !linked.has(item.id) && state.featureRouting?.[item.id]?.boardId === boardId,
    );
  return state.macros.map((macro) => ({
    macro,
    contexts: state.boards
      .filter((board) => board.macroId === macro.id)
      .map((board) => ({
        board,
        unlinked: unlinked(board.id),
        rows: board.cases.map((item: RecordData) => ({
          item,
          phases: STUDY_PHASES.map((phase) => ({
            phase,
            steps: item.steps
              .filter((step: RecordData) => stepPhase(step) === phase)
              .map((step: RecordData) => ({
                ...step,
                legal: isLegalDayOne(step.release),
                // An unknown source value falls in A definir; keep its text identifiable.
                sourceRelease: step.release && !phase ? step.release : '',
                features: [...new Set<string>(step.featureIds || [])].map(
                  (id) =>
                    features.get(id) || {
                      id,
                      funcionalidade: 'Vínculo a revisar',
                      missing: true,
                    },
                ),
              })),
          })).filter((phase) => phase.steps.length || (!item.steps.length && !phase.phase)),
        })),
      })),
  }));
}

/** Features that belong to no existing context and no step. */
export function unclassifiedFeatures(state: WorkspaceData, matrix: RecordData): RecordData[] {
  const linked = featureLinks(state);
  return matrix.items.filter(
    (item: RecordData) =>
      !linked.has(item.id) &&
      !state.boards.some((board) => board.id === state.featureRouting?.[item.id]?.boardId),
  );
}
