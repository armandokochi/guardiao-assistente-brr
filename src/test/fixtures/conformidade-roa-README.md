# Auditoria de conformidade ROA — P12.1

- `conformidade-roa-casos.json`: transcrição dos C1–C12 fornecidos por Luis. Entradas não informadas são nulas; não são preenchidas com dados de outro caso. Os esperados nunca são derivados da saída.
- `conformidade-roa-tipos.json`: inventário de suporte T1–T14 por camada, com evidências de código. “Sim” indica representação disponível, não acerto de uma proposta real de IA.
- `conformidade-roa-relatorio.json`: retrato produzido pelo teste, com data, commit auditado, SHA-256 das fontes, comparação estrita, evidências e divergências. A tela somente leitura não consulta nem modifica configurações atuais do Lovable Cloud.
- `conformidade-roa-relatorio-pos-tipos.json`: relatório posterior da primeira correção aprovada, com antes/depois; o retrato original acima continua intacto. Só quatro tipos de saída foram ajustados; os complementos de casos fornecidos pela área não são correções do motor.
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
- Luis completou C10 com indicador D e valor 1199,93; C13/C14 são contraprovas com indicador ausente/X, mantêm valores nulos e exigem aviso específico com a linha, sem corrigir o motor de sinal.
- Luis completou C1 com a4=67, a5=2 e a6=0; esperados textuais "67", "02" e "00", com verificação própria de zero textual. O restante de C1 foi conservado.
- Contraprova adicional de T13 usa natureza 62 com atributos residuais, sem alterar o C4 original.
- Gabarito é comparado por TXT_DOC, ignorando IDE_RO_ANALITICO por decisão de Luis. A sequência atual 1..n é conferida após filtro e reordenação; reinício por parte é premissa a confirmar com a Contabilidade, sem implementação nesta etapa.
- IA real desligada; no máximo seis chamadas apenas após confirmação de custo na tela. Somente a primeira correção de tipos de saída foi autorizada; não executar outros tipos juntos.

## Correção T10 isolada — rascunho não ativo

- `conformidade-roa-perfil-cloud-origem.json`: leitura da versão vigente no Lovable Cloud antes de T10; não substitui o perfil local nem corrige seus tipos legados.
- `conformidade-roa-relatorio-t10.json`: evidências dos campos 6/7/10 com as versões Cloud atual/T10 e contrato local atual/T10 explicitamente escolhidas. Gabarito compara também a exportação/releitura. Hashes ligam os resultados à definição exata.
- `ROA_T10_OUTPUT=/tmp/roa-t10 bun run test -- src/test/conformidade-roa.test.ts --maxWorkers=1` gera novo relatório T10; a suíte completa deve ser executada antes de associar evidência verde ao rascunho.
- C6 mantém CA 5 e seus avisos; aviso/premissa do fallback é PARCIAL e não foi corrigido. T14 continua excluindo somente 9; 53/55/56/84/96 são contraprovas sintéticas mínimas, preservam linha e códigos vazios com aviso agregado.
- `rastrearPremissa` é opcional nos passos domínio; só T10 a habilita. Perfis antigos e configurações existentes não são alterados. Premissa refere-se à linha encontrada na tabela, não a constantes nem fallback.
- Histórico T10 nasce não ativo; o perfil vigente continua v1. Ativação e retorno exigem confirmação na tela, identidade verificada e CAS; testes e migrações nunca ativam versões.
