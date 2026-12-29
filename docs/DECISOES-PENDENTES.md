# Decisões de negócio pendentes

Registro de 29/12/2026, a partir da crítica da plataforma. Nada aqui é regra aprovada. Cada item separa o que está confirmado do que falta decidir. Enquanto não houver resposta, a aplicação mantém o comportamento descrito em “Hoje”.

## 1. Capacidade ou etapa

**Situação: somente documentação. Nenhum registro foi reclassificado.** Validar com Well ou Doug.

### Como o código representa

| Conceito | Onde fica | O que carrega |
| --- | --- | --- |
| Etapa | `boards[].cases[].steps[]` | Ordem no caso de uso, objetivo, status, marco, atores, canais, operação, sistemas, dados, atendimento |
| Capacidade | `capabilities[]`, cadastro único | Nome, descrição, status, cor, ícone e responsáveis de referência |
| Vínculo | `step.capabilityIds` | Uma etapa usa várias capacidades; uma capacidade serve a várias etapas |
| Responsabilidade | `responsibilities[]` | Pessoas por capacidade em cada contexto/produto |
| Funcionalidade | `featureCatalog` e `step.featureIds` | Item do catálogo (F001…), diferente das duas anteriores |

Uma etapa tem posição na jornada e marco. Uma capacidade não tem ordem nem marco: é reutilizável.

### Definições já documentadas

O projeto não tem uma definição formal de capacidade. Há usos que apontam para a mesma leitura:

- PRD: “Quais capacidades e dados habilitam a etapa?”
- Blueprint, linha Capacidades: “O que precisa existir ou ser ativado?”
- PRD: uma capacidade declarada só vira decisão final por ação explícita.

Divergência: o cadastro inicial mistura itens de natureza diferente. “Payments Rails” e “Accounts” parecem algo que existe e é ativado. “Background check”, “ID validation”, “Formalização”, “Conciliação” e “Cobrança” também podem ser lidos como atividades com início, fim e executor, ou seja, etapas.

### Exemplo: Background check

Está cadastrado como capacidade (`cap-1`), sem descrição. O Onboarding já possui a etapa “KYC”.

| Leitura | Consequência |
| --- | --- |
| Capacidade | Habilita KYC e pode servir a outras etapas. Não aparece na sequência, não tem marco próprio e tem responsáveis por contexto. |
| Etapa | Entra na sequência, com ator, canal, sistema e marco próprios. Precisa ser repetida em cada caso de uso que a utiliza. |
| Ambas | Exige nomes distintos. Caso contrário, o mesmo trabalho aparece duas vezes, com responsáveis e cobertura separados. |

**Perguntas:** qual critério separa os dois conceitos? Background check é etapa, capacidade ou ambos?

**Impacto:** se for etapa, será preciso criar as etapas, decidir a posição em cada caso e tratar os vínculos e responsáveis da capacidade. Se for capacidade, basta completar a descrição do cadastro.

## 2. Tipos de conta

**Situação: somente documentação. Nenhuma regra foi implementada.**

| Tipo | Confirmado no material do projeto | Pendente |
| --- | --- | --- |
| Offshore | “Private Offshore” existe como perfil de cliente. Não há um tipo de conta com esse nome | Se Offshore é um tipo de conta, quais contas existentes entram e como convivem com as novas |
| De Novo | Checking Account e Savings Account aparecem como produtos novos em Day-1 | Se a abertura é automática, oferecida ou solicitada |
| Avenue | “Avenue Accounts Integration” em Release D, com F045 e F084. É uma integração, não uma conta nova | Escopo da integração: visualização, operação ou abertura |
| Miami | Nenhuma menção no repositório | O que designa: praça, entidade, tipo de conta ou sistema |
| Zurich | Nenhuma menção no repositório | Se entra no escopo e com qual papel |

Pontos já abertos no próprio material:

- “Abertura obrigatória ou opcional — A conta banking será criada automaticamente, oferecida ou solicitada?” segue como dúvida aberta na CSD.
- Private Onshore registra a necessidade de “Abrir banking sem exigir necessariamente uma conta de investimentos”. É uma necessidade, não uma regra.
- “Escopo de integração Avenue” segue aberto na CSD.

**Perguntas:** quais tipos existem? Quem pode ter cada um? Uma conta depende de outra? A abertura é automática? Zurich faz parte?

**Impacto:** as respostas definem se é necessário um cadastro de tipos de conta, elegibilidade por perfil, etapas diferentes no Onboarding e novas integrações.

## 3. Etapa com dois atores

**Hoje:** uma etapa aceita vários atores, cada um com seus canais. Dividir a etapa ou tratá-la como caso de uso é uma hipótese do quadro.

**Pergunta:** quando dois atores atuam, a etapa deve ser dividida, virar caso de uso ou permanecer única?

**Impacto:** dividir exige escolher, registro a registro, qual parte fica com sistemas, dados, funcionalidades e marco. Manter não exige mudança.

## 4. Legal D-1 na timeline

**Hoje:** o PRD (RF46) já trata os nomes legados como equivalentes a Day-1. “Legal Day One” e “Legal D-1” continuam na coluna Day-1, e nenhum item é omitido.

**Proposta implementada, a validar:** a etapa mostra a marca “Legal D-1”, e o marcador informa a quantidade, como em “2 etapas · 1 Legal D-1”.

**Pergunta:** basta a marca dentro de Day-1 ou Legal D-1 deve ter coluna própria? O “Conceito do Legal Day One” também segue aberto na CSD.

**Impacto:** uma coluna própria altera a lista de marcos, filtros, cores, cadastro da etapa e exportações.

## 5. Apresentação dos perfis

**Hoje:** Perfis é um cadastro, e “Perfis aplicáveis” o consulta em lista de seleção múltipla. O quadro pede para “separar desse formato”, sem definir o novo formato.

**Pergunta:** qual apresentação substitui a lista? Há agrupamento? US Person pode se sobrepor aos demais, conforme o PRD.

**Impacto:** muda a tela. Um agrupamento também exigiria um campo novo no cadastro.

## 6. Atendimento na etapa e suporte transversal

**Hoje:** o suporte fica em Contexto / Produto (`board.contextSupport`) e usa os cadastros de canais e áreas operacionais. O campo Atendimento da etapa foi mantido e continua contando na cobertura. Nenhum texto ou ator foi convertido.

**Registros a revisar na base inicial:** etapa “Suporte e disputas” (Cartão de crédito), F034, F075, F076, F083 e o item de CSD “Atendimento e disputas”. A base inicial não tem atores cadastrados. Para os demais dados, a edição do suporte lista os textos de atendimento das etapas daquele contexto.

**Pergunta:** o campo Atendimento da etapa deve continuar existindo? Suporte deve contar na cobertura?

**Impacto:** retirar o campo muda a cobertura de oito para sete verificações e exige destino para os textos existentes.

## 7. Marco na etapa: exceções

**Hoje:** a etapa é a única origem do marco. Uma funcionalidade ligada a várias etapas mostra todos os marcos dessas etapas. O marco original do catálogo permanece como referência de leitura e não preenche etapas.

O marco antes definido na funcionalidade é levado à etapa somente se ela não tiver marco e todas as funcionalidades vinculadas indicarem o mesmo valor. Os demais casos ficam em Cadastros e responsáveis › Funcionalidades, em “marcos anteriores a revisar”. Todos os valores anteriores permanecem em `featureReleaseArchive`.

**Perguntas:** qual marco vale em cada conflito listado? Uma funcionalidade em várias etapas é entregue no primeiro marco ou evolui em cada um?

**Impacto:** a primeira resposta define o marco das etapas listadas. A segunda pode exigir um marco principal ou uma descrição por entrega.
