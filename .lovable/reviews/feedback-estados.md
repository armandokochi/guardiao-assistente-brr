# Proposta — Feedback e estados padronizados (somente apresentação)

Sem mudar regras, motor, geração do layout, schemas, banco ou autenticação. Rotas mantidas.

## 1. Erros persistentes (E-erro)
- Novo painel de alertas fixo no topo da área de trabalho (abaixo do breadcrumb), `role="alert"`, que **não some sozinho**: cada alerta mostra **Causa**, **O que fazer** e botão "Dispensar" (e "Tentar de novo" quando a tela oferecer).
- Os 56 `toast.error` das telas passam a usar esse painel; toasts ficam só para sucesso.
- Tradução de causas comuns em texto padrão: falha de rede ("Sem conexão com o servidor. Verifique a internet e tente de novo; seus arquivos e configurações foram mantidos."), sessão expirada, arquivo inválido/ilegível, cabeçalho diferente do modelo, conflito de versão (outra pessoa salvou), limite/tempo excedido. Mensagens já específicas são mantidas como causa.
- Nenhum erro limpa arquivos ou configuração (o comportamento atual já preserva; o texto passa a dizer isso).

## 2. Estados padrão
- Componentes `EstadoCarregando` (skeleton ou barra), `EstadoVazio` (mensagem + botão de ação) e `EstadoErro` (causa + recuperação), aplicados às listas principais: Entregas, Processamentos, Análise, Documentos, Layout Aneel, Formatação (processamentos gerados), Risco de glosa e Painel.
- Sucesso: toast com resumo + próxima ação (ex.: "Configuração salva · versão 3. Próximo: Aplicar e voltar à Formatação").

## 3. Operações longas
- Barra de progresso existente ganha etapa atual, tempo estimado e botão **Cancelar** onde o processo permite interromper sem perder dados (leitura de arquivos e geração/download da cópia); resumo final com próxima ação.
- IA: mesmo diálogo de custo da Formatação passa a ser usado também na Configuração DE × PARA e na Análise.

## 4. Confirmações
- Só para excluir, sobrescrever, IA e desabilitar aba; confirmações nativas do navegador nessas ações trocadas pelo diálogo padrão do sistema onde forem assíncronas (as síncronas de sair/trocar continuam nativas).

## 5. Alterações não salvas
- Selo "Alterações não salvas" e diálogo ao sair também na Formatação (arquivos carregados ou prévia não aprovada) e em Tabelas de domínio e Críticas do ROA (edição pendente), como já existe na Configuração DE × PARA.

## 6. Acessibilidade (WCAG 2.1 AA)
- Foco visível padrão em controles novos e revisados; `aria-label`/`role` nos controles novos; status com ícone + texto (não só cor); conferência de contraste dos selos usando tokens existentes.

## 7. Microcopy e glossário
- Termos únicos: "Arquivos (DE)", "Configuração (DE × PARA)", "Prévia", "Aprovar e salvar", "Baixar cópia do layout" (passos e botões da Formatação e telas que repetem a ação).
- Componente "?" com glossário (DE, PARA, Extração, Frente, TUC, ODI, NG/CA, Natureza, Premissa, Gabarito), acessível por teclado; aparece ao lado desses termos nas telas principais. Textos das definições escritos por mim — peço revisão da área de negócio.

## 8. Testes e critério de aceite
- Testes novos: tradução de causas, painel persistente (não some, dispensa por teclado), glossário, estados vazio/erro.
- As 5 falhas do critério (arquivo inválido, cabeçalho diferente, falha de rede simulada, crítica bloqueante, sair com alterações não salvas) verificadas em testes automatizados e, quando possível, no navegador. Testes antigos que dependam dos textos trocados serão atualizados.

## Arquivos
- Novos: `src/lib/erros-ui.ts`, `src/components/Alertas.tsx`, `src/components/Estados.tsx`, `src/components/Glossario.tsx`, `src/test/feedback-estados.test.tsx`.
- Alterados: `src/routes/__root.tsx`, todas as telas com `toast.error` (formatacao, layout-aneel, documentos, configuracao-de-para, entregas, assistente, analise, relatorios, documentos-padrao, distribuidoras, configuracao-administrativa, comparar-gabarito, processamentos, index) e componentes (`TemplatesDePara`, `TabelasDominio`, `ExemploPara`, `CriticasRoa`, `AlertaSemMapeamento`, `BarraProgresso`, `PassosFormatacao`), `src/lib/carregar-fontes.ts` só para aceitar cancelamento já existente na tela (sem mudar a leitura), testes afetados, `src/lib/AGENTS.md`.
