# Proposta — Processamento do quadro ROA (Razão de Obras Analítico)

Nada foi alterado no produto ainda.

## O que será entregue
1. **Reconhecimento do ROA** no layout "Layout_Quadros ANEEL.xlsx": leitura das 32 colunas pelo cabeçalho (código técnico + título), sem depender da posição da linha.
2. **Granularidade "1 linha por lançamento"**: o motor de junção passa a aceitar um modo opcional *por lançamento* (sem agregação), mantendo os modos atuais para os outros quadros.
3. **Filtro de obra encerrada**: regra estruturada (coluna de situação/data de encerramento escolhida na Configuração DE × PARA), sem código livre.
4. **Validações próprias do ROA** na Análise: campos obrigatórios, datas, valores numéricos, débito/crédito e chave de obra. Achados seguem exigindo aceite humano.
5. **Exportação** para a cópia do XLSX oficial na aba ROA, preservando fórmulas, estilos e outras abas.
6. **Compatibilidade**: todos os campos novos são opcionais; entregas e configurações já salvas não mudam de escopo.

## Arquivos previstos
- `src/lib/roa.ts` (novo) — definição das 32 colunas, filtro de obra encerrada e validações.
- `src/lib/formatacao.ts` e `src/lib/calculos-formatacao.ts` — modo opcional por lançamento.
- `src/lib/layout-aneel.ts` e `src/lib/preencher-layout.ts` — leitura e escrita da aba ROA.
- `src/lib/analise-aneel.ts` — conferências do ROA.
- `src/components/EditorDePara.tsx` e `src/routes/configuracao-de-para.tsx` — opção de granularidade e filtro.
- `src/lib/entregas.ts` — cobertura do ROA (sem alterar entregas salvas).
- Testes novos: `src/lib/roa.test.ts`, `formatacao-roa.test.ts`, `preencher-layout-roa.test.ts`, `analise-roa.test.ts`.
- `src/lib/AGENTS.md` e `roadmap.md`.

## Ponto de atenção
Preciso de uma planilha DE de exemplo (sistemas legados) para validar os nomes das colunas de origem; sem ela, testarei com dados sintéticos.
