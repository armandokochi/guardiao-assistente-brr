# Proposta — Refino das telas de resultado (somente apresentação)

Sem mudar regras, motor, layout, schemas, banco ou autenticação. Rotas mantidas.

## Análise de planilhas (`src/routes/analise.tsx`)
- Painel de resumo por severidade (Alta, Média, Baixa) com ícone + texto + contagem; clique filtra.
- Filtro por crítica (chips com o código: 28, 60–64, C4, C7… montados a partir dos achados existentes) somado aos filtros atuais.
- Conciliação por obra (já calculada nas críticas do ROA) em tabela com a diferença destacada (cor + sinal + texto "diferença").
- Ao abrir um achado: painel lateral com valor atual, valor sugerido, regra (código + descrição), justificativa e trilha (origem, linha, coluna, autoria IA/automática, decisões anteriores).
- Decisão em massa: "Aceitar/Recusar todos deste padrão (N)" para achados pendentes com mesma regra + coluna + sugestão; diálogo de confirmação com a lista e motivo; cada achado é decidido pela mesma função atual (um registro por achado).

## Comparar com gabarito (`src/routes/comparar-gabarito.tsx`)
- Resumo no topo (geral + % por coluna ordenável, piores primeiro), filtro da lista de diferenças por coluna e texto, exportação CSV/XLSX da lista filtrada (a exportação existente é mantida).

## Entregas Aneel (`src/routes/entregas.tsx`)
- "Baixar parcial" / "Baixar final" no topo do detalhe (mesmas ações atuais, com o motivo quando bloqueado).
- Cartão por aba: processamento escolhido, passo atual (Sem arquivos → Configurada → Aprovada → Coberta/Dispensada), cobertura e botão "Continuar na Formatação".
- Justificativas agrupadas por campo e condição (aba inteira / coluna / vazio esperado).

## Processamentos (`src/routes/processamentos.tsx`)
- Linha do tempo por processamento: Arquivos (DE) → Configuração (DE × PARA) → Prévia → Críticas → Aprovação, cada etapa com data/quantidade e situação (texto + ícone), a partir dos dados que a tela já lê.

## Layout Aneel e Configuração administrativa
- Texto de efeito em cada ação ("vale para todas as entregas, inclusive as abertas"; "não apaga processamentos").
- Desabilitar aba pede confirmação com a lista das abas afetadas.

## Teste de usabilidade (T1–T5)
- Não consigo recrutar nem observar pessoas reais. Proponho: (a) gerar o roteiro e a planilha de registro (tarefa, tempo, sucesso, ajuda, problema) para vocês aplicarem com 3–5 usuários do piloto; (b) fazer eu mesmo um passe heurístico com navegador automatizado nas 5 tarefas e corrigir travas evidentes. O relatório trará essa limitação explícita — sem inventar taxas ou tempos de pessoas. Também não há dados do pacote na sessão, então T1 completo não roda até o pacote chegar.

## Testes
- Novos: resumo por severidade/filtros, agrupamento por padrão, exportação filtrada, etapas da linha do tempo, confirmação ao desabilitar aba. Testes que dependerem de textos alterados serão atualizados.

## Arquivos
- Novos: `src/lib/resultados-vista.ts`, `src/components/LinhaTempo.tsx`, `src/components/DecisaoEmMassa.tsx`, `src/test/resultados-vista.test.tsx`, `/mnt/documents/teste-usabilidade-T1-T5.xlsx` (roteiro + registro), `/mnt/documents/relatorio-usabilidade.md`.
- Alterados: `src/routes/analise.tsx`, `comparar-gabarito.tsx`, `entregas.tsx`, `processamentos.tsx`, `layout-aneel.tsx`, `configuracao-administrativa.tsx`, testes afetados, `src/lib/AGENTS.md`.
