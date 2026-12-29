# Estado do Offshore Journey

Atualizado em 29 de dezembro de 2026. Implementação autorizada pelo usuário após a definição da stack e a decisão de seguir sem Docker.

## Primeira versão funcional

A aplicação foi reconstruída em componentes React sobre Next.js e TypeScript. O PostgreSQL persiste macroprocessos e frentes com relações próprias e mantém os detalhes da frente em JSONB. Prisma gerencia o esquema e as migrações.

| Requisito | Resultado |
| --- | --- |
| Execução sem Docker | Node.js diretamente, com PostgreSQL do ambiente ou auxiliar nativo para desenvolvimento |
| Senha compartilhada | Tela com somente senha; proteção de páginas, APIs, importação e exportações |
| Macroprocessos dos cards pretos | Criação, edição de nome e status, reordenação, inclusão de frentes e exclusão com confirmação |
| Salvamento automático | Campos e operações persistidos sem botão Salvar; estado de gravação e novas tentativas |
| Exportação | JSON completo, CSV e HTML independente para consulta |
| Continuidade | Importação atômica e preservação de migrações e registros históricos no JSON |
| Jornadas | Casos e etapas com atores, canais, operação, sistemas, capacidades, dados e funcionalidades |
| Governança | Oferta, elegibilidade, AS-IS, CSD, decisões com histórico e ações |
| Cadastros | Pessoas com foto; operações com bandeiras; atores, canais, áreas, sistemas e capacidades com cor e ícone editáveis; vínculos de responsabilidade |
| Fidelidade visual | Timeline horizontal dos casos de uso e paleta original dos horizontes |
| Concorrência | Comparação de valores anteriores, transações e aviso de conflito |
| Entrega ao time tech | Pacote de código e migrações, configuração e instruções de hospedagem |

Os itens “Configurar workshop” e “Registros preservados” foram removidos da navegação conforme solicitado. Metadados e históricos já existentes continuam nas exportações JSON.

O HTML original permanece inalterado. O código está no repositório privado [jraugustos/journeyoffshore](https://github.com/jraugustos/journeyoffshore), no branch `main`. A aplicação está publicada em [journeyoffshore.vercel.app](https://journeyoffshore.vercel.app).

## Publicação no GitHub e na Vercel

A criação do repositório e a publicação na Vercel foram autorizadas pelo usuário, com o nome `journeyoffshore`. O repositório privado já contém o código funcional, as migrações e a documentação, sem credenciais ou banco local.

Foram adicionados `vercel.json`, exclusões de arquivos locais, Node.js 22 e o comando `vercel-build`, que aplica as migrações antes da compilação. A conexão direta opcional `DIRECT_DATABASE_URL` permite usar um pooler na aplicação e uma conexão direta nas migrações.

A conexão Vercel está ativa. O projeto [journeyoffshore](https://vercel.com/juniors-projects-7bbe2e04/journeyoffshore), na conta Junior's projects, foi criado e ligado ao repositório. Node.js 22, o domínio `journeyoffshore.vercel.app` e as variáveis privadas de senha, sessão e origem de produção foram configurados. A senha compartilhada foi mantida; o segredo de sessão da produção é próprio desse ambiente.

O usuário escolheu Prisma Postgres no plano gratuito e confirmou o aceite dos termos. O banco `journeyoffshore` foi criado em Washington, D.C. (`iad1`) e conectado exclusivamente ao ambiente de produção. As variáveis da integração foram criadas como sensíveis. A aplicação usa a conexão com pool e as migrações mantêm a conexão direta.

O plano Free apresentado pela instalação da Vercel informa 100 mil operações mensais, 2 GB e até 50 bancos, sem custo. Esse limite de operações difere dos 200 mil anunciados pela documentação pública do Prisma; o limite apresentado na contratação foi registrado como referência conservadora.

O deploy de produção foi concluído. O trabalho local na revisão 47 foi transferido para a nova base, preservando o conteúdo dos 4 macroprocessos e 8 frentes e seus registros. A data de atualização é renovada normalmente pela importação. Saúde do banco, bloqueio sem senha, cookie seguro, persistência entre sessões, exportações JSON/HTML/CSV, proteção de origem e encerramento de acesso foram verificados em produção. A comparação dos dados confirmou a preservação do conteúdo e do banco local. Evidência: [verificação de produção](tests/application-evidence/production.json).

## Validação

Consultar [VALIDACAO.md](VALIDACAO.md) para os testes executados, evidências e limites. A aplicação foi verificada com PostgreSQL local e uma versão de produção do Next.js.

## Limites desta versão

- Detalhes de casos, etapas, decisões e demais registros aninhados usam JSONB no conteúdo da frente; a normalização dessas entidades em mais tabelas pode evoluir depois.
- Edições de listas aninhadas da mesma frente podem exigir revisão de conflito mesmo quando são itens diferentes.
- Atualizações de outras sessões aparecem ao retornar à janela ou recarregar. Não há edição colaborativa em tempo real.
- Mudanças ainda não confirmadas pelo banco permanecem somente na memória da página, com aviso e opção de backup pendente.
- HTML exportado é para consulta; a edição ocorre na aplicação ou após restaurar o JSON.
- Contas individuais e identificação pessoal da autoria continuam fora do escopo da senha compartilhada.

## Próximos passos de implantação

A publicação inicial na Vercel está concluída. O uso da equipe deve ocorrer pela URL de produção; a cópia local permanece independente. Para outros provedores, o time tech pode seguir [IMPLANTACAO.md](docs/IMPLANTACAO.md).

## Revisão das abas e responsabilidades

As abas das frentes recuperam a organização do HTML: oferta na sequência solicitada, AS-IS em etapas ordenáveis, CSD em colunas com tabela de dúvidas e decisões. Cards de funcionalidades possuem borda discreta. Seletores mostram chips ativos e permitem cadastro rápido com vínculo imediato.

Responsáveis pertencem ao contexto/produto. Uma capacidade pode ter responsáveis de referência e atribuições específicas em cada contexto. Atribuições antigas em macroprocessos permanecem nos dados, sem herança automática para novos contextos.

A exclusão de macroprocessos, contextos e etapas informa o impacto e preserva o conteúdo removido no JSON. A limpeza de vínculos evita referências órfãs; o catálogo de funcionalidades permanece disponível.

## Seleção compacta e edição por campo

Responsáveis e demais vínculos usam um campo com lista pesquisável e seleção múltipla. Clicar nas células do blueprint abre somente atores, canais, operação, sistemas, capacidades ou dados, junto ao campo. Objetivo, status, marco e os textos da oferta também possuem edição individual. O editor completo permanece disponível nas ações explícitas de edição e no nome da etapa.

Os seletores de responsáveis e caso de uso do blueprint agora compartilham a aparência discreta do antigo campo de caso de uso. A lista de casos também utiliza o popup comum com busca; a escolha única fecha a lista e atualiza as etapas.

## Revisão de consistência com agentes do Second Brain

ST05, ST09 e ST10 revisaram código e padrões do projeto. Foram corrigidos recuo do contexto/produto, dimensões das ações da toolbar, filtros de CSD/catálogo, seletor de caso na barra da frente, estados acessíveis, busca móvel e rótulos. A escolha de capacidade agora precede a gravação e reutiliza vínculos existentes; a exclusão do vínculo está disponível também na frente e no editor. Evidências e limites: [revisão de consistência](docs/REVISAO-CONSISTENCIA.md).

## Refinamento do header e formulários

Header atualizado para “DeNovo Banco · Mapeamento”, controle da navegação ao lado de Workspace na sidebar e como primeiro ícone quando recolhida e exportação por ícone. A ação de importar JSON saiu da interface. Ícones substituem ações de edição nos cadastros; formulários têm títulos completos, metadados em pares e avisos completos. Espaçamento de 6 px aplicado aos cards no catálogo e no blueprint.

## Rotação e verificação de segurança — 02/11/2026

Senha de acesso alterada em produção e na configuração local, sem registrar seu valor neste repositório. Sessões anteriores invalidadas, senha antiga recusada e conteúdo preservado. A varredura não encontrou credenciais reais nos arquivos versionados, histórico e artefatos examinados. Uma anotação local com a senha anterior foi sanitizada e uma cópia temporária da conexão do banco foi removida. O limitador global de tentativas permanece como achado de disponibilidade. Escopo, evidências e limites: [SEGURANCA.md](docs/SEGURANCA.md).

## Estrutura personalizável da blueprint — 02/11/2026

Macroprocessos, contextos/produtos e etapas podem ser inseridos pelas próprias divisórias, na visão geral e nas frentes. O contexto possui edição explícita por lápis, posição dentro do macroprocesso e transferência para outro macroprocesso, preservando casos, responsabilidades e vínculos das funcionalidades. Nas divisas compartilhadas, um único controle oferece os dois destinos possíveis. Inserções revelam o novo registro ao limpar os filtros; a ordem usa IDs reais da coleção completa. Salvamento automático e exclusões com confirmação continuam disponíveis. A grafia adotada é “macroprocesso”.

Build de produção, 24 testes de regras e 8 cenários de navegador passaram em base isolada, com conferência visual em desktop e celular. [Evidências](tests/application-evidence/structure/results.json).

## Catálogo e timeline aprofundada — 02/11/2026

Responsáveis aparecem dentro do card da capacidade. O catálogo permite adicionar e editar funcionalidades, com código automático estável, referência original preservada e salvamento no banco. Também é possível cadastrar e vincular funcionalidades dentro da etapa. JSON, CSV e HTML incluem o catálogo de trabalho.

Launch Timeline possui Timeline Planejada, com a referência original, e Timeline Aprofundada, derivada da blueprint: macroprocesso → contexto/produto → uma linha por caso de uso, incluindo alternativas. As etapas determinam os marcadores; a expansão mostra etapas e funcionalidades. Casos sem etapas e etapas sem marco aparecem em A definir. Alterações de marco se refletem automaticamente.

## CRUD completo de funcionalidades — 02/11/2026

Exclusão disponível no rodapé do editor, para funcionalidades originais e novas, com confirmação do impacto. Remove vínculos em todos os casos e a classificação; mantém conteúdo e vínculos históricos no JSON e não reutiliza códigos. Referências excluídas da Timeline Planejada ficam somente para consulta, evitando abrir um editor inexistente. Build e 29 testes de regras passaram; a suíte de navegador inclui cancelamento e exclusão persistente.

## Ajustes da crítica da plataforma — 29/12/2026

Guia de preenchimento em passos, Dados em nível macro, suporte no contexto/produto, cadastro de perfis, funcionalidades dentro de Cadastros e responsáveis, marco definido somente na etapa e identificação de Legal D-1. Funcionalidades sem etapa aparecem na Timeline com o motivo de estarem fora dos marcos.

Marcos anteriores das funcionalidades são levados à etapa quando não há conflito; os demais ficam listados para revisão. As alterações ainda dependem de revisão e publicação. Dados de produção não foram consultados. Pontos sem definição: [decisões pendentes](docs/DECISOES-PENDENTES.md).

## Timeline única — 29/12/2026

“Launch Timeline” passou a se chamar “Timeline”. A Timeline Planejada e o seletor de visões foram removidos; permanece somente a visão derivada da blueprint, antes chamada Timeline Aprofundada. Nenhum dado salvo foi alterado. A referência original (marcos planejados por produto, preparação e inventário) deixou de aparecer na aplicação e continua em `src/data/launch.json` e no HTML original.

## Perfis por etapa — 29/12/2026

Cada etapa indica, por perfil, “Atende”, “Não usa” ou “Sem marcação”. Ao filtrar a blueprint por um perfil, as etapas “Não usa” saem do percurso e a contagem informa quantas saíram e quantas ainda não têm marcação. Etapas existentes ficam sem marcação e continuam visíveis. O caso de uso escolhido é mantido se atender ao perfil; caso contrário, aparece o caso padrão. A exportação HTML inclui as marcações.

## Tarefa / objetivo e linha Produto / serviço — 29/12/2026

O nível antes chamado contexto / produto passou a se chamar tarefa / objetivo em toda a interface. Os nomes já cadastrados não mudaram.

O blueprint tem uma linha Produto / serviço acima das etapas. Uma faixa abrange uma ou mais etapas vizinhas e usa os registros de Produtos e serviços de Oferta e recorte. Nenhuma etapa existente foi preenchida. Reordenar etapas pode dividir a faixa, sem perder o vínculo; com filtros, a faixa cobre as etapas visíveis.
