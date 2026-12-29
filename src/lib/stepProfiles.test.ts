import { describe, expect, it } from 'vitest';
import {
  clone,
  copyCase,
  defaultCase,
  normalizeImported,
  validateWorkspace,
  type RecordData,
  type WorkspaceData,
} from './domain';
import { applyChanges, diffState } from './changes';
import { htmlExport } from './exports';
import {
  casesFor,
  ensureProfiles,
  profileUseSummary,
  stepProfiles,
  stepServes,
  visibleCase,
  withProfileUse,
} from './profiles';
import seed from '../data/seed.json';
import matrix from '../data/matrix.json';

const initial = () => normalizeImported(seed, seed as unknown as WorkspaceData);
const front = (state: WorkspaceData): RecordData =>
  state.boards.find((board) => board.id === 'banking')!;
const specific = (board: RecordData, uid: string, profiles: string[]) => {
  const item: RecordData = { ...copyCase(defaultCase(board), board), uid, profiles };
  board.cases.push(item);
  return item;
};

describe('Perfis por etapa', () => {
  it('etapas sem marcação atendem a todos os perfis, sem alterar os dados', () => {
    const state = initial(),
      before = clone(state);
    for (const board of state.boards)
      for (const item of board.cases)
        for (const step of item.steps)
          for (const profile of state.profiles) expect(stepServes(step, profile.id)).toBe(true);
    expect(ensureProfiles(state)).toEqual(before);
    const item = defaultCase(front(state));
    expect(profileUseSummary(state, item, item.steps[0]).label).toBe('');
  });
  it('grava, resume, exporta e desfaz a marcação', () => {
    const before = initial(),
      next = clone(before),
      step = defaultCase(front(next)).steps[0];
    step.profileUse = withProfileUse(step, 'US Person', 'Não usa');
    step.profileUse = withProfileUse(step, 'Private Onshore', 'Atende');
    const saved = validateWorkspace(applyChanges(before, diffState(before, next)));
    const item = defaultCase(front(saved)),
      row = item.steps[0];
    expect(stepServes(row, 'US Person')).toBe(false);
    expect(stepServes(row, 'Private Onshore')).toBe(true);
    expect(stepServes(row, 'all')).toBe(true);
    const detail =
      'Atende: Private Onshore; Não usa: US Person; Sem marcação: Private Offshore, Special e Person';
    expect(profileUseSummary(saved, item, row)).toEqual({ label: 'Não usa: US Person', detail });
    expect(htmlExport(saved, matrix)).toContain('<td>' + detail + '</td>');
    expect(withProfileUse(row, 'US Person', '')).toEqual({ 'Private Onshore': 'Atende' });
    row.profileUse['US Person'] = 'Talvez';
    expect(() => validateWorkspace(saved)).toThrow();
  });
  it('oferece os perfis do caso de uso e preserva perfis já marcados', () => {
    const state = initial(),
      board = front(state),
      item = specific(board, 'c', ['US Person']);
    expect(stepProfiles(state, item, item.steps[0]).map((row) => row.id)).toEqual(['US Person']);
    const standard = defaultCase(board);
    standard.steps[0].profileUse = { Antigo: 'Não usa' };
    ensureProfiles(state);
    state.profiles.find((row: RecordData) => row.id === 'Antigo').status = 'Inativo';
    const ids = (step: RecordData) => stepProfiles(state, standard, step).map((row) => row.id);
    expect(ids(standard.steps[0])).toContain('Antigo');
    expect(ids(standard.steps[1])).not.toContain('Antigo');
  });
  it('o caso escolhido vale para o perfil que atende; nos demais aparece o caso padrão', () => {
    const board = front(initial()),
      standard = defaultCase(board);
    specific(board, 'us', ['US Person']);
    expect(visibleCase(board).uid).toBe(standard.uid);
    expect(visibleCase(board, undefined, 'US Person').uid).toBe(standard.uid);
    expect(visibleCase(board, 'us', 'US Person').uid).toBe('us');
    expect(visibleCase(board, 'us', 'Private Onshore').uid).toBe(standard.uid);
    expect(casesFor(board, 'Private Onshore')).toEqual([standard]);
  });
});
