# Proposta — Formatação Aneel em 7 passos (somente apresentação)

Nada muda em regras, motor, geração do layout, schemas, banco, autenticação ou cálculos. Rotas mantidas (sem redirecionamento).

## 1. Assistente na mesma rota `/formatacao`
- Cabeçalho fixo: contexto (distribuidora · entrega · mês · aba) + indicador de progresso dos 7 passos (clicável, por teclado).
- Passo atual guardado na URL (`?passo=3`), para voltar ao mesmo ponto.
- Passos, reaproveitando os blocos atuais:
  1. **Entrega** — distribuidora, entrega Aneel, aba (seletores atuais).
  2. **Arquivos** — envio e lista com tamanho, situação e progresso (leitura atual).
  3. **Configuração** — resumo campos configurados × pendentes; "Usar último aprovado", "Configurar DE × PARA", "Sugerir com IA".
  4. **Prévia e conferência** — gerar prévia, contagens, avisos, sem mapeamento; comparação com gabarito embutida (mesmo comparador da tela "Comparar com gabarito", arquivo esperado fica no navegador).
  5. **Críticas** — painel de críticas determinísticas (o mesmo da Análise) e a conciliação já exibida.
  6. **Aprovar** — resumo final e chaves de complementação (bloco atual).
  7. **Baixar** — cópia do layout, parcial ou final (botões atuais, com progresso).
- Estado por passo: Pendente, Em andamento, Concluído, Atenção (avisos) ou Bloqueado (pré-requisito ou crítica bloqueante). O seguinte só libera com o anterior concluído; concluídos podem ser reabertos. Estados calculados do que já existe na tela (nenhuma regra nova).
- "Aplicar e voltar" da Configuração DE × PARA retorna ao passo 3 com o estado preservado (o estado já fica na memória do navegador).
- "Linhas fixas do modelo" vai para um painel recolhível **Avançado**.

## 2. Confirmação antes de IA
- Diálogo antes de qualquer chamada (proposta automática ao concluir a leitura e "Sugerir com IA"): "Esta ação consome créditos de IA e envia apenas uma amostra dos dados. Continuar?", com "Lembrar nesta sessão". Recusar mantém os arquivos e não chama a IA.
- Aviso do navegador ao atualizar/fechar a página com arquivos carregados.

## 3. Painel
- Cartão "Sua entrega em andamento" (do contexto de trabalho): distribuidora, mês, passo atual, % de cobertura da aba ROA (da cobertura já salva da entrega) e "Continuar de onde parei"; sem entrega, "Abrir entrega".
- Indicadores atuais ficam abaixo; fluxograma inclui Entregas e Configuração DE × PARA.

## 4. Testes
- Novos: cálculo dos estados dos passos e liberação; diálogo de IA (sem confirmação não chama); cartão do Painel com e sem entrega. Rodar todos; conferir as telas no navegador.
- Limite: concluir os 7 passos com o pacote de teste e "100% no gabarito" dependem do pacote, que ainda não chegou ao projeto.

## Arquivos
- Novos: `src/lib/passos-formatacao.ts`, `src/components/PassosFormatacao.tsx`, `src/components/ConfirmarIA.tsx`, `src/components/EntregaEmAndamento.tsx`, `src/test/passos-formatacao.test.ts`.
- Alterados: `src/routes/formatacao.tsx`, `src/routes/configuracao-de-para.tsx` (retorno ao passo 3), `src/routes/index.tsx`, `src/components/FluxoOperacao.tsx`, `src/lib/contexto-trabalho.ts` (guardar passo atual), `AGENTS.md`.
