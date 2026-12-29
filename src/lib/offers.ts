import { uid, type RecordData } from './domain';

// A step points to one product or service of its front (`step.offerId` → `board.offers[].uid`).
// The link lives in the step, so it survives reordering and filters; the bands are only a reading.
export const newOffer = (title: string): RecordData => ({
  uid: uid(),
  title,
  status: 'Em discussão',
  horizon: 'A definir',
  priority: 'Média',
});

export const offerTitle = (board: RecordData, offerId?: string): string =>
  offerId
    ? (board.offers || []).find((item: RecordData) => item.uid === offerId)?.title ||
      'Vínculo a revisar'
    : '';

export type OfferBand = { offerId: string; steps: RecordData[]; stepIds: string[] };

/**
 * Neighbouring visible steps of the same product share a band. `stepIds` also holds the steps of
 * that product hidden by a filter inside or beside the band, so editing it never leaves them out.
 * Steps without a product stay apart, one cell each.
 */
export function offerBands(steps: RecordData[], visible: RecordData[]): OfferBand[] {
  const shown = new Set(visible.map((step) => step.uid));
  const bands: OfferBand[] = [];
  for (const step of visible) {
    const offerId = step.offerId || '',
      last = bands[bands.length - 1];
    if (offerId && last?.offerId === offerId) last.steps.push(step);
    else bands.push({ offerId, steps: [step], stepIds: [step.uid] });
  }
  for (const band of bands) {
    if (!band.offerId) continue;
    const row = steps.filter((step) => shown.has(step.uid) || step.offerId === band.offerId);
    let start = row.findIndex((step) => step.uid === band.steps[0].uid),
      end = start;
    while (row[start - 1]?.offerId === band.offerId) start--;
    while (row[end + 1]?.offerId === band.offerId) end++;
    band.stepIds = row.slice(start, end + 1).map((step) => step.uid);
  }
  return bands;
}

/** Links the steps to a product, or unlinks them when `offerId` is empty. */
export function setStepOffer(item: RecordData, stepIds: string[], offerId: string) {
  for (const step of item.steps) {
    if (!stepIds.includes(step.uid)) continue;
    if (offerId) step.offerId = offerId;
    else delete step.offerId;
  }
}

export const offerSteps = (board: RecordData, offerId: string): RecordData[] =>
  board.cases.flatMap((item: RecordData) =>
    item.steps.filter((step: RecordData) => step.offerId === offerId),
  );

/** Removes the product from the front and from the steps it covered, keeping the steps. */
export function removeOffer(board: RecordData, offerId: string) {
  for (const step of offerSteps(board, offerId)) delete step.offerId;
  board.offers = board.offers.filter((item: RecordData) => item.uid !== offerId);
}
