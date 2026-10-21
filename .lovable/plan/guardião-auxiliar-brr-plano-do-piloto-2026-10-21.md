# Guardião Auxiliar BRR — Plano do Piloto

## Contexto (da apresentação e da reunião)
- O Guardião Informações BRR valida extrações contábeis (ODI, Obras em Curso, Incremental 6º Ciclo, AIS) de 9 distribuidoras, no modelo Aneel, para os laudos da área Regulatória.
- Existem cerca de 38 a 40 relatórios que **não passam pelo Guardião** e consomem muito HH.
- Combinado na reunião: começar com um **piloto em uma etapa do processo**, medir o ganho e depois expandir.

## O que será construído
1. **Painel inicial**: visão das rotinas, das distribuidoras e dos últimos arquivos analisados.
2. **Análise de planilhas**: envio de Excel/CSV (ODI, Obras em Curso, AIS); a IA aponta campos vazios, valores fora do padrão, duplicidades e inconsistências.
3. **Formatação para o modelo Aneel**: padroniza colunas, datas e valores e devolve uma planilha pronta para download.
4. **Validação de regras**: um cadastro de regras editável (começa com regras de exemplo, marcadas como provisórias, até recebermos as 54 regras e as 19 conferências).
5. **Assistente de dúvidas**: chat com IA sobre BRR, MCPSE e o processo.
6. **Relatório de risco de glosa**: um resumo por distribuidora, gerado pela IA a partir das análises, para download.
7. **Acesso**: somente a equipe interna, com o login do Lovable, sem cadastro.
8. **Visual**: sóbrio e corporativo (tons de verde-petróleo e grafite), em português.

## Pontos em aberto
- Escolher qual etapa será o piloto (sugestão: Obras em Curso).
- Enviar uma amostra pequena de planilha real.
- Enviar a lista das 54 regras e das 19 conferências.

## Detalhes técnicos
- Ativar o Lovable Cloud para guardar o histórico de análises, as regras e as conversas.
- IA pelo Lovable AI Gateway, executada no servidor.
- Leitura e escrita de Excel no navegador com a biblioteca `xlsx`.
- Arquivos previstos:
  - `src/styles.css` (identidade visual)
  - `src/routes/__root.tsx` (layout e menu)
  - `src/routes/index.tsx` (painel)
  - `src/routes/analise.tsx`, `formatacao.tsx`, `regras.tsx`, `assistente.tsx`, `relatorios.tsx`
  - `src/lib/ai.server.ts`, `src/lib/*.functions.ts` (chamadas de IA)
  - `src/lib/session.ts`, `src/lib/auth.server.ts` (login interno)
  - Tabelas no Cloud: análises, regras, conversas
  - `AGENTS.md` e a memória do projeto
