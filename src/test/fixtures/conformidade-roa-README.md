# Auditoria de conformidade ROA — P12.1

- `conformidade-roa-casos.json`: transcrição dos C1–C12 fornecidos por Luis. Entradas não informadas são nulas; não são preenchidas com dados de outro caso. Os esperados nunca são derivados da saída.
- `conformidade-roa-tipos.json`: inventário de suporte T1–T14 por camada, com evidências de código. “Sim” indica representação disponível, não acerto de uma proposta real de IA.
- `conformidade-roa-relatorio.json`: retrato produzido pelo teste, com data, commit auditado, SHA-256 das fontes, comparação estrita, evidências e divergências. A tela somente leitura não consulta nem modifica configurações atuais do Lovable Cloud.
- Domínios: cópias oficiais `natureza.csv` e `unidade-medida.xlsb`; pacote e gabarito: `pacote/README.md`.

## Reprodução

```text
bun run test -- src/test/conformidade-roa.test.ts --maxWorkers=2
bun run test -- --maxWorkers=2
```

Para gravar um novo retrato sem sobrescrever automaticamente o publicado:

```text
ROA_AUDIT_OUTPUT=/tmp/roa-auditoria bun run test -- src/test/conformidade-roa.test.ts --maxWorkers=2
```

O teste escreve `relatorio.json` e `runtime-input.json` apenas no destino explicitamente informado. A publicação de um novo retrato é uma ação separada; preservar o registro antigo se o código auditado mudar.

## Interpretação

- 32 campos + filtro da base. O teste confirma que cada status reflete o valor obtido x o esperado original, não exige que todas as regras estejam conformes.
- Texto exato, inclusive tipo e zeros à esquerda; números em tipo numérico, tolerância 0,01 só em monetários; data obrigatoriamente serial Excel; vazio não pode ser zero.
- C10 não fornece D/C: divergência QTD é registrada como cenário subespecificado, não como causa confirmada de defeito.
- C1 não fornece A4–A6 não vazios: cobertura parcial, sem inventar esperados.
- Contraprova adicional de T13 usa natureza 62 com atributos residuais, sem alterar o C4 original.
- Gabarito é conferido separadamente pelo comparador existente, que ignora IDE_RO_ANALITICO. A auditoria informa também as diferenças quando o identificador deixa de ser ignorado.
- IA real desligada; no máximo seis chamadas apenas após nova autorização. P12.2 e correções fora deste escopo.
