import { describe, expect, it } from 'vitest';
import {
  clone,
  coverage,
  defaultCase,
  newStep,
  normalizeImported,
  validateWorkspace,
  type RecordData,
  type WorkspaceData,
} from './domain';
import { applyChanges, diffState } from './changes';
import { deepTimeline, unclassifiedFeatures } from './deepTimeline';
import { csvExport, htmlExport } from './exports';
import { createFeature, workspaceMatrix } from './features';
import {
  actorsFor,
  channelsFor,
  setActorChannels,
  setActors,
  setChannels,
  unassignedChannels,
} from './actorChannels';
import { caseAppliesTo, ensureProfiles, selectableProfiles, uniqueProfileName } from './profiles';
import {
  featureLinks,
  featureVisibility,
  linkPhases,
  migrateFeatureReleases,
  pendingReleases,
} from './releases';
import seed from '../data/seed.json';
import matrix from '../data/matrix.json';

const initial = () => normalizeImported(seed, seed as unknown as WorkspaceData);
const save = (before: WorkspaceData, next: WorkspaceData) =>
  validateWorkspace(applyChanges(before, diffState(before, next)));
const banking = (state: WorkspaceData) => state.boards.find((board) => board.id === 'banking')!;
const context = (state: WorkspaceData, id = 'banking') =>
  deepTimeline(state, workspaceMatrix(state, matrix))
    .flatMap((group) => group.contexts)
    .find((item) => item.board.id === id)!;

describe('Ator e canal', () => {
  const step = (): RecordData => ({
    ...newStep('Etapa'),
    actorIds: ['a', 'b'],
    channelIds: ['x', 'y'],
  });
  it('não preenche por suposição associações antigas ambíguas', () => {
    const old = step();
    delete old.actorChannels;
    expect(channelsFor(old, 'a')).toBeNull();
    expect(unassignedChannels(old)).toEqual(['x', 'y']);
  });
  it('reconhece o único ator e mantém a relação quando entra um segundo', () => {
    const single = { ...step(), actorIds: ['a'] };
    expect(channelsFor(single, 'a')).toEqual(['x', 'y']);
    setActors(single, ['a', 'b']);
    expect(channelsFor(single, 'a')).toEqual(['x', 'y']);
    expect(channelsFor(single, 'b')).toBeNull();
  });
  it('não herda os canais do ator removido', () => {
    const item = step();
    setActorChannels(item, 'a', ['x']);
    setActorChannels(item, 'b', ['y']);
    setActors(item, ['b']);
    expect(channelsFor(item, 'b')).toEqual(['y']);
    expect(unassignedChannels(item)).toEqual(['x']);
  });
  it('mantém canais da etapa e associações coerentes', () => {
    const item = step();
    setActorChannels(item, 'a', ['x', 'z']);
    expect(item.channelIds).toEqual(['x', 'y', 'z']);
    expect(actorsFor(item, 'x')).toEqual(['a']);
    setChannels(item, ['y']);
    expect(channelsFor(item, 'a')).toEqual([]);
    expect(actorsFor(item, 'y')).toEqual([]);
  });
  it('persiste e aparece no HTML exportado', () => {
    const before = initial(),
      next = clone(before);
    next.actors.push({ id: 'a', name: 'Cliente' }, { id: 'b', name: 'Banker' });
    next.channels.push({ id: 'x', name: 'Aplicativo' });
    const target = defaultCase(banking(next)).steps[0];
    setActors(target, ['a', 'b']);
    setActorChannels(target, 'a', ['x']);
    const html = htmlExport(save(before, next), matrix);
    expect(html).toContain('Cliente (canal: Aplicativo)');
    expect(html).toContain('Banker (canal a definir)');
  });
});

describe('Perfis cadastrados', () => {
  it('cria o cadastro sem alterar as seleções gravadas', () => {
    const { profiles, ...old } = initial();
    const before = clone(old);
    const state = ensureProfiles(old) as WorkspaceData;
    expect(state.profiles.map((item: RecordData) => item.name)).toEqual([
      'Private Offshore',
      'Private Onshore',
      'Special e Person',
      'US Person',
    ]);
    expect(state.boards).toEqual(before.boards);
    expect(ensureProfiles(clone(state))).toEqual(state);
  });
  it('preserva perfis desconhecidos já vinculados, mesmo com nome equivalente', () => {
    const { profiles, ...old } = initial();
    old.boards[1].cases[0].profiles.push('us person', 'Family Office');
    const state = validateWorkspace(ensureProfiles(old));
    expect(state.profiles.map((item: RecordData) => item.id)).toEqual(
      expect.arrayContaining(['us person', 'Family Office']),
    );
  });
  it('recusa nome vazio e duplicado e mantém vínculos ao renomear ou desativar', () => {
    const before = initial(),
      next = clone(before);
    const name = uniqueProfileName(next);
    next.profiles.push({ id: 'p', name, status: 'Ativo' });
    const item = {
      ...clone(defaultCase(banking(next))),
      uid: 'c',
      isDefault: false,
      profiles: ['p'],
    };
    banking(next).cases.push(item);
    next.profiles.at(-1).name = 'Corporate';
    next.profiles.at(-1).status = 'Inativo';
    const saved = save(before, next);
    expect(csvExport(saved, 'cases', matrix)).toContain('Corporate');
    expect(selectableProfiles(saved).some((row) => row.id === 'p')).toBe(false);
    expect(selectableProfiles(saved, ['p']).some((row) => row.id === 'p')).toBe(true);
    expect(caseAppliesTo(item, 'p')).toBe(true);
    expect(caseAppliesTo(item, 'US Person')).toBe(false);
    expect(caseAppliesTo(defaultCase(banking(saved)), 'p')).toBe(true);
    saved.profiles.at(-1).name = ' us PERSON ';
    expect(() => validateWorkspace(saved)).toThrow('mesmo nome');
    saved.profiles.at(-1).name = '  ';
    expect(() => validateWorkspace(saved)).toThrow('Informe o nome');
  });
});

describe('Suporte transversal', () => {
  it('pertence ao contexto e não altera atendimento, atores nem cobertura das etapas', () => {
    const before = initial(),
      next = clone(before);
    defaultCase(banking(next)).steps[0].support = 'Registro anterior';
    const done = coverage(banking(next), next).done;
    next.channels.push({ id: 'phone', name: 'Central telefônica' });
    banking(next).contextSupport = { channelIds: ['phone'], note: 'Segunda a sexta' };
    const saved = save(before, next);
    expect(defaultCase(banking(saved)).steps[0].support).toBe('Registro anterior');
    expect(defaultCase(banking(saved)).steps[0].actorIds).toEqual([]);
    expect(coverage(banking(saved), saved).done).toBe(done);
    expect(htmlExport(saved, matrix)).toContain('Central telefônica · Segunda a sexta');
  });
});

describe('Funcionalidade ausente na listagem e na timeline', () => {
  it('mostra o motivo enquanto não há etapa e posiciona no marco da etapa vinculada', () => {
    const state = initial();
    const { id } = createFeature(state, matrix, 'TESTE 123');
    const ids = (items: RecordData[]) => items.map((item) => item.id);
    expect(ids(unclassifiedFeatures(state, workspaceMatrix(state, matrix)))).toContain(id);
    expect(featureVisibility(state, id).kind).toBe('no-context');
    state.featureRouting[id] = { boardId: 'banking', macroId: 'usage' };
    expect(ids(context(state).unlinked)).toContain(id);
    expect(ids(unclassifiedFeatures(state, workspaceMatrix(state, matrix)))).not.toContain(id);
    expect(featureVisibility(state, id).kind).toBe('no-step');
    const step = defaultCase(banking(state)).steps[0];
    step.featureIds.push(id);
    expect(featureVisibility(state, id).kind).toBe('undated');
    step.release = 'Release A';
    expect(featureVisibility(state, id).kind).toBe('scheduled');
    const phase = context(state).rows[0].phases.find((item) => item.phase === 'Release A')!;
    expect(ids(phase.steps[0].features)).toContain(id);
    expect(ids(context(state).unlinked)).not.toContain(id);
  });
  it('não perde nenhuma funcionalidade do catálogo', () => {
    const state = initial();
    createFeature(state, matrix, 'Sem vínculo');
    const items = workspaceMatrix(state, matrix);
    const shown = new Set([
      ...unclassifiedFeatures(state, items).map((item) => item.id),
      ...deepTimeline(state, items).flatMap((group) =>
        group.contexts.flatMap((item) => [
          ...item.unlinked.map((feature) => feature.id),
          ...item.rows.flatMap((row) =>
            row.phases.flatMap((phase) =>
              phase.steps.flatMap((step) => step.features.map((f: RecordData) => f.id)),
            ),
          ),
        ]),
      ),
    ]);
    expect(shown.size).toBe(items.items.length);
  });
});

describe('Itens com e sem Legal D-1 no mesmo contexto', () => {
  it('mantém todas as etapas e a classificação de cada uma', () => {
    const state = initial(),
      item = defaultCase(banking(state));
    const releases = ['Legal Day One', 'Day-1', 'Legal D-1', 'Release A', 'Launch & Scale'];
    item.steps = releases.map((release) => ({ ...newStep(release), release }));
    const { phases } = context(state).rows.find((row) => row.item.uid === item.uid)!;
    expect(phases.map((phase) => [phase.phase, phase.steps.length])).toEqual([
      ['', 1],
      ['Day-1', 3],
      ['Release A', 1],
    ]);
    expect(phases[1].steps.map((step) => step.legal)).toEqual([true, false, true]);
    expect(phases[0].steps[0].sourceRelease).toBe('Launch & Scale');
    expect(item.steps.map((step: RecordData) => step.release)).toEqual(releases);
  });
});

describe('Marco definido na etapa', () => {
  const prepared = (routing: Record<string, RecordData>, steps: RecordData[]) => {
    const state = initial();
    for (const board of state.boards) for (const item of board.cases) item.steps = [];
    defaultCase(banking(state)).steps = steps.map((step) => ({ ...newStep(step.uid), ...step }));
    state.featureRouting = routing;
    state.featureCatalog = clone(matrix.items).map((item: RecordData) => ({
      ...item,
      marco_produto: item.id === 'F003' ? 'Release B' : '',
    }));
    return state;
  };
  const steps = (state: WorkspaceData) => defaultCase(banking(state)).steps;

  it('leva à etapa somente valores inequívocos e é idempotente', () => {
    const state = prepared(
      { F001: { boardId: 'banking', release: 'Release A', releaseReason: 'Comitê' } },
      [{ uid: 's1', featureIds: ['F001', 'F002'] }],
    );
    migrateFeatureReleases(state, matrix);
    expect(steps(state)[0].release).toBe('Release A');
    expect(state.featureRouting.F001).toEqual({ boardId: 'banking' });
    expect(state.featureReleaseArchive).toMatchObject([
      { featureId: 'F001', release: 'Release A', releaseReason: 'Comitê', migratedSteps: ['s1'] },
    ]);
    expect(pendingReleases(state, matrix)).toEqual([]);
    const again = clone(state);
    expect(migrateFeatureReleases(again, matrix)).toEqual(state);
  });
  it('não escolhe entre valores em conflito e preserva cada um para decisão', () => {
    const state = prepared(
      {
        F001: { release: 'Release A' },
        F002: { release: 'Release C' },
        F004: { release: 'Release A' },
        F005: { release: 'Release D' },
        F006: { release: 'Release A' },
        F007: { release: '' },
        F008: { release: 'Release A' },
      },
      [
        { uid: 'disagree', featureIds: ['F001', 'F002'] },
        { uid: 'source', featureIds: ['F003', 'F004'] },
        { uid: 'defined', featureIds: ['F005'], release: 'Day-1' },
        { uid: 'cleared', featureIds: ['F007', 'F008'] },
      ],
    );
    migrateFeatureReleases(state, matrix);
    expect(steps(state).map((step: RecordData) => step.release)).toEqual(['', '', 'Day-1', '']);
    const pending = pendingReleases(state, matrix);
    expect(pending.map((row) => row.featureId)).toEqual([
      'F001',
      'F002',
      'F004',
      'F005',
      'F006',
      'F008',
    ]);
    expect(pending.find((row) => row.featureId === 'F006')!.reason).toContain('Não há etapa');
    expect(csvExport(state, 'features', matrix)).toContain('Release C');
    steps(state)[2].release = 'Release D';
    state.featureReleaseArchive[0].resolved = true;
    expect(pendingReleases(state, matrix).map((row) => row.featureId)).toEqual([
      'F002',
      'F004',
      'F006',
      'F008',
    ]);
  });
  it('não mistura Legal D-1 com Day-1 na migração', () => {
    const state = prepared(
      {
        F001: { release: 'Legal Day One' },
        F002: { release: 'Day-1' },
        F004: { release: 'Legal D-1' },
      },
      [
        { uid: 'mixed', featureIds: ['F001', 'F002'] },
        { uid: 'legal', featureIds: ['F004'] },
      ],
    );
    migrateFeatureReleases(state, matrix);
    expect(steps(state).map((step: RecordData) => step.release)).toEqual(['', 'Legal D-1']);
  });
  it('propaga a mudança e mostra os marcos de cada etapa vinculada', () => {
    const before = prepared({}, [
      { uid: 's1', featureIds: ['F001'], release: 'Release A' },
      { uid: 's2', featureIds: ['F001'], release: 'Release C' },
    ]);
    const phases = (state: WorkspaceData) => linkPhases(featureLinks(state).get('F001'));
    expect(phases(before)).toEqual(['Release A', 'Release C']);
    const next = clone(before);
    steps(next)[0].release = 'Release D';
    const saved = save(before, next);
    expect(phases(saved)).toEqual(['Release C', 'Release D']);
    expect(csvExport(saved, 'features', matrix)).toContain('"Release C / Release D"');
  });
  it('não altera etapas a partir do marco original de referência', () => {
    const state = initial();
    expect(migrateFeatureReleases(clone(state), matrix)).toEqual(state);
  });
});
