import { describe, expect, it } from 'vitest';
import { copyCase, defaultCase, normalizeImported, newStep, type WorkspaceData } from './domain';
import { applyChanges, diffState } from './changes';
import { htmlExport } from './exports';
import { offerBands, offerSteps, offerTitle, removeOffer, setStepOffer } from './offers';
import seed from '../data/seed.json';
import matrix from '../data/matrix.json';

const initial = () => normalizeImported(seed, seed as unknown as WorkspaceData);
const steps = (...offers: string[]) =>
  offers.map((offerId, index) => ({
    ...newStep('Etapa ' + index),
    uid: String(index),
    ...(offerId && { offerId }),
  }));
const read = (bands: ReturnType<typeof offerBands>) =>
  bands.map((band) => [band.offerId, band.steps.map((step) => step.uid).join('')]);

describe('Produto / serviço nas etapas', () => {
  it('não preenche etapas existentes', () => {
    for (const board of initial().boards)
      for (const item of board.cases)
        for (const step of item.steps) expect(step.offerId).toBeUndefined();
  });

  it('une etapas vizinhas do mesmo produto e mantém as indefinidas separadas', () => {
    const list = steps('wire', 'wire', 'wire', 'zelle', 'zelle', '', '');
    expect(read(offerBands(list, list))).toEqual([
      ['wire', '012'],
      ['zelle', '34'],
      ['', '5'],
      ['', '6'],
    ]);
  });

  it('divide a faixa quando outra etapa entra no meio e a refaz quando ela sai', () => {
    const list = steps('wire', 'zelle', 'wire');
    expect(read(offerBands(list, list))).toHaveLength(3);
    const moved = [list[0], list[2], list[1]];
    expect(read(offerBands(moved, moved))).toEqual([
      ['wire', '02'],
      ['zelle', '1'],
    ]);
  });

  it('com filtro, une as visíveis e inclui as ocultas do mesmo produto na edição', () => {
    const list = steps('wire', 'wire', 'zelle', 'wire', 'wire');
    const [band, ...rest] = offerBands(list, [list[0], list[3]]);
    expect(rest).toEqual([]);
    expect(band.steps.map((step) => step.uid)).toEqual(['0', '3']);
    expect(band.stepIds).toEqual(['0', '1', '3', '4']);
  });

  it('grava, copia com o caso, exporta e desvincula ao excluir o produto', () => {
    const before = initial(),
      after = structuredClone(before);
    const board = after.boards.find((row) => row.id === 'banking')!;
    const item = defaultCase(board),
      offer = board.offers.find((row: any) => row.title === 'Wire Transfer');
    setStepOffer(
      item,
      item.steps.slice(0, 2).map((step: any) => step.uid),
      offer.uid,
    );
    const saved = applyChanges(before, diffState(before, after));
    const front = saved.boards.find((row) => row.id === 'banking')!;
    expect(offerSteps(front, offer.uid)).toHaveLength(2);
    expect(copyCase(defaultCase(front), front).steps[0].offerId).toBe(offer.uid);
    expect(htmlExport(saved, matrix)).toContain('<tr><td>Wire Transfer</td>');
    const count = defaultCase(front).steps.length;
    removeOffer(front, offer.uid);
    expect(offerSteps(front, offer.uid)).toEqual([]);
    expect(defaultCase(front).steps).toHaveLength(count);
    expect(offerTitle(front, offer.uid)).toBe('Vínculo a revisar');
    expect(offerTitle(front)).toBe('');
  });
});
