# Proposta — Configuração DE × PARA rápida e legível (somente apresentação)

Sem mudar o modelo de dados, regras, motor, schemas, banco ou autenticação. Rotas mantidas.

## 1. Campos agrupados por bloco
- Blocos: Identificação, Classificação, Material, Valores, Fornecedor, Flags (e "Outros" para o que não se encaixar), definidos por lista de códigos/prefixos do ROA (ex.: `VL_*` → Valores, `FLG_*` → Flags, `NR_A*`/`COD_ITEM`/`UNIDADE` → Material). Outras abas caem em "Campos" único.
- Cabeçalho recolhível com contagem: "Valores · 2 pendentes de 6".

## 2. Filtros e busca
- Filtros: Todos, Pendentes (sem origem, cálculo nem regra), Revisados, Premissas (regra com tabela de domínio que tem linhas "Premissa (validar)" ou campo marcado como premissa na proposta), Com alerta (fonte ausente, proposta IA não revisada ou erro na prévia).
- Busca por código ou nome do campo.

## 3. Cada linha
- Chip do tipo: Direto, Constante, Sequência, Condicional, Coalesce, Regex, Tabela de domínio, Sinal D/C, Data, Limpeza, Existência, Cálculo, Pendente.
- A regra descrita em uma frase (descrição já existente).
- Prévia inline de 5 linhas "origem → resultado" (motor atual, só leitura).
- Selo de status: Pendente, Proposta IA, Revisado, Fonte ausente.
- Justificativa e "Revisado - preservar nas sugestões" continuam visíveis em cada campo.

## 4. Seletor de origem
- Combobox com busca, agrupado por fonte (componente Command/Popover do shadcn já existente). Mesmo valor gravado de hoje.

## 5. Ações em lote
- Caixa de seleção por campo + "Marcar selecionados como revisados".
- "Copiar regra de…" em cada campo: copia origem/cálculo/regra/tipo de saída de outro campo (sem copiar a marca de revisado).

## 6. Alterações, comparação e atalhos
- Selo "Alterações não salvas" no topo; a confirmação ao sair já existe e passa a valer também ao recarregar a página.
- "Comparar com a versão anterior": diferenças por campo entre o rascunho e a última versão salva (só campos alterados, antes → depois).
- Atalhos (com ajuda "?" na tela): `N` próximo pendente, `P` pendente anterior, `/` busca, `R` marcar campo atual como revisado, `Ctrl+S` salvar nova versão.

## 7. Testes
- Novos: classificação por bloco, filtros (Pendentes só sem regra), diferenças por campo (exatamente os alterados), cópia de regra. Rodar todos; conferir no navegador.
- Limite: o critério "100% no gabarito" segue dependente do pacote de teste.

## Arquivos
- Novos: `src/lib/editor-de-para-vista.ts` (blocos, filtros, tipo de regra, diferenças), `src/components/SeletorOrigem.tsx`, `src/test/editor-de-para-vista.test.ts`.
- Alterados: `src/components/EditorDePara.tsx`, `src/routes/configuracao-de-para.tsx`, testes que dependam de textos/seletores antigos, `src/lib/AGENTS.md`.
