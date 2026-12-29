'use client';
import { useEffect, useRef, useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import {
  type RecordData,
  type WorkspaceData,
  STATUSES,
  RELEASES,
  OBJECTIVES,
  REGISTRY_LABELS,
  uid,
  defaultCase,
} from '@/lib/domain';

import { Country, PersonLabel, RecordTag, RecordIcon } from './Visuals';
import PhotoEditor from './PhotoEditor';
import FieldPopover, { fieldPanelId, type FieldAnchor } from './FieldPopover';
import {
  countryCode,
  countryName,
  COUNTRIES,
  RECORD_ICONS,
  SWATCHES,
  VISUAL_DEFAULTS,
} from '@/lib/presentation';

export type EditorTarget = {
  type: string;
  id?: string;
  boardId?: string;
  caseId?: string;
  registry?: string;
  section?: string;
  anchor?: FieldAnchor;
  /** Steps covered by the product band that opened the editor. */
  stepIds?: string[];
};
export function editorRecord(state: WorkspaceData, target: EditorTarget): RecordData | undefined {
  if (target.type === 'session') return state.session;
  if (target.type === 'macro') return state.macros.find((item) => item.id === target.id);
  if (target.type === 'registry')
    return state[target.registry!]?.find((item: RecordData) => item.id === target.id);
  if (target.type === 'assignment')
    return state.responsibilities?.find((item: RecordData) => item.uid === target.id);
  if (target.type === 'feature') return state.featureRouting?.[target.id!] || {};
  const board = state.boards.find((item) => item.id === target.boardId);
  if (!board) return;
  if (target.type === 'front') return board;
  if (target.type === 'scope') return board.scope;
  if (target.type === 'support') return board.contextSupport || {};
  const item = board.cases.find((row: RecordData) => row.uid === target.caseId);
  if (target.type === 'case') return item;
  if (target.type === 'step') return item?.steps.find((step: RecordData) => step.uid === target.id);
  return board[target.type]?.find((row: RecordData) => row.uid === target.id);
}

export { default as SelectRecords } from './RecordPicker';
import SelectRecords from './RecordPicker';
import { moveFront } from '@/lib/blueprintStructure';
import { createFeature, editableFeatures } from '@/lib/features';
import { newOffer, offerTitle, setStepOffer } from '@/lib/offers';
import { featureLinks, featureVisibility } from '@/lib/releases';
import {
  PROFILE_USES,
  profileKey,
  selectableProfiles,
  stepProfiles,
  stepProfileUse,
  withProfileUse,
} from '@/lib/profiles';
import { Phase } from './Visuals';

/** The record to change, creating the optional containers that older data does not have. */
function editableRecord(draft: WorkspaceData, target: EditorTarget): RecordData {
  if (target.type === 'feature') {
    draft.featureRouting ??= {};
    return (draft.featureRouting[target.id!] ??= {});
  }
  if (target.type === 'support')
    return (draft.boards.find((item) => item.id === target.boardId)!.contextSupport ??= {});
  return editorRecord(draft, target)!;
}
const DEFINITIONS: Record<
  string,
  { title: string; fields: [string, string, string?, string[]?][] }
> = {
  session: {
    title: 'Configurar workshop',
    fields: [
      ['title', 'Nome do workshop'],
      ['date', 'Data', 'date'],
      ['facilitator', 'Facilitador'],
      ['participants', 'Participantes', 'textarea'],
      ['objective', 'Objetivo', 'textarea'],
    ],
  },
  scope: {
    title: 'Oferta e recorte',
    fields: [
      ['offerDefinition', 'Oferta', 'textarea'],
      ['outside', 'Fora do recorte', 'textarea'],
    ],
  },
  offers: {
    title: 'Produto ou serviço',
    fields: [
      ['title', 'Produto ou serviço'],
      ['detail', 'O que vamos disponibilizar', 'textarea'],
      ['rules', 'Regras e condições', 'textarea'],
      ['horizon', 'Marco', 'select', ['A definir', ...RELEASES]],
      [
        'nature',
        'Natureza',
        'select',
        [
          'Referência do material',
          'Capacidade mapeada',
          'Hipótese de trabalho',
          'Decisão aprovada',
        ],
      ],
      [
        'status',
        'Situação',
        'select',
        ['Em discussão', 'A validar', 'Definido', 'Fora do recorte'],
      ],
    ],
  },
  asis: {
    title: 'Etapa AS-IS',
    fields: [
      ['step', 'Etapa'],
      ['where', 'Onde acontece'],
      ['who', 'Quem faz'],
      ['reference', 'Referência', 'textarea'],
      ['source', 'Fonte'],
    ],
  },
  csd: {
    title: 'Certeza, suposição ou dúvida',
    fields: [
      ['title', 'Título'],
      ['detail', 'Descrição', 'textarea'],
      ['type', 'Classificação', 'select', ['Certeza', 'Suposição', 'Dúvida']],
      ['priority', 'Prioridade', 'select', ['Alta', 'Média', 'Baixa']],
      [
        'status',
        'Status',
        'select',
        ['Aberta', 'Em validação', 'Em andamento', 'Registrada', 'Resolvida'],
      ],
      ['horizon', 'Marco', 'select', ['A definir', ...RELEASES]],
      ['owner', 'Responsável'],
      ['deadline', 'Prazo', 'date'],
      ['action', 'Próximo passo', 'textarea'],
      ['related', 'Área ou dependência'],
      ['source', 'Fonte'],
      ['resolution', 'Resposta ou evidência', 'textarea'],
    ],
  },
  decisions: {
    title: 'Decisão',
    fields: [
      ['title', 'Título'],
      ['detail', 'Contexto e alternativas', 'textarea'],
      ['owner', 'Responsável'],
      ['rationale', 'Escolha e justificativa', 'textarea'],
      ['horizon', 'Marco', 'select', ['A definir', ...RELEASES]],
      ['linkedQuestion', 'Dúvida relacionada'],
      ['reference', 'Referência'],
    ],
  },
};

// Step texts written before the cross-step support existed are shown, never converted.
function StepSupportNotes({ board }: { board?: RecordData }) {
  const notes = (board?.cases || []).flatMap((item: RecordData) =>
    item.steps
      .filter((step: RecordData) => step.support?.trim())
      .map((step: RecordData) => ({ key: step.uid, label: item.title + ' · ' + step.name, step })),
  );
  if (!notes.length) return null;
  return (
    <section className="oj-support-notes full">
      <strong>
        {notes.length === 1
          ? '1 registro de atendimento nas etapas'
          : notes.length + ' registros de atendimento nas etapas'}
      </strong>
      <p className="oj-help">
        A linha Atendimento saiu do blueprint. Estes textos continuam guardados; copie para o
        suporte o que ainda valer.
      </p>
      <dl className="oj-source">
        {notes.map((note: RecordData) => (
          <div key={note.key}>
            <dt>{note.label}</dt>
            <dd>{note.step.support}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function StepProfiles({
  state,
  item,
  step,
  onChange,
}: {
  state: WorkspaceData;
  item: RecordData;
  step: RecordData;
  onChange: (value: RecordData) => void;
}) {
  const profiles = stepProfiles(state, item, step);
  return (
    <details className="oj-editor-section" open>
      <summary>Perfis nesta etapa</summary>
      <p className="oj-help">
        {profiles.length
          ? '“Não usa” retira a etapa do percurso do perfil. Sem marcação, a etapa segue o caso de uso e continua visível.'
          : 'Este caso de uso não tem perfis aplicáveis. Marque-os em Editar caso de uso.'}
      </p>
      <div className="oj-profile-uses">
        {profiles.map((profile) => (
          <fieldset key={profile.id}>
            <legend>
              {profile.name}
              {profile.status === 'Inativo' && ' (inativo)'}
            </legend>
            <div>
              {['', ...PROFILE_USES].map((use) => (
                <label key={use}>
                  <input
                    type="radio"
                    name={'profile-' + profile.id}
                    checked={stepProfileUse(step, profile.id) === use}
                    onChange={() => onChange(withProfileUse(step, profile.id, use))}
                  />
                  <span>{use || 'Sem marcação'}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </details>
  );
}

/** Product of a step and, when opened from the blueprint, every step the band covers. */
function StepOffer({
  board,
  item,
  step,
  stepIds,
  change,
}: {
  board: RecordData;
  item: RecordData;
  step: RecordData;
  stepIds?: string[];
  change: (recipe: (draft: WorkspaceData) => void, immediate?: boolean) => void;
}) {
  // The band stays the subject of the popover even when this step leaves it.
  const [covered, setCovered] = useState(stepIds || [step.uid]);
  const [bandOffer, setBandOffer] = useState<string>(step.offerId || '');
  const offerId = stepIds ? bandOffer : step.offerId || '';
  const assign = (ids: string[], value: string, created?: RecordData) =>
    change((draft) => {
      const front = draft.boards.find((row) => row.id === board.id)!;
      if (created) (front.offers ??= []).push(created);
      setStepOffer(
        front.cases.find((row: RecordData) => row.uid === item.uid),
        ids,
        value,
      );
    }, true);
  const choose = (value: string, created?: RecordData) => {
    assign(covered, value, created);
    setBandOffer(value);
  };
  const records: RecordData[] = [
    { id: '', name: 'Sem produto / serviço' },
    ...(board.offers || []).map((row: RecordData) => ({ id: row.uid, name: row.title })),
  ];
  if (offerId && !records.some((row) => row.id === offerId))
    records.push({ id: offerId, name: offerTitle(board, offerId) });
  return (
    <>
      <SelectRecords
        inline={!!stepIds}
        multiple={false}
        label="Produto / serviço"
        records={records}
        selected={[offerId]}
        onChange={([value]) => choose(value)}
        onCreate={(name) => {
          const created = newOffer(name);
          choose(created.uid, created);
        }}
      />
      {stepIds && offerId && (
        <fieldset className="oj-offer-steps">
          <legend>Etapas abrangidas</legend>
          {item.steps.map((row: RecordData) => (
            <label className="oj-check" key={row.uid}>
              <input
                type="checkbox"
                checked={row.offerId === offerId}
                onChange={(event) => {
                  const on = event.target.checked;
                  assign([row.uid], on ? offerId : '');
                  setCovered((ids) =>
                    on ? [...new Set([...ids, row.uid])] : ids.filter((id) => id !== row.uid),
                  );
                }}
              />
              <span>
                {row.name}
                {row.offerId && row.offerId !== offerId && (
                  <small>Hoje em {offerTitle(board, row.offerId)}</small>
                )}
              </span>
            </label>
          ))}
        </fieldset>
      )}
    </>
  );
}

export default function Editor({
  state,
  target,
  matrix,
  sourceMatrix,
  change,
  close,
  status,
  error,
  onDelete,
  open,
}: {
  open: (target: EditorTarget) => void;
  onDelete: (target: EditorTarget) => void;
  state: WorkspaceData;
  target: EditorTarget;
  matrix: RecordData;
  sourceMatrix: RecordData;
  change: (recipe: (draft: WorkspaceData) => void, immediate?: boolean) => void;
  close: () => void;
  status: string;
  error: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const record = editorRecord(state, target);
  const board = state.boards.find((item) => item.id === target.boardId);
  const caseData = board?.cases.find((item: RecordData) => item.uid === target.caseId);
  const [localError, setLocalError] = useState('');
  const [newProfile, setNewProfile] = useState('');
  useEffect(() => {
    const element = dialog.current;
    if (!target.anchor) element?.showModal();
    return () => {
      element?.close();
    };
  }, []);
  useEffect(() => {
    const element = dialog.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      'input:not([type=checkbox]), textarea, select',
    );
    element?.focus();
    if (element instanceof HTMLInputElement && element.type === 'text') element.select();
  }, [target.id, target.type]);
  if (!record) return null;
  function update(key: string, value: any, immediate = false) {
    change((draft) => {
      const destination = editableRecord(draft, target);
      if (target.type === 'front' && key === 'macroId') {
        moveFront(draft, destination.id, value);
        return;
      }
      destination[key] = value;
      if (target.type === 'macro' && key === 'name') destination.short = value;
      if (target.type === 'front' && key === 'name') destination.short = value;
    }, immediate);
  }
  const field = (key: string, label: string, type = 'text', options: string[] = []) => (
    <label
      className={
        'oj-field ' +
        (type === 'textarea' || ['name', 'title', 'step', 'objective'].includes(key) ? 'full' : '')
      }
      key={key}
    >
      <span>{label}</span>
      {type === 'textarea' ? (
        <textarea
          name={key}
          value={record[key] || ''}
          rows={3}
          onChange={(event) => update(key, event.target.value)}
        />
      ) : type === 'select' ? (
        <select
          name={key}
          aria-label={label}
          value={record[key] || ''}
          onChange={(event) => update(key, event.target.value, true)}
        >
          {[...new Set(['', ...options, ...(record[key] ? [record[key]] : [])])].map((value) => (
            <option value={value} key={value}>
              {value || 'A definir'}
            </option>
          ))}
        </select>
      ) : (
        <input
          name={key}
          type={type}
          value={record[key] || ''}
          maxLength={type === 'text' ? 2000 : undefined}
          onChange={(event) => update(key, event.target.value)}
        />
      )}
    </label>
  );
  const options = (key: string, label: string, entries: RecordData[]) => (
    <label className="oj-field" key={key}>
      <span>{label}</span>
      <select
        name={key}
        aria-label={label}
        value={record[key] || ''}
        onChange={(event) => update(key, event.target.value, true)}
      >
        <option value="" disabled={target.type === 'front' && key === 'macroId'}>
          A definir
        </option>
        {entries.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
    </label>
  );
  function createLinked(kind: string, key: string, name: string) {
    change((draft) => {
      const id = uid();
      draft[kind] ??= [];
      draft[kind].push({ id, name, status: 'Ativo', description: '', ...VISUAL_DEFAULTS[kind] });
      const destination = editableRecord(draft, target);
      const linked = [...(destination[key] || []), id];
      if (key === 'operationLinks')
        destination.operationLinks = [
          ...(destination.operationLinks || []),
          { areaId: id, role: '' },
        ];
      else destination[key] = linked;
    }, true);
  }
  const picker = (kind: string, key: string, label = REGISTRY_LABELS[kind]) => (
    <SelectRecords
      key={kind}
      inline={!!target.anchor && target.type !== 'support'}
      kind={kind}
      label={label}
      records={state[kind] || []}
      selected={record[key] || []}
      onChange={(ids) => update(key, ids, true)}
      onCreate={(name) => createLinked(kind, key, name)}
    />
  );
  let title = DEFINITIONS[target.type]?.title || 'Editar registro';
  let body: React.ReactNode;
  if (target.type === 'macro') {
    title = 'Editar macroprocesso';
    body = (
      <>
        {field('name', 'Nome do macroprocesso')}
        {field('status', 'Status', 'select', STATUSES)}
        <label className="oj-field">
          <span>Posição no blueprint</span>
          <select
            aria-label="Posição no blueprint"
            value={state.macros.findIndex((item) => item.id === record.id)}
            onChange={(event) =>
              change((draft) => {
                const from = draft.macros.findIndex((item) => item.id === record.id);
                const [item] = draft.macros.splice(from, 1);
                draft.macros.splice(Number(event.target.value), 0, item);
              }, true)
            }
          >
            {state.macros.map((item, index) => (
              <option value={index} key={item.id}>
                {index + 1} — {item.name}
              </option>
            ))}
          </select>
        </label>
        {record.ownerIds?.length > 0 && (
          <p className="oj-context">
            Atribuição anterior do macroprocesso preservada no backup. Defina agora os responsáveis
            em cada tarefa/objetivo.
          </p>
        )}
        <div className="oj-context">
          {state.boards.filter((item) => item.macroId === record.id).length} frentes vinculadas.
          Nome e posição são atualizados em todas as visões. Os responsáveis pertencem às
          tarefas/objetivos.
        </div>
      </>
    );
  } else if (target.type === 'front') {
    title = 'Editar tarefa / objetivo';
    body = (
      <>
        {!target.section && field('name', 'Nome da tarefa / objetivo')}
        {!target.section && field('summary', 'Descrição', 'textarea')}
        {!target.section && options('macroId', 'Macroprocesso', state.macros)}
        {!target.section && field('status', 'Status', 'select', STATUSES)}
        {!target.section && (
          <label className="oj-field">
            <span>Posição no macroprocesso</span>
            <select
              aria-label="Posição no macroprocesso"
              value={state.boards
                .filter((item) => item.macroId === record.macroId)
                .findIndex((item) => item.id === record.id)}
              onChange={(event) => {
                const index = Number(event.target.value);
                change((draft) => {
                  const siblings = draft.boards.filter(
                    (item) => item.macroId === record.macroId && item.id !== record.id,
                  );
                  moveFront(draft, record.id, record.macroId, siblings[index]?.id);
                }, true);
              }}
            >
              {state.boards
                .filter((item) => item.macroId === record.macroId)
                .map((item, index) => (
                  <option value={index} key={item.id}>
                    {index + 1} — {item.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        {picker('people', 'ownerIds', 'Responsáveis pela tarefa / objetivo')}
      </>
    );
  } else if (target.type === 'support') {
    title = 'Suporte · ' + board!.name;
    body = (
      <>
        <p className="oj-help full">
          Por onde o cliente consegue ajuda quando tem um problema ou uma dúvida. Vale para todas as
          etapas desta tarefa/objetivo e não substitui os atores que executam cada etapa.
        </p>
        {picker('channels', 'channelIds', 'Canais de ajuda')}
        {picker('operations', 'operationIds', 'Quem presta o suporte')}
        {field('note', 'Como pedir ajuda', 'textarea')}
        <StepSupportNotes board={board} />
      </>
    );
  } else if (target.type === 'case') {
    title = 'Editar caso de uso';
    body = (
      <>
        {field('title', 'Nome do caso de uso')}
        {field('ref', 'Identificação')}
        {field('status', 'Status', 'select', STATUSES)}
        {!record.isDefault ? (
          <fieldset className="oj-picker">
            <legend>Perfis aplicáveis</legend>
            {selectableProfiles(state, record.profiles).map((profile) => (
              <label className="oj-check" key={profile.id}>
                <input
                  type="checkbox"
                  checked={record.profiles.includes(profile.id)}
                  onChange={(event) =>
                    update(
                      'profiles',
                      event.target.checked
                        ? [...record.profiles, profile.id]
                        : record.profiles.filter((item: string) => item !== profile.id),
                      true,
                    )
                  }
                />
                {profile.name}
                {profile.status === 'Inativo' && ' (inativo)'}
              </label>
            ))}
            <label className="oj-field">
              <span>Cadastrar novo perfil</span>
              <input
                value={newProfile}
                placeholder="Digite o nome e pressione Enter"
                onChange={(event) => {
                  setNewProfile(event.target.value);
                  setLocalError('');
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  const name = newProfile.trim();
                  if (!name) return;
                  if (
                    state.profiles.some(
                      (item: RecordData) => profileKey(item.name) === profileKey(name),
                    )
                  ) {
                    setLocalError('Já existe um perfil com este nome.');
                    return;
                  }
                  createLinked('profiles', 'profiles', name);
                  setNewProfile('');
                }}
              />
            </label>
          </fieldset>
        ) : (
          <p className="oj-context">O caso padrão é a referência comum da frente.</p>
        )}
        {field('need', 'Necessidade do cliente', 'textarea')}
        {field('trigger', 'Gatilho de início', 'textarea')}
        {field('result', 'Resultado esperado', 'textarea')}
        {field('exception', 'Exceções e condições', 'textarea')}
      </>
    );
  } else if (target.type === 'registry') {
    title = 'Editar cadastro — ' + REGISTRY_LABELS[target.registry!];
    body = (
      <>
        {field('name', 'Nome')}
        {field('description', 'Descrição', 'textarea')}
        {target.registry === 'people' && (
          <>
            <PhotoEditor
              key={record.id}
              person={record}
              onChange={(photo) => update('photo', photo, true)}
            />
            {field('role', 'Papel ou área')}
            {field('email', 'E-mail', 'email')}
          </>
        )}
        {target.registry === 'capabilities' &&
          picker('people', 'ownerIds', 'Responsáveis de referência pela capacidade')}
        {target.registry === 'operations' && (
          <fieldset className="oj-picker full">
            <legend>País da operação</legend>
            <div className="oj-country-options">
              {[
                ...COUNTRIES,
                ...(record.country &&
                !COUNTRIES.some(([code]) => code === countryCode(record.country))
                  ? [[record.country, countryName(record.country)]]
                  : []),
              ].map(([code]) => (
                <label className="oj-visual-choice" key={code}>
                  <input
                    type="radio"
                    name="country"
                    value={code}
                    checked={countryCode(record.country || '') === code}
                    onChange={() => update('country', code, true)}
                  />
                  <Country value={code} />
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {field('status', 'Status', 'select', ['Ativo', 'Inativo'])}
        {target.registry !== 'people' && (
          <>
            <fieldset className="oj-picker full">
              <legend>Cor e ícone</legend>
              <div className="oj-swatch-options">
                {SWATCHES.map((color) => (
                  <button
                    type="button"
                    key={color}
                    className="oj-swatch"
                    aria-label={'Usar cor ' + color}
                    aria-pressed={
                      (record.color || VISUAL_DEFAULTS[target.registry!]?.color) === color
                    }
                    style={{ backgroundColor: color }}
                    onClick={() => update('color', color, true)}
                  />
                ))}
                <label className="oj-custom-color">
                  Cor personalizada
                  <input
                    type="color"
                    aria-label="Cor personalizada"
                    value={record.color || VISUAL_DEFAULTS[target.registry!]?.color || '#626c7c'}
                    onChange={(event) => update('color', event.target.value, true)}
                  />
                </label>
              </div>
              <div className="oj-icon-options">
                {Object.entries(RECORD_ICONS).map(([icon, [label]]) => (
                  <label key={icon} className="oj-visual-choice" title={label}>
                    <input
                      type="radio"
                      name="icon"
                      value={icon}
                      checked={(record.icon || VISUAL_DEFAULTS[target.registry!]?.icon) === icon}
                      onChange={() => update('icon', icon, true)}
                    />
                    <RecordIcon icon={icon} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              <div className="oj-visual-preview">
                <span>Prévia</span>
                <RecordTag kind={target.registry!} record={record} />
              </div>
            </fieldset>
          </>
        )}
      </>
    );
  } else if (target.type === 'assignment') {
    title = 'Responsabilidade por capacidade';
    body = (
      <>
        {options('capabilityId', 'Capacidade', state.capabilities)}
        <label className="oj-field">
          <span>Cadastrar capacidade neste vínculo</span>
          <input
            placeholder="Nome da capacidade; Enter para criar"
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                const name = event.currentTarget.value.trim();
                if (!name) return;
                change((draft) => {
                  const id = uid();
                  draft.capabilities.push({
                    id,
                    name,
                    status: 'Ativo',
                    ...VISUAL_DEFAULTS.capabilities,
                  });
                  editorRecord(draft, target)!.capabilityId = id;
                }, true);
                event.currentTarget.value = '';
              }
            }}
          />
        </label>
        <label className="oj-field">
          <span>Tarefa / objetivo</span>
          <select
            value={record.context || ''}
            onChange={(event) => update('context', event.target.value, true)}
          >
            <option value="">A definir</option>
            {state.macros
              .filter((item) => record.context === 'macro:' + item.id)
              .map((item) => (
                <option key={item.id} value={'macro:' + item.id}>
                  Macroprocesso: {item.name}
                </option>
              ))}
            {state.boards.map((item) => (
              <option key={item.id} value={'board:' + item.id}>
                Frente: {item.name}
              </option>
            ))}
          </select>
        </label>
        {picker('people', 'personIds', 'Responsáveis')}
        {field('role', 'Papel ou responsabilidade', 'textarea')}
      </>
    );
  } else if (target.type === 'step') {
    title = 'Editar etapa';
    const show = (...sections: string[]) => !target.section || sections.includes(target.section);
    body = (
      <>
        {show('name') && field('name', 'Etapa do processo')}
        {show('offer') && (
          <StepOffer
            key={record.uid}
            board={board!}
            item={caseData}
            step={record}
            stepIds={target.stepIds}
            change={change}
          />
        )}
        {show('status') && field('status', 'Status', 'select', STATUSES)}
        {show('release') && field('release', 'Marco desta etapa', 'select', RELEASES)}
        {show('release') && record.featureIds?.length > 0 && (
          <p className="oj-help full">
            As funcionalidades vinculadas ({record.featureIds.length}) seguem este marco.
          </p>
        )}
        {show('objective') && field('objective', 'Objetivo do processo', 'select', OBJECTIVES)}
        {show('profiles') && (
          <StepProfiles
            state={state}
            item={caseData}
            step={record}
            onChange={(value) => update('profileUse', value, true)}
          />
        )}
        {show('actor', 'channel') && (
          <details className="oj-editor-section" open>
            <summary>Ator e canal</summary>
            {show('actor') && picker('actors', 'actorIds', 'Atores')}
            {show('channel') && picker('channels', 'channelIds', 'Canais')}
          </details>
        )}
        {show('operation') && (
          <details className="oj-editor-section" open>
            <summary>Operação</summary>
            <SelectRecords
              inline={!!target.anchor}
              label="Áreas operacionais"
              kind="operations"
              onCreate={(name) => createLinked('operations', 'operationLinks', name)}
              records={state.operations}
              selected={(record.operationLinks || []).map((item: RecordData) => item.areaId)}
              onChange={(ids) =>
                update(
                  'operationLinks',
                  ids.map(
                    (id) =>
                      record.operationLinks?.find((item: RecordData) => item.areaId === id) || {
                        areaId: id,
                        role: '',
                      },
                  ),
                  true,
                )
              }
            />
            {(record.operationLinks || []).map((link: RecordData) => (
              <label className="oj-field" key={link.areaId}>
                <span>
                  Papel de{' '}
                  {state.operations.find((item: RecordData) => item.id === link.areaId)?.name}
                </span>
                <textarea
                  value={link.role}
                  onChange={(event) =>
                    update(
                      'operationLinks',
                      record.operationLinks.map((item: RecordData) =>
                        item.areaId === link.areaId ? { ...item, role: event.target.value } : item,
                      ),
                    )
                  }
                />
              </label>
            ))}
          </details>
        )}
        {show('system', 'capabilities') && (
          <details className="oj-editor-section" open>
            <summary>Sistemas e capacidades</summary>
            {show('system') && picker('systems', 'systemIds', 'Sistemas')}
            {show('capabilities') && picker('capabilities', 'capabilityIds', 'Capacidades')}
            {show('capabilities') &&
              (record.capabilityIds || []).map((id: string) => {
                const capability = state.capabilities.find((c: RecordData) => c.id === id);
                const assignment = state.responsibilities?.find(
                  (r: RecordData) =>
                    r.capabilityId === id && r.context === 'board:' + target.boardId,
                );
                return (
                  <SelectRecords
                    key={id}
                    kind="people"
                    label={
                      'Responsáveis por ' +
                      (capability?.name || 'capacidade') +
                      ' nesta tarefa / objetivo'
                    }
                    records={state.people}
                    selected={assignment ? assignment.personIds : capability?.ownerIds || []}
                    onCreate={(name) => {
                      change((draft) => {
                        const personId = uid();
                        draft.people.push({ id: personId, name, status: 'Ativo' });
                        draft.responsibilities ??= [];
                        let row = draft.responsibilities.find(
                          (r: RecordData) =>
                            r.capabilityId === id && r.context === 'board:' + target.boardId,
                        );
                        if (!row) {
                          row = {
                            uid: uid(),
                            capabilityId: id,
                            context: 'board:' + target.boardId,
                            personIds: [...(capability?.ownerIds || [])],
                            role: '',
                          };
                          draft.responsibilities.push(row);
                        }
                        row.personIds = [...row.personIds, personId];
                      }, true);
                    }}
                    onChange={(ids) =>
                      change((draft) => {
                        draft.responsibilities ??= [];
                        let row = draft.responsibilities.find(
                          (r: RecordData) =>
                            r.capabilityId === id && r.context === 'board:' + target.boardId,
                        );
                        if (!row) {
                          row = {
                            uid: uid(),
                            capabilityId: id,
                            context: 'board:' + target.boardId,
                            role: '',
                          };
                          draft.responsibilities.push(row);
                        }
                        row.personIds = ids;
                      }, true)
                    }
                  />
                );
              })}
            {show('capabilities') && field('capabilityNotes', 'Papel das capacidades', 'textarea')}
          </details>
        )}
        {show('data') && (
          <details className="oj-editor-section" open>
            <summary>Dados necessários</summary>
            <p className="oj-help">
              Informe fontes ou conjuntos de dados em nível macro, como “Cadastro do cliente” ou
              “Histórico de transações”. Não liste atributos individuais, como Nome e CPF.
            </p>
            {(record.dataRequirements || []).map((data: RecordData) => (
              <div className="oj-data-row" key={data.uid}>
                <label className="oj-field">
                  <span>Fonte ou conjunto de dados</span>
                  <input
                    value={data.name}
                    aria-label="Fonte ou conjunto de dados"
                    placeholder="Ex.: Cadastro do cliente"
                    onChange={(event) =>
                      update(
                        'dataRequirements',
                        record.dataRequirements.map((item: RecordData) =>
                          item.uid === data.uid ? { ...item, name: event.target.value } : item,
                        ),
                      )
                    }
                  />
                </label>
                <label className="oj-field">
                  <span>Fornecido por</span>
                  <select
                    value={data.providerKind}
                    aria-label="Tipo de fornecedor"
                    onChange={(event) =>
                      update(
                        'dataRequirements',
                        record.dataRequirements.map((item: RecordData) =>
                          item.uid === data.uid
                            ? { ...item, providerKind: event.target.value, providerId: '' }
                            : item,
                        ),
                        true,
                      )
                    }
                  >
                    <option value="">A definir</option>
                    <option value="systems">Sistema</option>
                    <option value="capabilities">Capacidade</option>
                  </select>
                </label>
                <label className="oj-field">
                  <span>Sistema ou capacidade de origem</span>
                  <select
                    value={data.providerId}
                    aria-label="Sistema ou capacidade de origem"
                    disabled={!data.providerKind}
                    onChange={(event) =>
                      update(
                        'dataRequirements',
                        record.dataRequirements.map((item: RecordData) =>
                          item.uid === data.uid
                            ? { ...item, providerId: event.target.value }
                            : item,
                        ),
                        true,
                      )
                    }
                  >
                    <option value="">A definir</option>
                    {(state[data.providerKind] || []).map((item: RecordData) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                {data.providerKind && (
                  <label className="oj-field">
                    <span>Cadastrar nova fonte</span>
                    <input
                      aria-label="Nome da nova fonte"
                      placeholder="Digite o nome e pressione Enter"
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          const name = event.currentTarget.value.trim();
                          if (!name) return;
                          change((draft) => {
                            const id = uid();
                            draft[data.providerKind].push({
                              id,
                              name,
                              status: 'Ativo',
                              ...VISUAL_DEFAULTS[data.providerKind],
                            });
                            const row = editorRecord(draft, target)!.dataRequirements.find(
                              (r: RecordData) => r.uid === data.uid,
                            );
                            row.providerId = id;
                          }, true);
                          event.currentTarget.value = '';
                        }
                      }}
                    />
                  </label>
                )}
                <label className="oj-field">
                  <span>Observação</span>
                  <input
                    value={data.note || ''}
                    aria-label="Observação do dado"
                    onChange={(event) =>
                      update(
                        'dataRequirements',
                        record.dataRequirements.map((item: RecordData) =>
                          item.uid === data.uid ? { ...item, note: event.target.value } : item,
                        ),
                      )
                    }
                  />
                </label>
                <button
                  type="button"
                  className="btn ghost"
                  aria-label={'Remover dado ' + data.name}
                  onClick={() =>
                    update(
                      'dataRequirements',
                      record.dataRequirements.filter((item: RecordData) => item.uid !== data.uid),
                      true,
                    )
                  }
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn"
              disabled={record.dataNotApplicable}
              onClick={() =>
                update(
                  'dataRequirements',
                  [
                    ...(record.dataRequirements || []),
                    { uid: uid(), name: '', providerKind: '', providerId: '', note: '' },
                  ],
                  true,
                )
              }
            >
              <Plus size={15} />
              Adicionar fonte de dados
            </button>
            <label className="oj-check">
              <input
                name="dataNotApplicable"
                type="checkbox"
                checked={!!record.dataNotApplicable}
                disabled={!!record.dataRequirements?.length}
                onChange={(event) => update('dataNotApplicable', event.target.checked, true)}
              />
              Sem dados adicionais nesta etapa
            </label>
          </details>
        )}
        {show('features') && (
          <details className="oj-editor-section" open={!!target.section}>
            <summary>Funcionalidades vinculadas</summary>
            <SelectRecords
              inline={!!target.anchor}
              label="Funcionalidades"
              records={matrix.items.map((item: RecordData) => ({
                id: item.id,
                name: item.id + ' — ' + item.funcionalidade,
              }))}
              selected={record.featureIds || []}
              onChange={(ids) => update('featureIds', ids, true)}
              onCreate={(name) =>
                change((draft) => {
                  const feature = createFeature(draft, sourceMatrix, name, {
                    jornada: board?.name || '',
                    subjornada: record.name,
                  });
                  const step = editorRecord(draft, target)!;
                  step.featureIds = [...(step.featureIds || []), feature.id];
                  draft.featureRouting ??= {};
                  draft.featureRouting[feature.id] = {
                    boardId: board!.id,
                    macroId: board!.macroId,
                  };
                }, true)
              }
            />
          </details>
        )}
        {!target.section && field('notes', 'Anotações da etapa', 'textarea')}
        {!target.section && (
          <small className="oj-context">
            {board?.name} · {caseData?.title}
          </small>
        )}
      </>
    );
  } else if (target.type === 'feature') {
    const feature = matrix.items.find((item: RecordData) => item.id === target.id)!;
    title = 'Editar funcionalidade · ' + feature.id;
    const original = sourceMatrix.items.find((item: RecordData) => item.id === target.id);
    const definitionField = (key: string, label: string, multiline = false) => (
      <label key={key} className={'oj-field ' + (multiline ? 'full' : '')}>
        <span>{label}</span>
        {multiline ? (
          <textarea
            aria-label={label}
            rows={3}
            value={feature[key] || ''}
            onChange={(event) =>
              change((draft) => {
                editableFeatures(draft, sourceMatrix).find((item) => item.id === feature.id)![key] =
                  event.target.value;
              })
            }
          />
        ) : (
          <input
            aria-label={label}
            value={feature[key] || ''}
            onChange={(event) =>
              change((draft) => {
                editableFeatures(draft, sourceMatrix).find((item) => item.id === feature.id)![key] =
                  event.target.value;
              })
            }
          />
        )}
      </label>
    );
    const links = featureLinks(state).get(feature.id) || [];
    const routedBoard = state.boards.find((item) => item.id === record.boardId);
    body = (
      <>
        {definitionField('funcionalidade', 'Funcionalidade', true)}
        <label className="oj-field">
          <span>Código da funcionalidade</span>
          <input value={feature.id} readOnly />
        </label>
        {definitionField('publico', 'Público')}
        {definitionField('jornada', 'Jornada')}
        {definitionField('subjornada', 'Subjornada')}
        {definitionField('status_vendor', 'Cobertura declarada')}
        {definitionField('rfi_ids', 'Requisitos RFI')}
        {definitionField('natureza', 'Natureza')}
        {definitionField('prioridade', 'Prioridade')}
        {definitionField('expectativa_ux', 'Expectativa de UX')}
        {definitionField('observacao', 'Observação', true)}
        {definitionField('fonte_rfi', 'Fonte RFI')}
        {definitionField('fonte_timeline', 'Fonte do planejamento')}
        {original && (
          <details className="oj-editor-section">
            <summary>Referência original preservada</summary>
            <dl className="oj-source">
              <dt>Funcionalidade</dt>
              <dd>{original.funcionalidade}</dd>
              <dt>Marco original</dt>
              <dd>{original.marco_produto || 'A definir'}</dd>
              <dt>Cobertura declarada</dt>
              <dd>{original.status_vendor}</dd>
              <dt>Observação</dt>
              <dd>{original.observacao}</dd>
            </dl>
          </details>
        )}
        <label className="oj-field">
          <span>Frente de trabalho</span>
          <select
            aria-label="Tarefa / objetivo da funcionalidade"
            value={record.boardId || ''}
            onChange={(event) =>
              change((draft) => {
                const next = draft.boards.find((item) => item.id === event.target.value);
                draft.featureRouting ??= {};
                const routing = (draft.featureRouting[target.id!] ??= {});
                if (next) {
                  routing.boardId = next.id;
                  routing.macroId = next.macroId;
                } else {
                  delete routing.boardId;
                  delete routing.macroId;
                }
              }, true)
            }
          >
            <option value="">A classificar</option>
            {state.boards.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="oj-field full oj-derived-release">
          <span>Marco pelas etapas vinculadas</span>
          {links.map((link) => (
            <button
              type="button"
              key={link.step.uid}
              onClick={() =>
                open({
                  type: 'step',
                  boardId: link.board.id,
                  caseId: link.item.uid,
                  id: link.step.uid,
                })
              }
            >
              <span>
                {link.board.name} · {link.item.title} · {link.step.name}
              </span>
              <Phase value={link.step.release} />
            </button>
          ))}
          <p className="oj-help" role="status">
            {featureVisibility(state, feature.id, links).text} Para mudar o marco, edite a etapa.
          </p>
        </div>
        {routedBoard && (
          <SelectRecords
            label={'Etapas vinculadas em ' + routedBoard.name}
            records={routedBoard.cases.flatMap((item: RecordData) =>
              item.steps.map((step: RecordData) => ({
                id: step.uid,
                name: item.title + ' · ' + step.name,
              })),
            )}
            selected={routedBoard.cases.flatMap((item: RecordData) =>
              item.steps
                .filter((step: RecordData) => step.featureIds?.includes(feature.id))
                .map((step: RecordData) => step.uid),
            )}
            onChange={(ids) =>
              change((draft) => {
                for (const item of draft.boards.find((b) => b.id === routedBoard.id)!.cases)
                  for (const step of item.steps)
                    step.featureIds = ids.includes(step.uid)
                      ? [...new Set([...(step.featureIds || []), feature.id])]
                      : (step.featureIds || []).filter((id: string) => id !== feature.id);
              }, true)
            }
          />
        )}
      </>
    );
  } else {
    body = (
      <>
        {(DEFINITIONS[target.type]?.fields || [])
          .filter(([key]) => !target.section || target.section === key)
          .map(([key, label, type, entries]) => field(key, label, type, entries))}
        {target.type === 'offers' && (
          <fieldset className="oj-picker">
            <legend>Elegibilidade por perfil</legend>
            {selectableProfiles(state, Object.keys(record.eligibility || {})).map(
              ({ id: profile, name }) => (
                <label className="oj-field" key={profile}>
                  <span>{name}</span>
                  <select
                    value={record.eligibility?.[profile] || 'A definir'}
                    onChange={(event) =>
                      update(
                        'eligibility',
                        { ...record.eligibility, [profile]: event.target.value },
                        true,
                      )
                    }
                  >
                    {['A definir', 'Elegível', 'Condicional', 'Não elegível'].map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                  <textarea
                    aria-label={'Condições para ' + name}
                    value={record.eligibilityNotes?.[profile] || ''}
                    placeholder="Condições ou diferenças para este perfil"
                    onChange={(event) =>
                      update('eligibilityNotes', {
                        ...record.eligibilityNotes,
                        [profile]: event.target.value,
                      })
                    }
                  />
                </label>
              ),
            )}
          </fieldset>
        )}
        {target.type === 'decisions' && (
          <label className="oj-field">
            <span>Situação da decisão</span>
            <select
              value={record.status || 'Em discussão'}
              onChange={(event) => {
                const next = event.target.value;
                if (
                  next === 'Decisão final' &&
                  (!record.owner?.trim() || !record.rationale?.trim())
                ) {
                  setLocalError(
                    'Informe o responsável e a justificativa antes de registrar uma decisão final.',
                  );
                  return;
                }
                setLocalError('');
                change((draft) => {
                  const destination = editorRecord(draft, target)!;
                  destination.status = next;
                  destination.decidedAt =
                    next === 'Decisão final' ? new Date().toISOString() : destination.decidedAt;
                }, true);
              }}
            >
              {['Em discussão', 'Em validação', 'Decisão final', 'Revogada'].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        )}
      </>
    );
  }
  if (target.anchor) {
    const labels: Record<string, string> = {
      owners: 'Responsáveis pela tarefa / objetivo',
      actor: 'Atores',
      channel: 'Canais',
      system: 'Sistemas',
      operation: 'Operação',
      capabilities: 'Capacidades',
      data: 'Dados necessários',
      support: 'Suporte ao cliente',
      objective: 'Objetivo do processo',
      status: 'Status',
      release: 'Marco desta etapa',
      profiles: 'Perfis nesta etapa',
      offer: 'Produto / serviço',
    };
    const fieldTitle =
      labels[target.section || ''] ||
      DEFINITIONS[target.type]?.fields.find(([key]) => key === target.section)?.[1] ||
      title;
    return (
      <FieldPopover
        id={fieldPanelId(target.type, target.id || target.boardId, target.section)}
        label={fieldTitle}
        anchor={target.anchor}
        onClose={close}
      >
        <form onSubmit={(event) => event.preventDefault()} className="oj-field-form">
          {body}
        </form>
        {(localError || error) && (
          <p className="oj-editor-error" role="alert">
            {localError || error}
          </p>
        )}
        <div className="oj-field-save" role="status">
          {status === 'saved'
            ? 'Todas as alterações salvas'
            : status === 'saving'
              ? 'Salvando…'
              : 'Alterações pendentes'}
        </div>
      </FieldPopover>
    );
  }
  return (
    <dialog
      ref={dialog}
      className="oj-dialog"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      aria-labelledby="editor-title"
    >
      <header>
        <div>
          <h2 id="editor-title">{title}</h2>
          <p>As alterações são salvas automaticamente.</p>
        </div>
        <button type="button" className="oj-icon" onClick={close} aria-label="Fechar editor">
          <X size={21} />
        </button>
      </header>
      <form onSubmit={(event) => event.preventDefault()} className="oj-editor-form">
        {body}
      </form>
      {(localError || error) && (
        <p className="oj-editor-error" role="alert">
          {localError || error}
        </p>
      )}
      <footer>
        {['macro', 'front', 'step', 'assignment', 'feature'].includes(target.type) && (
          <button type="button" className="btn oj-danger" onClick={() => onDelete(target)}>
            Excluir{' '}
            {target.type === 'macro'
              ? 'macroprocesso'
              : target.type === 'feature'
                ? 'funcionalidade'
                : target.type === 'front'
                  ? 'tarefa / objetivo'
                  : target.type === 'assignment'
                    ? 'vínculo'
                    : 'etapa'}
          </button>
        )}
        <span role="status">
          {status === 'saved'
            ? 'Todas as alterações salvas'
            : status === 'saving'
              ? 'Salvando…'
              : 'Alterações pendentes'}
        </span>
        <button className="btn dark" type="button" onClick={close}>
          Fechar
        </button>
      </footer>
    </dialog>
  );
}
