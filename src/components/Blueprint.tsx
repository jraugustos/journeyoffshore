'use client';
import { useEffect, useId, useState, type MouseEvent } from 'react';
import {
  Pencil,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Users,
} from 'lucide-react';
import { type RecordData, type WorkspaceData } from '@/lib/domain';
import type { EditorTarget } from './Editor';
import FieldPopover, { fieldAnchor, fieldPanelId, type FieldAnchor } from './FieldPopover';
import RecordPicker from './RecordPicker';
import { offerBands, offerTitle } from '@/lib/offers';
import { stepPhase } from '@/lib/releases';
import {
  casesFor,
  profileName,
  profileUseSummary,
  stepProfileUse,
  stepServes,
  visibleCase,
} from '@/lib/profiles';
import { supportOn } from '@/lib/domain';
import { useBlueprintScroll } from './useBlueprintScroll';

export { Phase } from './Visuals';
import { Avatar, Phase, People, RecordTag, OperationCard } from './Visuals';
export function Status({ value }: { value?: string }) {
  return (
    <span
      className={
        'oj-status ' +
        (value === 'Priorizado' || value === 'Validado' || value === 'Concluída'
          ? 'is-positive'
          : '')
      }
    >
      {value || 'Em definição'}
    </span>
  );
}
const statusTone = (value?: string) =>
  ['Priorizado', 'Validado', 'Concluída'].includes(value || '')
    ? 'is-positive'
    : value === 'Não priorizado' || value === 'Desativado'
      ? 'is-muted'
      : '';
export function RecordTags({
  state,
  kind,
  ids = [],
}: {
  state: WorkspaceData;
  kind: string;
  ids?: string[];
}) {
  return (
    <>
      {ids.map((id) => {
        const record = (state[kind] || []).find((item: RecordData) => item.id === id);
        return <RecordTag key={id} kind={kind} record={record || { name: 'Vínculo a revisar' }} />;
      })}
    </>
  );
}
export const LANES = [
  ['actor', 'Ator', 'Quem executa esta etapa?'],
  ['channel', 'Canal', 'Por onde o ator executa?'],
  ['operation', 'Operação', 'Qual operação responde e qual é seu papel?'],
  ['system', 'Sistema', 'Qual sistema executa o processo?'],
  ['capabilities', 'Capacidades', 'O que precisa existir ou ser ativado?'],
  [
    'data',
    'Dados',
    'Quais fontes ou conjuntos de dados são necessários? Nível macro, sem listar atributos.',
  ],
];

function Lane({ lane, step, state }: { lane: string; step: RecordData; state: WorkspaceData }) {
  const empty = <span className="oj-empty-cell">A preencher</span>;
  if (step.placeholder) return empty;
  if (lane === 'actor')
    return step.actorIds?.length ? (
      <RecordTags state={state} kind="actors" ids={step.actorIds} />
    ) : (
      empty
    );
  if (lane === 'channel')
    return step.channelIds?.length ? (
      <RecordTags state={state} kind="channels" ids={step.channelIds} />
    ) : (
      empty
    );
  if (lane === 'system')
    return step.systemIds?.length ? (
      <RecordTags state={state} kind="systems" ids={step.systemIds} />
    ) : (
      empty
    );
  if (lane === 'operation')
    return step.operationLinks?.length ? (
      <>
        {step.operationLinks.map((item: RecordData) => (
          <OperationCard
            key={item.areaId}
            record={
              state.operations.find((record: RecordData) => record.id === item.areaId) || {
                name: 'Vínculo a revisar',
              }
            }
            role={item.role}
          />
        ))}
      </>
    ) : (
      empty
    );
  if (lane === 'capabilities')
    return step.capabilityIds?.length || step.capabilityNotes ? (
      <>
        {(step.capabilityIds || []).map((id: string) => {
          const capability = state.capabilities.find((c: RecordData) => c.id === id);
          const front = state.boards.find((b) =>
            b.cases.some((c: RecordData) => c.steps.some((s: RecordData) => s.uid === step.uid)),
          );
          const assignment = state.responsibilities?.find(
            (r: RecordData) => r.capabilityId === id && r.context === 'board:' + front?.id,
          );
          return (
            <span className="oj-capability-responsibility" key={id}>
              <RecordTags state={state} kind="capabilities" ids={[id]} />
              <span className="oj-capability-owners">
                <small>Responsáveis</small>
                <People
                  people={state.people}
                  ids={assignment ? assignment.personIds : capability?.ownerIds}
                />
              </span>
            </span>
          );
        })}
        {step.capabilityNotes && <span>{step.capabilityNotes}</span>}
      </>
    ) : (
      empty
    );
  if (lane === 'data')
    return step.dataNotApplicable ? (
      <span>Sem dados adicionais</span>
    ) : step.dataRequirements?.length ? (
      <>
        {step.dataRequirements.map((item: RecordData) => (
          <span className="oj-operation-tag" key={item.uid}>
            <strong>{item.name || 'Dado a definir'}</strong>
            {item.providerId ? (
              <RecordTags state={state} kind={item.providerKind} ids={[item.providerId]} />
            ) : (
              <small>Fonte a definir</small>
            )}
            {item.note && <small>{item.note}</small>}
          </span>
        ))}
      </>
    ) : (
      empty
    );
  return empty;
}

function InsertControl({
  label,
  onClick,
  start = false,
  end = false,
  alternative,
}: {
  label: string;
  onClick: () => void;
  start?: boolean;
  /** Last column: the control stays inside the grid, so it does not add horizontal scroll. */
  end?: boolean;
  alternative?: { label: string; onClick: () => void };
}) {
  const [anchor, setAnchor] = useState<FieldAnchor | null>(null);
  const panelId = useId();
  return (
    <div className={'oj-bp-insert' + (start ? ' is-start' : '') + (end ? ' is-end' : '')}>
      <button
        type="button"
        aria-label={label}
        data-insert-alternative={alternative?.label}
        aria-haspopup={alternative ? 'dialog' : undefined}
        aria-expanded={alternative ? !!anchor : undefined}
        aria-controls={anchor ? panelId : undefined}
        onClick={(event) => (alternative ? setAnchor(fieldAnchor(event.currentTarget)) : onClick())}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
      <span className="oj-bp-insert-label" aria-hidden="true">
        {label}
      </span>
      {anchor && alternative && (
        <FieldPopover
          id={panelId}
          label="Posição do novo item"
          anchor={anchor}
          onClose={() => setAnchor(null)}
        >
          <div className="oj-insert-options">
            {[{ label, onClick }, alternative].map((action) => (
              <button
                type="button"
                key={action.label}
                onClick={() => {
                  setAnchor(null);
                  action.onClick();
                }}
              >
                <Plus size={14} aria-hidden="true" />
                {action.label}
              </button>
            ))}
          </div>
        </FieldPopover>
      )}
    </div>
  );
}

const unusedText = (count: number, profile: string) =>
  count === 1 ? `1 etapa não usada por ${profile}` : `${count} etapas não usadas por ${profile}`;

export default function Blueprint({
  state,
  matrix,
  boardId,
  macroFilter,
  profileFilter,
  releaseFilter,
  statusFilter,
  selectedCases,
  setCase,
  edit,
  openFront,
  addMacro,
  addFront,
  addStep,
  moveStep,
  setSupport,
  activeEditor,
}: {
  activeEditor?: EditorTarget | null;
  state: WorkspaceData;
  matrix: RecordData;
  boardId?: string;
  macroFilter: string;
  profileFilter: string;
  releaseFilter: string;
  statusFilter: string;
  selectedCases: Record<string, string>;
  setCase: (boardId: string, id: string) => void;
  edit: (target: EditorTarget) => void;
  openFront: (id: string) => void;
  addMacro: (beforeId?: string) => void;
  addFront: (macroId: string, beforeId?: string) => void;
  addStep: (boardId: string, caseId: string, beforeId?: string) => void;
  moveStep: (boardId: string, caseId: string, id: string, direction: number) => void;
  setSupport: (boardId: string, on: boolean) => void;
}) {
  const { root, head, body, bar, track, overflows, sync, page } = useBlueprintScroll();
  useEffect(() => {
    if (!activeEditor || activeEditor.section) return;
    const id = activeEditor.type === 'front' ? activeEditor.boardId : activeEditor.id;
    if (!id || !['macro', 'front', 'step'].includes(activeEditor.type)) return;
    root.current
      ?.querySelector(`[data-structure-id="${CSS.escape(id)}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeEditor?.type, activeEditor?.id, activeEditor?.boardId, activeEditor?.section]);
  let unusedSteps = 0;
  const groups = state.macros
    .filter(
      (macro) =>
        (!boardId || state.boards.find((board) => board.id === boardId)?.macroId === macro.id) &&
        (macroFilter === 'all' || macro.id === macroFilter),
    )
    .map((macro) => {
      const fronts = state.boards
        .filter(
          (board) =>
            board.macroId === macro.id &&
            (!boardId || board.id === boardId) &&
            (statusFilter === 'all' || board.status === statusFilter),
        )
        .map((board) => {
          const item = visibleCase(board, selectedCases[board.id], profileFilter);
          const inRelease = item.steps.filter(
            (step: RecordData) =>
              releaseFilter === 'all' ||
              (releaseFilter === 'none' ? !stepPhase(step) : stepPhase(step) === releaseFilter),
          );
          const filtered = inRelease.filter((step: RecordData) => stepServes(step, profileFilter));
          unusedSteps += inRelease.length - filtered.length;
          if ((releaseFilter !== 'all' || inRelease.length) && !filtered.length) return null;
          return {
            board,
            item,
            steps: filtered.length
              ? filtered
              : [{ uid: 'empty-' + board.id, name: 'Etapas a definir', placeholder: true }],
          };
        })
        .filter(Boolean) as { board: RecordData; item: RecordData; steps: RecordData[] }[];
      return {
        macro,
        fronts,
        count: Math.max(
          1,
          fronts.reduce((n, front) => n + front.steps.length, 0),
        ),
      };
    })
    .filter(
      (group) =>
        group.fronts.length ||
        (!boardId &&
          !state.boards.some((board) => board.macroId === group.macro.id) &&
          statusFilter === 'all' &&
          releaseFilter === 'all' &&
          profileFilter === 'all'),
    );
  if (!groups.length)
    return (
      <div className="oj-empty-panel">
        <h3>{state.macros.length ? 'Nenhuma etapa neste recorte' : 'Comece sua blueprint'}</h3>
        <p>
          {state.macros.length
            ? 'Altere os filtros para consultar outras partes do blueprint.'
            : 'Adicione um macroprocesso e organize suas tarefas/objetivos e etapas.'}
        </p>
        {unusedSteps > 0 && <p>{unusedText(unusedSteps, profileName(state, profileFilter))}</p>}
        {!state.macros.length && (
          <button className="btn dark" onClick={() => addMacro()}>
            <Plus size={16} /> Adicionar macroprocesso
          </button>
        )}
      </div>
    );
  const flat = groups.flatMap((group) =>
    group.fronts.flatMap((front) => front.steps.map((step) => ({ ...front, step }))),
  );
  const shown = flat.filter((item) => !item.step.placeholder);
  const unmarkedSteps =
    profileFilter === 'all'
      ? 0
      : shown.filter((item) => !stepProfileUse(item.step, profileFilter)).length;
  const columns = groups.reduce((count, group) => count + group.count, 0);
  const visibleFronts = groups.flatMap((group) => group.fronts);
  let macroColumn = 2;
  let frontColumn = 2;
  // Macroprocessos and contexts stay fixed on top, in a grid of their own with the same columns.
  const headCells: React.ReactNode[] = [];
  const cells: React.ReactNode[] = [];
  const bodyRows = 2 + LANES.length + (boardId ? 1 : 0);
  for (const [groupIndex, group] of groups.entries()) {
    const lastGroup = groupIndex === groups.length - 1;
    const macroIndex = state.macros.findIndex((macro) => macro.id === group.macro.id);
    const siblings = state.boards.filter((front) => front.macroId === group.macro.id);
    headCells.push(
      <div
        className={
          'bp-cell bp-macro oj-macro oj-structure-cell ' +
          (['Não priorizado', 'Desativado'].includes(group.macro.status) ? 'is-muted' : '')
        }
        key={'macro-' + group.macro.id}
        style={{ gridColumn: `${macroColumn} / span ${group.count}`, gridRow: 1 }}
        data-testid={'macro-' + group.macro.id}
        data-structure-id={group.macro.id}
      >
        <div className="oj-bp-pin">
          <button
            type="button"
            className="oj-macro-name"
            aria-label={'Editar macroprocesso ' + group.macro.name}
            onClick={() => edit({ type: 'macro', id: group.macro.id })}
          >
            <span>{group.macro.name}</span>
            <Pencil size={14} />
          </button>
          <Status value={group.macro.status} />
        </div>
        {groupIndex === 0 && (
          <InsertControl
            start
            label={'Adicionar macroprocesso antes de ' + group.macro.name}
            onClick={() => addMacro(group.macro.id)}
          />
        )}
        <InsertControl
          end={lastGroup}
          label={'Adicionar macroprocesso depois de ' + group.macro.name}
          onClick={() => addMacro(state.macros[macroIndex + 1]?.id)}
        />
      </div>,
    );
    macroColumn += group.count;
    if (!group.fronts.length) {
      headCells.push(
        <div
          className="bp-cell bp-product oj-product"
          key={'empty-' + group.macro.id}
          style={{ gridColumn: frontColumn, gridRow: 2 }}
        >
          <button className="btn" onClick={() => addFront(group.macro.id)}>
            <Plus size={15} />
            Adicionar tarefa / objetivo
          </button>
        </div>,
      );
      cells.push(
        <div
          className="bp-cell oj-empty-macro"
          key={'empty-' + group.macro.id}
          style={{ gridColumn: frontColumn++, gridRow: '1 / span ' + bodyRows }}
        >
          <p>Crie uma tarefa/objetivo para começar a desenhar este macroprocesso.</p>
        </div>,
      );
      continue;
    }
    for (const [frontIndex, front] of group.fronts.entries()) {
      const lastFront = lastGroup && frontIndex === group.fronts.length - 1;
      const siblingIndex = siblings.findIndex((board) => board.id === front.board.id);
      const nextGroup = groups[groupIndex + 1];
      const nextFront =
        visibleFronts[visibleFronts.findIndex((row) => row.board.id === front.board.id) + 1];
      const startsSection =
        frontIndex === 0 && (groupIndex === 0 || !groups[groupIndex - 1].fronts.length);
      const owners = (front.board.ownerIds || [])
        .map((id: string) => state.people.find((person: RecordData) => person.id === id))
        .filter(Boolean) as RecordData[];
      const support = supportOn(front.board);
      const editing = (type: string, section: string) =>
        activeEditor?.type === type &&
        activeEditor.boardId === front.board.id &&
        activeEditor.section === section;
      const openSupport = (element: HTMLElement) => {
        if (!support) setSupport(front.board.id, true);
        edit({
          type: 'support',
          boardId: front.board.id,
          section: 'support',
          anchor: fieldAnchor(element),
        });
      };
      headCells.push(
        <div
          className="bp-cell bp-product oj-product oj-structure-cell"
          key={'front-' + front.board.id}
          style={{ gridColumn: `${frontColumn} / span ${front.steps.length}`, gridRow: 2 }}
          data-structure-id={front.board.id}
        >
          <div className="oj-bp-pin">
            <div className="oj-product-heading">
              <button onClick={() => openFront(front.board.id)} className="bp-product-title">
                {front.board.name}
                <ArrowUpRight size={15} />
              </button>
              <button
                className="oj-icon"
                type="button"
                aria-label={'Editar tarefa / objetivo ' + front.board.name}
                title="Editar tarefa / objetivo"
                onClick={() => edit({ type: 'front', boardId: front.board.id })}
              >
                <Pencil size={14} />
              </button>
            </div>
            <div className="oj-context-tools">
              <button
                className="oj-context-select"
                aria-label={'Responsáveis de ' + front.board.name}
                title={'Responsáveis: ' + (owners.map((p) => p.name).join(', ') || 'a definir')}
                aria-expanded={editing('front', 'owners')}
                aria-controls={
                  editing('front', 'owners')
                    ? fieldPanelId('front', front.board.id, 'owners')
                    : undefined
                }
                aria-haspopup="dialog"
                onClick={(event) =>
                  edit({
                    type: 'front',
                    boardId: front.board.id,
                    section: 'owners',
                    anchor: fieldAnchor(event.currentTarget),
                  })
                }
              >
                {owners[0] && <Avatar person={owners[0]} size="xs" />}
                <span>{owners[0]?.name || 'Responsável a definir'}</span>
                {owners.length > 1 && <small>+{owners.length - 1}</small>}
                <ChevronDown size={13} />
              </button>
              <RecordPicker
                label={'Caso de uso de ' + front.board.name}
                records={casesFor(front.board, profileFilter).map((item: RecordData) => ({
                  id: item.uid,
                  name: item.isDefault ? 'Caso padrão' : item.title,
                }))}
                selected={[front.item.uid]}
                onChange={(ids) => setCase(front.board.id, ids[0])}
                multiple={false}
                variant="context"
                hideLabel
              />
              <span className={'oj-support ' + (support ? 'is-on' : '')}>
                <button
                  type="button"
                  className="oj-support-open"
                  aria-label={'Definições de suporte de ' + front.board.name}
                  title="Por onde o cliente consegue ajuda, em qualquer etapa"
                  aria-haspopup="dialog"
                  aria-expanded={editing('support', 'support')}
                  aria-controls={
                    editing('support', 'support')
                      ? fieldPanelId('support', front.board.id, 'support')
                      : undefined
                  }
                  onClick={(event) => openSupport(event.currentTarget)}
                >
                  Suporte
                </button>
                <button
                  type="button"
                  role="switch"
                  className="oj-switch"
                  aria-checked={support}
                  aria-label={'Suporte de ' + front.board.name}
                  onClick={(event) =>
                    support
                      ? setSupport(front.board.id, false)
                      : openSupport(event.currentTarget.parentElement!)
                  }
                />
              </span>
            </div>
          </div>
          {startsSection && (
            <InsertControl
              start
              label={'Adicionar tarefa / objetivo antes de ' + front.board.name}
              onClick={() => addFront(group.macro.id, front.board.id)}
            />
          )}
          <InsertControl
            end={lastFront}
            label={'Adicionar tarefa / objetivo depois de ' + front.board.name}
            onClick={() => addFront(group.macro.id, siblings[siblingIndex + 1]?.id)}
            alternative={
              frontIndex === group.fronts.length - 1 && nextGroup?.fronts.length
                ? {
                    label: 'Adicionar tarefa / objetivo antes de ' + nextGroup.fronts[0].board.name,
                    onClick: () => addFront(nextGroup.macro.id, nextGroup.fronts[0].board.id),
                  }
                : undefined
            }
          />
        </div>,
      );
      let bandColumn = frontColumn;
      for (const band of front.steps[0].placeholder
        ? []
        : offerBands(front.item.steps, front.steps)) {
        const [first] = band.steps;
        const name = offerTitle(front.board, band.offerId);
        const open =
          activeEditor?.type === 'step' &&
          activeEditor.section === 'offer' &&
          activeEditor.id === first.uid;
        cells.push(
          <div
            className={'bp-cell oj-offer' + (band.offerId ? ' is-set' : '')}
            key={'offer-' + first.uid}
            style={{ gridColumn: `${bandColumn} / span ${band.steps.length}`, gridRow: 1 }}
          >
            <button
              type="button"
              aria-label={
                name
                  ? `Produto / serviço ${name}: ${band.steps.map((step) => step.name).join(', ')}`
                  : 'Definir produto / serviço de ' + first.name
              }
              aria-haspopup="dialog"
              aria-expanded={open}
              aria-controls={open ? fieldPanelId('step', first.uid, 'offer') : undefined}
              onClick={(event) =>
                edit({
                  type: 'step',
                  boardId: front.board.id,
                  caseId: front.item.uid,
                  id: first.uid,
                  section: 'offer',
                  stepIds: band.stepIds,
                  anchor: {
                    ...fieldAnchor(event.currentTarget),
                    left: event.currentTarget.firstElementChild!.getBoundingClientRect().left,
                    width: 0,
                  },
                })
              }
            >
              <span>
                {!name && <Plus size={13} aria-hidden="true" />}
                {name || 'Definir produto / serviço'}
              </span>
            </button>
          </div>,
        );
        bandColumn += band.steps.length;
      }
      if (front.steps[0].placeholder)
        cells.push(
          <div
            className="bp-cell oj-offer"
            key={'offer-empty-' + front.board.id}
            style={{ gridColumn: frontColumn, gridRow: 1 }}
          />,
        );
      for (const [index, step] of front.steps.entries()) {
        const column = frontColumn + index;
        const stepIndex = front.item.steps.findIndex((item: RecordData) => item.uid === step.uid);
        const profileUse = profileUseSummary(state, front.item, step);
        const profileLabel =
          profileFilter === 'all'
            ? profileUse.label
            : stepProfileUse(step, profileFilter) || 'Sem marcação';
        const editStep = (section: string) => (event: MouseEvent<HTMLElement>) =>
          edit({
            type: 'step',
            boardId: front.board.id,
            caseId: front.item.uid,
            id: step.uid,
            section,
            anchor: fieldAnchor(event.currentTarget),
          });
        cells.push(
          <div
            className="bp-cell bp-step-head oj-step oj-structure-cell"
            key={'step-' + step.uid}
            style={{ gridColumn: column, gridRow: 2 }}
            data-structure-id={step.uid}
          >
            <div className="bp-step-count">
              <span>{String(step.placeholder ? 1 : stepIndex + 1).padStart(2, '0')}</span>
              {!step.placeholder && (
                <span className="oj-step-order">
                  <button
                    className="oj-icon"
                    disabled={stepIndex === 0}
                    aria-label={'Mover ' + step.name + ' para antes'}
                    onClick={() => moveStep(front.board.id, front.item.uid, step.uid, -1)}
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <button
                    className="oj-icon"
                    disabled={stepIndex === front.item.steps.length - 1}
                    aria-label={'Mover ' + step.name + ' para depois'}
                    onClick={() => moveStep(front.board.id, front.item.uid, step.uid, 1)}
                  >
                    <ChevronRight size={13} />
                  </button>
                </span>
              )}
            </div>
            {!step.placeholder && (
              <div className="oj-step-time">
                <button
                  type="button"
                  className="oj-step-release"
                  aria-label={'Alterar marco de ' + step.name}
                  title="Marco de lançamento"
                  onClick={editStep('release')}
                >
                  {step.release ? <Phase value={step.release} /> : 'Definir marco'}
                </button>
                <button
                  type="button"
                  className={'oj-step-fact is-status ' + statusTone(step.status)}
                  aria-label={'Alterar status de ' + step.name}
                  title="Status"
                  onClick={editStep('status')}
                >
                  <i aria-hidden="true" />
                  <span>{step.status || 'Em definição'}</span>
                </button>
              </div>
            )}
            <button
              type="button"
              className="oj-step-name"
              onClick={() =>
                step.placeholder
                  ? addStep(front.board.id, front.item.uid)
                  : edit({
                      type: 'step',
                      boardId: front.board.id,
                      caseId: front.item.uid,
                      id: step.uid,
                    })
              }
            >
              {step.name}
            </button>
            {!step.placeholder && (
              <div className="oj-step-facts">
                <button
                  type="button"
                  className={'oj-step-fact is-objective ' + (step.objective ? '' : 'is-empty')}
                  aria-label={`Objetivo de ${step.name}: ${step.objective || 'a definir'}`}
                  title="Objetivo do processo"
                  onClick={editStep('objective')}
                >
                  <span>{step.objective || 'Definir objetivo'}</span>
                </button>
                <button
                  type="button"
                  className={
                    'oj-step-fact ' +
                    (profileLabel && profileLabel !== 'Sem marcação' ? '' : 'is-empty')
                  }
                  aria-label={`Perfis de ${step.name}: ${profileLabel || 'sem marcação'}`}
                  title={profileUse.detail || 'Perfis atendidos'}
                  onClick={editStep('profiles')}
                >
                  <Users size={13} aria-hidden="true" />
                  <span>{profileLabel || 'Definir perfis'}</span>
                </button>
              </div>
            )}
            {!step.placeholder && index === 0 && startsSection && (
              <InsertControl
                start
                label={'Adicionar etapa antes de ' + step.name}
                onClick={() => addStep(front.board.id, front.item.uid, step.uid)}
              />
            )}
            <InsertControl
              end={lastFront && index === front.steps.length - 1}
              label={
                step.placeholder
                  ? 'Adicionar primeira etapa em ' + front.board.name
                  : 'Adicionar etapa depois de ' + step.name
              }
              onClick={() =>
                addStep(front.board.id, front.item.uid, front.item.steps[stepIndex + 1]?.uid)
              }
              alternative={
                index === front.steps.length - 1 &&
                nextFront &&
                (frontIndex < group.fronts.length - 1 || nextGroup?.fronts.length)
                  ? {
                      label: nextFront.steps[0].placeholder
                        ? 'Adicionar primeira etapa em ' + nextFront.board.name
                        : 'Adicionar etapa antes de ' + nextFront.steps[0].name,
                      onClick: () =>
                        addStep(
                          nextFront.board.id,
                          nextFront.item.uid,
                          nextFront.steps[0].placeholder ? undefined : nextFront.steps[0].uid,
                        ),
                    }
                  : undefined
              }
            />
          </div>,
        );
        LANES.forEach(([key, label], laneIndex) =>
          cells.push(
            <button
              type="button"
              className="bp-cell bp-value oj-lane"
              key={key + '-' + step.uid}
              style={{ gridColumn: column, gridRow: laneIndex + 3 }}
              aria-label={'Editar ' + label.toLocaleLowerCase() + ' de ' + step.name}
              onClick={(event) =>
                step.placeholder
                  ? addStep(front.board.id, front.item.uid)
                  : edit({
                      type: 'step',
                      boardId: front.board.id,
                      caseId: front.item.uid,
                      id: step.uid,
                      section: key,
                      anchor: fieldAnchor(event.currentTarget),
                    })
              }
            >
              <Lane lane={key} step={step} state={state} />
            </button>,
          ),
        );
        if (boardId)
          cells.push(
            <div
              className="bp-cell bp-functional"
              key={'features-' + step.uid}
              style={{ gridColumn: column, gridRow: bodyRows }}
            >
              <details>
                <summary>{step.featureIds?.length || 0} funcionalidades</summary>
                {(step.featureIds || []).map((id: string) => (
                  <button
                    key={id}
                    className="bp-fref"
                    onClick={() => edit({ type: 'feature', id })}
                  >
                    <span className="oj-feature-heading">
                      <strong className="oj-feature-code">{id}</strong>
                      <Phase value={step.release} />
                    </span>
                    <span className="oj-feature-description">
                      {matrix.items.find((item: RecordData) => item.id === id)?.funcionalidade}
                    </span>
                  </button>
                ))}
                {!step.placeholder && (
                  <button
                    className="btn tiny oj-feature-link"
                    onClick={(event) =>
                      edit({
                        type: 'step',
                        boardId: front.board.id,
                        caseId: front.item.uid,
                        id: step.uid,
                        section: 'features',
                        anchor: fieldAnchor(event.currentTarget),
                      })
                    }
                  >
                    <Plus size={13} /> Vincular ou criar
                  </button>
                )}
              </details>
            </div>,
          );
      }
      frontColumn += front.steps.length;
    }
  }
  const columnStyle = { '--bp-cols': columns } as React.CSSProperties;
  return (
    <>
      <div className="bp-scroll-hint">
        <span>{overflows ? 'Role para o lado para percorrer as etapas' : ''}</span>
        <span>
          {[
            shown.length + ' etapas exibidas',
            unmarkedSteps && unmarkedSteps + ' sem marcação de perfil',
            unusedSteps && unusedText(unusedSteps, profileName(state, profileFilter)),
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>
      <div ref={root} className="oj-bp-frame">
        <div className="oj-bp-head">
          <div ref={head} className="oj-bp-head-scroll" onScroll={sync}>
            <div
              className="bp-grid oj-blueprint"
              style={{ ...columnStyle, gridTemplateRows: 'minmax(50px,auto) minmax(68px,auto)' }}
            >
              <div
                className="bp-cell bp-label bp-macro-label"
                style={{ gridColumn: 1, gridRow: 1 }}
              >
                Macroprocessos
              </div>
              <div className="bp-cell bp-label" style={{ gridColumn: 1, gridRow: 2 }}>
                Tarefa / objetivo
              </div>
              {headCells}
            </div>
          </div>
        </div>
        <div
          ref={body}
          className="bp-scroll oj-blueprint-scroll"
          tabIndex={0}
          aria-label="Blueprint com rolagem horizontal"
          onScroll={sync}
        >
          <div
            className="bp-grid oj-blueprint"
            style={{
              ...columnStyle,
              gridTemplateRows:
                `auto minmax(145px,auto) repeat(${LANES.length},minmax(88px,auto))` +
                (boardId ? ' auto' : ''),
            }}
          >
            <div className="bp-cell bp-label" style={{ gridColumn: 1, gridRow: 1 }}>
              Produto / serviço
            </div>
            <div className="bp-cell bp-label" style={{ gridColumn: 1, gridRow: 2 }}>
              Etapas do processo
            </div>
            {LANES.map(([key, label, description], index) => (
              <div
                className="bp-cell bp-label"
                key={key}
                style={{ gridColumn: 1, gridRow: index + 3 }}
              >
                {label}
                <small>{description}</small>
              </div>
            ))}
            {boardId && (
              <div className="bp-cell bp-label" style={{ gridColumn: 1, gridRow: bodyRows }}>
                Funcionalidades
              </div>
            )}
            {cells}
          </div>
        </div>
        <div className="oj-bp-bar" hidden={!overflows}>
          <button type="button" aria-label="Ver etapas anteriores" onClick={() => page(-1)}>
            <ChevronLeft size={16} />
          </button>
          <div
            ref={bar}
            className="oj-bp-bar-scroll"
            tabIndex={-1}
            aria-hidden="true"
            onScroll={sync}
          >
            <div ref={track} />
          </div>
          <button type="button" aria-label="Ver próximas etapas" onClick={() => page(1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </>
  );
}
