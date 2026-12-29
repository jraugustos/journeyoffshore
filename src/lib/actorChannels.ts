import type { RecordData } from './domain';

// step.channelIds remains the list of channels of the step. step.actorChannels says which
// actor uses which of them: [{ actorId, channelIds }]. Nothing is inferred when there is more
// than one actor and no explicit association.
const entry = (step: RecordData, actorId: string): RecordData | undefined =>
  step.actorChannels?.find((item: RecordData) => item.actorId === actorId);

/** Channels of an actor, or null while the association has not been defined. */
export function channelsFor(step: RecordData, actorId: string): string[] | null {
  const channels: string[] = step.channelIds || [];
  const explicit = entry(step, actorId);
  if (explicit) return explicit.channelIds.filter((id: string) => channels.includes(id));
  // A single actor is the only one who can use the channels of the step.
  if (step.actorIds?.length === 1 && step.actorIds[0] === actorId && channels.length)
    return channels;
  return null;
}

export const actorsFor = (step: RecordData, channelId: string): string[] =>
  (step.actorIds || []).filter((id: string) => channelsFor(step, id)?.includes(channelId));

export const unassignedChannels = (step: RecordData): string[] =>
  (step.channelIds || []).filter((id: string) => !actorsFor(step, id).length);

function store(step: RecordData, actorId: string, channelIds: string[]) {
  step.actorChannels = [
    ...(step.actorChannels || []).filter((item: RecordData) => item.actorId !== actorId),
    { actorId, channelIds },
  ];
}

export function setActors(step: RecordData, actorIds: string[]) {
  // Keep what was already true for a single actor before a second one makes it ambiguous.
  for (const id of step.actorIds || []) {
    const channels = channelsFor(step, id);
    if (channels && !entry(step, id)) store(step, id, [...channels]);
  }
  step.actorIds = actorIds;
  step.actorChannels = (step.actorChannels || []).filter((item: RecordData) =>
    actorIds.includes(item.actorId),
  );
}

export function setChannels(step: RecordData, channelIds: string[]) {
  const added = channelIds.filter((id) => !step.channelIds?.includes(id));
  step.channelIds = channelIds;
  const only = step.actorIds?.length === 1 ? step.actorIds[0] : null;
  step.actorChannels = (step.actorChannels || []).map((item: RecordData) => ({
    ...item,
    channelIds: [
      ...item.channelIds.filter((id: string) => channelIds.includes(id)),
      ...(item.actorId === only ? added.filter((id) => !item.channelIds.includes(id)) : []),
    ],
  }));
}

export function setActorChannels(step: RecordData, actorId: string, channelIds: string[]) {
  store(step, actorId, channelIds);
  step.channelIds = [...new Set([...(step.channelIds || []), ...channelIds])];
}
