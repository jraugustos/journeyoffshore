'use client';
import { useState } from 'react';
import { ArrowUpRight, Download, Plus } from 'lucide-react';
import { RELEASES, type RecordData, type WorkspaceData } from '@/lib/domain';
import { canonicalPhase } from '@/lib/presentation';
import { featureLinks, featureVisibility, linkPhases, pendingReleases } from '@/lib/releases';
import type { EditorTarget } from './Editor';
import { Phase, PhaseLegend } from './Visuals';

export type CatalogFilters = { query: string; macro: string; release: string; origin: string };
export const EMPTY_FILTERS: CatalogFilters = {
  query: '',
  macro: 'all',
  release: 'all',
  origin: 'all',
};

export default function FeatureCatalog({
  state,
  matrix,
  filters,
  setFilters,
  add,
  edit,
  exportCsv,
  resolve,
}: {
  state: WorkspaceData;
  matrix: RecordData;
  filters: CatalogFilters;
  setFilters: (filters: CatalogFilters) => void;
  add: () => void;
  edit: (target: EditorTarget) => void;
  exportCsv: () => void;
  resolve: (index: number) => void;
}) {
  const [showPending, setShowPending] = useState(true);
  const set = (key: keyof CatalogFilters, value: string) =>
    setFilters({ ...filters, [key]: value });
  const links = featureLinks(state);
  const pending = pendingReleases(state, matrix);
  const filtered = matrix.items.filter((item: RecordData) => {
    const own = links.get(item.id) || [];
    const phases = linkPhases(own);
    return (
      (!filters.query ||
        [item.id, item.funcionalidade, item.rfi_ids]
          .join(' ')
          .toLocaleLowerCase()
          .includes(filters.query.toLocaleLowerCase())) &&
      (filters.macro === 'all' ||
        state.featureRouting?.[item.id]?.macroId === filters.macro ||
        own.some((link) => link.board.macroId === filters.macro)) &&
      (filters.release === 'all' ||
        (filters.release === 'none' ? !phases.some(Boolean) : phases.includes(filters.release))) &&
      (filters.origin === 'all' || canonicalPhase(item.marco_produto) === filters.origin)
    );
  });
  const active = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);
  return (
    <>
      <div className="oj-section-heading">
        <h2>Funcionalidades</h2>
        <div className="oj-row-actions">
          <button className="btn" onClick={exportCsv}>
            <Download size={15} />
            Exportar CSV
          </button>
          <button className="btn dark" onClick={add}>
            <Plus size={15} /> Adicionar funcionalidade
          </button>
        </div>
      </div>
      <div className="oj-section-heading">
        <label className="oj-search">
          Buscar por nome, ID ou RFI
          <input
            type="search"
            value={filters.query}
            onChange={(event) => set('query', event.target.value)}
            placeholder="Ex.: F001 ou abertura"
          />
        </label>
        <label className="oj-search">
          Macroprocesso
          <select value={filters.macro} onChange={(event) => set('macro', event.target.value)}>
            <option value="all">Todos</option>
            {state.macros.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="oj-search">
          Marco da etapa
          <select
            aria-label="Marco da etapa das funcionalidades"
            value={filters.release}
            onChange={(event) => set('release', event.target.value)}
          >
            <option value="all">Todos os marcos</option>
            {RELEASES.map((value) => (
              <option key={value}>{value}</option>
            ))}
            <option value="none">Sem marco pela etapa</option>
          </select>
        </label>
        <label className="oj-search">
          Marco original
          <select
            aria-label="Marco original das funcionalidades"
            value={filters.origin}
            onChange={(event) => set('origin', event.target.value)}
          >
            <option value="all">Todas as referências</option>
            {RELEASES.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      </div>
      {pending.length > 0 && (
        <section className="oj-pending" aria-label="Marcos anteriores a revisar">
          <div className="oj-section-heading">
            <div>
              <h3>
                {pending.length}{' '}
                {pending.length === 1 ? 'marco anterior a revisar' : 'marcos anteriores a revisar'}
              </h3>
              <p>
                O marco agora é definido na etapa. Estes valores estavam na funcionalidade e não
                puderam ser levados à etapa sem escolha. Nada foi descartado.
              </p>
            </div>
            <button
              className="btn tiny"
              aria-expanded={showPending}
              onClick={() => setShowPending(!showPending)}
            >
              {showPending ? 'Recolher' : 'Mostrar'}
            </button>
          </div>
          {showPending &&
            pending.map((row) => (
              <div className="oj-simple-row" key={row.index}>
                <div>
                  <strong>
                    {row.featureId} ·{' '}
                    {
                      matrix.items.find((item: RecordData) => item.id === row.featureId)
                        ?.funcionalidade
                    }
                  </strong>
                  <small>
                    Valor anterior: {row.release}. {row.reason}
                    {row.releaseReason && ' Justificativa registrada: ' + row.releaseReason}
                  </small>
                  <div className="oj-row-actions">
                    {row.links.map((link) => (
                      <button
                        className="btn tiny"
                        key={link.step.uid}
                        onClick={() =>
                          edit({
                            type: 'step',
                            boardId: link.board.id,
                            caseId: link.item.uid,
                            id: link.step.uid,
                          })
                        }
                      >
                        {link.board.name} › {link.step.name}: {link.step.release || 'sem marco'}
                      </button>
                    ))}
                    {!row.links.length && (
                      <button
                        className="btn tiny"
                        onClick={() => edit({ type: 'feature', id: row.featureId })}
                      >
                        Vincular a uma etapa
                      </button>
                    )}
                  </div>
                </div>
                <button className="btn tiny" onClick={() => resolve(row.index)}>
                  Marcar como revisado
                </button>
              </div>
            ))}
        </section>
      )}
      <p className="oj-context">
        {filtered.length} de {matrix.items.length} funcionalidades. O marco vem das etapas
        vinculadas; sem etapa, a funcionalidade fica fora dos marcos da timeline. As referências
        originais permanecem preservadas.
      </p>
      <PhaseLegend />
      {!filtered.length && (
        <div className="oj-empty-panel">
          <p>Nenhuma funcionalidade atende aos filtros.</p>
          {active && (
            <button className="btn" onClick={() => setFilters(EMPTY_FILTERS)}>
              Limpar filtros
            </button>
          )}
        </div>
      )}
      <div className="bp-catalog-list">
        {filtered.map((item: RecordData) => {
          const own = links.get(item.id) || [];
          const visibility = featureVisibility(state, item.id, own);
          return (
            <button
              className="bp-catalog-row"
              key={item.id}
              onClick={() => edit({ type: 'feature', id: item.id })}
            >
              <span className="bp-fid">{item.id}</span>
              <div className="bp-catalog-body">
                <small>
                  {state.boards.find(
                    (front) => front.id === state.featureRouting?.[item.id]?.boardId,
                  )?.name || item.jornada}
                </small>
                <h3>{item.funcionalidade}</h3>
                <p>{[item.publico, item.status_vendor].filter(Boolean).join(' · ')}</p>
                <span className="oj-feature-phases">
                  {linkPhases(own).map((phase) => (
                    <Phase key={phase || 'none'} value={phase} />
                  ))}
                  {item.marco_produto && <small>Marco original: {item.marco_produto}</small>}
                </span>
                {!own.length && <small className="oj-visibility">{visibility.text}</small>}
              </div>
              <ArrowUpRight size={20} />
            </button>
          );
        })}
      </div>
    </>
  );
}
