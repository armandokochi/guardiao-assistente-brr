# Proposta — regras estruturadas do ROA

## O que muda para o usuário
Em cada campo da Configuração DE × PARA, além de "origem direta" e "cálculo", será possível montar uma **regra em passos** (encadeados e reordenáveis), sempre por formulário, sem código livre:

1. **Constante** de texto, número ou vazio.
2. **Sequência** 1..n.
3. **Condicional**: condições "coluna operador valor" (=, <>, vazio, não vazio, contém), inclusive em fontes ligadas, com resultado e "senão".
4. **Primeiro não vazio** (coalesce) entre fontes/passos.
5. **Extração por expressão regular** com grupo de captura. A expressão só é testada como padrão de texto, com limite de tamanho e de tempo; não é executada como código.
6. **Tabela de domínio** (P3), com chave simples ou composta e curinga "*" (a linha exata tem prioridade), valor padrão e aviso.
7. **Sinal por indicador** (D=+1, C=-1), feito com condicional + multiplicação.
8. **Data a partir de ano, mês e dia**, gerando data real.
9. **Limpeza**: só dígitos, remover caracteres, completar com zeros à esquerda, truncar, maiúsculas, arredondar.
10. **Existência**: 1 ou 0 se a chave existe em outra fonte ligada.

- **Condição de aplicação por campo**, com valor "senão". Exemplo: QTD = 0 quando o NG não for 1 ou 2.
- **Filtro de linhas da base**: passa a ter os modos *manter* e *excluir* e o operador *contém*. Linhas cuja natureza não tem NG na tabela de domínio também podem ser descartadas. O resumo mostra quantas linhas foram excluídas e por qual motivo.
- **Prévia de 5 linhas por campo**: valor de origem, valor calculado e regra aplicada.
- **Versionamento**: as regras são gravadas no DE × PARA que já tem versões. Nada muda no banco de dados para o mapeamento.
- **IA**: a proposta da IA pode sugerir esses passos. Eles continuam como "Proposta IA" até a revisão humana.
- **Colunas ausentes**: o campo fica em branco com aviso, como hoje.
- **Compatibilidade**: o campo novo `regra` é opcional. Origem direta e cálculo continuam funcionando como antes.

## Tabelas de domínio (P3)
Uma nova tela, **Tabelas de domínio**, guarda tabelas compartilhadas e versionadas no Lovable Cloud. Há duas formas de cadastrar:
- por planilha;
- importando as tabelas "Natureza x NG/CA" e "Unidade de Medida".

Os campos do DE × PARA referenciam essas tabelas pela versão.

## Configuração ROA
Depois de pronto, eu monto a configuração ROA dos 32 campos conforme a sua lista, como uma proposta para você revisar e aprovar.

## Arquivos previstos
- **Novos:** `src/lib/regras-campo.ts` (schema e motor dos passos), `src/lib/regras-campo.test.ts`, `src/lib/dominios.ts`, `.server.ts` e `.functions.ts`, `src/routes/tabelas-dominio.tsx`, `src/components/EditorRegra.tsx`, `src/lib/roa-config.test.ts`.
- **Alterados:** `formatacao.ts` (itemMapaSchema.regra, filtros com modo e "contém", consolidar, validarMapa, reaproveitarMapa), `calculos-formatacao.ts` (descreverCalculo e descrição das regras), `EditorDePara.tsx` (editor de passos e prévia de 5 linhas), `formatacao.tsx` (resumo de excluídas), `formatacao.functions.ts` e `mapeamento-contexto.server.ts` (passos na proposta da IA), `templates-de-para.ts`, `__root.tsx` (menu), `src/lib/AGENTS.md`, `roadmap.md`.
- **Lovable Cloud:** tabelas `dominios` e `dominio_versoes`, acessadas só pelo servidor após a verificação de identidade.

## Dependências
- **Conteúdo do P3:** a lista completa das linhas das duas tabelas de domínio.
- **Pacote de teste:** necessário para validar 2.786 linhas. Sem ele, valido com dados equivalentes construídos a partir das suas regras.
