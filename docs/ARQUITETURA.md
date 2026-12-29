# Arquitetura do Offshore Journey

Aplicação web em Next.js 16, React 19 e TypeScript, com PostgreSQL e Prisma ORM 7. A execução usa Node.js diretamente. O visual do HTML aprovado foi preservado no CSS, e as telas foram reconstruídas em componentes React.

## Organização

| Caminho | Responsabilidade |
| --- | --- |
| `src/app` | Páginas, metadados, estilos complementares e rotas HTTP |
| `src/components` | Workspace, blueprint, editores, acesso e salvamento automático |
| `src/lib/domain.ts` | Tipos, validação, cobertura, cópias e importações |
| `src/lib/changes.ts` | Diferenças por campo, combinação de alterações e conflitos |
| `src/lib/exports.ts` | Exportações CSV e HTML de consulta |
| `src/server` | Configuração privada, sessões, banco e persistência |
| `src/data` | Base inicial e referências funcionais recebidas |
| `prisma` | Modelo e migrações SQL do banco |
| `scripts` | Configuração, execução e preparação do pacote |

Os arquivos JavaScript antigos e o HTML original continuam preservados como referência. A aplicação hospedada usa os componentes React. Os arquivos de referência na raiz não são servidos pelo Next.js.

## Persistência

| Tabela | Conteúdo |
| --- | --- |
| `Workspace` | Dados da sessão de workshop, revisão e metadados |
| `MacroProcess` | Identificador, nome, status, responsáveis e posição dos macroprocessos |
| `WorkFront` | Identificador, macroprocesso, nome, posição e conteúdo da frente |
| `AccessSession` | Hash do token, validade e versão da configuração de acesso |
| `LoginAttempt` | Contagem e bloqueio temporário de tentativas incorretas |

Macroprocessos e frentes possuem relações e índices próprios. Casos, etapas, ofertas, decisões e ações ficam em JSONB no conteúdo da frente nesta primeira entrega. Essa organização preserva os campos e arquivos de migração do HTML sem impor perda de informações. Cadastros e outros conteúdos transversais ficam nos metadados do workspace. O esquema é validado no servidor antes da gravação.

Renomear ou reordenar um macroprocesso mantém seu ID e seus vínculos. A movimentação de uma frente atualiza seu macroprocesso e o contexto dos casos. Os agrupamentos são dados do banco e não uma lista fixa no código.

## Senha compartilhada

Há uma senha para o projeto inteiro. Não há cadastro de usuário ou e-mail. A senha é validada no servidor com Argon2id; um token aleatório de sessão é colocado em cookie HttpOnly e SameSite Strict. No banco permanece somente o hash do token.

As páginas e rotas de dados verificam a sessão. A senha e o segredo ficam em variáveis de ambiente ou em arquivo de configuração privado fora do projeto. Alterar a senha ou o segredo invalida as sessões anteriores. A duração padrão é de 12 horas e pode ser configurada.

Em hospedagem, `APP_URL` deve usar HTTPS. HTTP é aceito apenas para localhost. Rotas de alteração verificam a origem da solicitação. Dez tentativas incorretas em uma janela de dez minutos provocam bloqueio de dois minutos para a senha do projeto.

## Salvamento automático e conflitos

Textos são enviados após 700 ms sem digitação. Seleções, vínculos, criação de registros e reordenação são enviados imediatamente. O indicador “Todas as alterações salvas” só aparece após confirmação do banco.

O cliente mantém uma referência da última versão confirmada e envia diferenças. O servidor confere o valor anterior de cada campo, valida o resultado e grava dentro de uma transação. A revisão do workspace impede que gravações concorrentes substituam uma à outra. A leitura usa um snapshot consistente do banco.

Edições de campos distintos podem ser combinadas. Listas aninhadas, como os casos de uma mesma frente, são tratadas como uma unidade de conflito nesta versão. Se a mesma unidade mudou em outra sessão, a alteração é recusada e o usuário pode baixar sua cópia pendente antes de recarregar a versão do servidor.

Falhas de rede mantêm as mudanças na memória da página e provocam novas tentativas. Fechar a página com alterações pendentes gera aviso do navegador. Não há garantia de recuperação dessas alterações após fechar o navegador; o JSON pendente permite guardá-las antes disso. O projeto confirmado permanece no PostgreSQL.

Ao retornar à janela, a aplicação atualiza os dados quando não há alterações locais pendentes. Não há colaboração em tempo real ou indicação de cursores de outros participantes nesta entrega.

## Importações e exportações

JSON completo preserva a sessão, os históricos e os arquivos internos de migração. Importar exige sessão liberada e revisão atual; erros ou concorrência não substituem parcialmente a base. Schemas 1, 2 e 3 têm migração com preservação do original. Schema 4 mantém os registros existentes, sem a antiga limpeza destrutiva.

CSV oferece casos, CSD, decisões, ações, acompanhamento e funcionalidades. Campos com aparência de fórmula recebem proteção. HTML é uma cópia independente de consulta com os dados completos para download em JSON; a edição continua no aplicativo. O CSV de funcionalidades inclui o marco e as etapas vinculadas. Arquivos exportados são cópias independentes do controle de acesso do servidor.

## Evolução

Contas individuais, permissões por papel, sincronização em tempo real e normalização das demais entidades em tabelas próprias podem ser adicionadas quando necessárias. Essas capacidades não são pressupostos para operar a primeira versão.

A ação de importar JSON foi removida da interface conforme a revisão do header. O endpoint existente continua disponível para restaurações e migrações controladas, com autenticação, validação e controle de revisão. A exportação permanece disponível no menu por ícone.

## Catálogo de trabalho e roadmap derivado

`featureCatalog` é opcional nos metadados JSONB do workspace. Antes da primeira criação/edição, usa-se o catálogo de referência; na primeira alteração, uma cópia completa passa a ser persistida no banco e incluída no backup JSON. IDs estáveis preservam os vínculos de etapas. CSV e HTML usam o catálogo de trabalho. O catálogo original continua separado, como referência. Não há migração SQL para esta evolução. O controle de conflito do catálogo é conservador e considera a lista completa, evitando sobrescrever uma edição concorrente.

A Timeline é calculada em leitura, sem segunda cópia de planejamento: macroprocessos e contextos na ordem da blueprint, uma linha por caso de uso, marcadores derivados de `steps.release`, incluindo o agrupamento A definir. Os vínculos funcionais vêm das mesmas etapas.

## Vínculos e origem do marco

Os campos abaixo ficam no JSONB existente e não exigem migração SQL.

| Campo | Conteúdo |
| --- | --- |
| `profiles[]` | Cadastro de perfis. Os quatro perfis anteriores usam o próprio nome como ID, o que mantém as seleções já gravadas. |
| `step.profileUse` | Marcação opcional por perfil na etapa: `Atende` ou `Não usa`. Sem marcação, a etapa segue o caso de uso e continua visível. O filtro de perfil oculta somente as etapas `Não usa`. |
| `step.offerId` | Produto / serviço da etapa: um `uid` de `board.offers[]`, os mesmos registros de Oferta e recorte. Etapas vizinhas com o mesmo valor formam uma faixa no blueprint; a faixa é calculada na leitura. Sem valor, a etapa aparece como a definir. Excluir o produto retira o vínculo e mantém as etapas. |
| `step.actorChannels[]` | Associações antigas entre ator e canal. Ficam guardadas, sem uso na interface. |
| `step.support` | Textos antigos da linha Atendimento. Ficam guardados e aparecem para consulta nas definições de suporte da tarefa / objetivo. |
| `board.contextSupport` | Suporte ao cliente na tarefa/objetivo: canais, áreas operacionais, orientação e `enabled` (ligado ou desligado). Desligar não apaga o conteúdo. |
| `featureReleaseArchive[]` | Marco que estava na funcionalidade, com justificativa e situação da revisão. |

`step.release` é a única origem do marco. A funcionalidade mostra os marcos das etapas vinculadas. Funcionalidades classificadas em um contexto, mas sem etapa, aparecem na Timeline fora dos marcos, com o motivo. `src/data/launch.json` guarda o planejamento original por produto somente como referência: a aplicação não o carrega nem o exibe.

A normalização de perfis e marcos (`src/lib/profiles.ts` e `src/lib/releases.ts`) ocorre na leitura e na importação. Ela pode ser repetida sem efeito adicional e é gravada na próxima alteração confirmada.
