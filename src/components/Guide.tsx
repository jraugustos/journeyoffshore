'use client';
import { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, X } from 'lucide-react';
import { LANES } from './Blueprint';

const lane = (key: string) => LANES.find(([id]) => id === key)!;
const lanes = (...keys: string[]) => keys.map((key) => [lane(key)[1], lane(key)[2]]);

// Same guidance the screens already gave, split into steps. It never reads or writes the project.
export const GUIDE_STEPS: { title: string; text: string; items?: string[][] }[] = [
  {
    title: 'Monte a estrutura',
    text: 'Use o + nas divisórias para inserir macroprocessos, tarefas/objetivos e etapas na posição desejada. A visão geral e as frentes mostram os mesmos registros.',
  },
  {
    title: 'Defina a tarefa / objetivo e os produtos',
    text: 'O lápis da tarefa / objetivo permite editar nome, posição, macroprocesso e responsáveis. Na mesma área cinza, ligue Suporte para informar por onde o cliente consegue ajuda em qualquer etapa. Na linha Produto / serviço, escolha o produto e marque as etapas que ele abrange. São os mesmos registros de Oferta e recorte.',
  },
  {
    title: 'Escolha o caso de uso',
    text: 'O caso padrão é a referência comum da frente. Crie casos específicos para fluxos diferentes e marque os perfis aplicáveis. Em cada etapa, indique quais perfis ela atende e quais não a usam; o filtro Perfil mostra o percurso de cada um. Os perfis são mantidos em Cadastros e responsáveis.',
  },
  {
    title: 'Diga quem faz e por onde',
    text: 'Clique em uma célula para preencher. Uma etapa pode ter mais de um ator e mais de um canal.',
    items: lanes('actor', 'channel'),
  },
  {
    title: 'Descreva o que sustenta a etapa',
    text: 'Associe os registros já cadastrados ou cadastre novos sem sair da célula.',
    items: lanes('operation', 'system', 'capabilities'),
  },
  {
    title: 'Informe os dados em nível macro',
    text: 'Pense em fontes ou conjuntos de dados, como “Cadastro do cliente” ou “Histórico de transações”. Não é preciso listar atributos individuais, como Nome e CPF.',
    items: lanes('data'),
  },
  {
    title: 'Marque o lançamento e as funcionalidades',
    text: 'O marco (Day-1 ou release) é definido na etapa. As funcionalidades vinculadas herdam esse marco e aparecem na Timeline. Todas as alterações são salvas automaticamente.',
  },
];

export function GuideEntry({ open }: { open: () => void }) {
  return (
    <div className="oj-guide-entry">
      <BookOpen size={20} aria-hidden="true" />
      <div>
        <strong>Como preencher o blueprint</strong>
        <span>Guia opcional em {GUIDE_STEPS.length} passos. Consulte quando quiser.</span>
      </div>
      <button type="button" className="btn dark" aria-haspopup="dialog" onClick={open}>
        Abrir guia
      </button>
    </div>
  );
}

export default function Guide({
  step,
  setStep,
  close,
}: {
  step: number;
  setStep: (step: number) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => heading.current?.focus(), [step]);
  const current = GUIDE_STEPS[step];
  const last = step === GUIDE_STEPS.length - 1;
  return (
    <dialog
      ref={dialog}
      className="oj-dialog oj-guide"
      aria-labelledby="guide-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header>
        <div>
          <p>
            Passo {step + 1} de {GUIDE_STEPS.length}
          </p>
          <h2 id="guide-title" ref={heading} tabIndex={-1}>
            {current.title}
          </h2>
        </div>
        <button type="button" className="oj-icon" aria-label="Sair do guia" onClick={close}>
          <X size={21} />
        </button>
      </header>
      <nav className="oj-guide-progress" aria-label="Passos do guia">
        {GUIDE_STEPS.map((item, index) => (
          <button
            type="button"
            key={item.title}
            className={index <= step ? 'is-done' : ''}
            aria-label={`Passo ${index + 1}: ${item.title}`}
            aria-current={index === step ? 'step' : undefined}
            onClick={() => setStep(index)}
          />
        ))}
      </nav>
      <div className="oj-guide-body">
        <p>{current.text}</p>
        {current.items && (
          <dl>
            {current.items.map(([label, description]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{description}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <footer>
        <button
          type="button"
          className="btn"
          disabled={step === 0}
          onClick={() => setStep(step - 1)}
        >
          <ArrowLeft size={15} /> Voltar
        </button>
        <button
          type="button"
          className="btn dark"
          onClick={() => {
            if (last) {
              setStep(0);
              close();
            } else setStep(step + 1);
          }}
        >
          {last ? (
            'Concluir'
          ) : (
            <>
              Avançar <ArrowRight size={15} />
            </>
          )}
        </button>
      </footer>
    </dialog>
  );
}
