# Auditoria de conformidade ROA — P12.1

## V4 — tipos de NR_TUC/COD_ITEM e auditoria de todas as 32 colunas

- `conformidade-roa-tipos-saida-casos.json` contém os snapshots reais v1/v2/v3 lidos no Cloud, hashes e contraprovas aprovadas. A v4 deriva da v3 salva, nunca da semente local; altera exclusivamente `tipoSaida` de NR_TUC/COD_ITEM para texto. V2 vigente; v3/v4 não ativas. Sem controle de ativação.
- `tipos-saida-roa.test.ts` verifica C1–C14, inteiros 190.0/90283.0/1126.0, regex, zeros textuais, nulos, T13 preservado, quatro definições e gabarito 100% antes/depois de exportação/releitura. A pré-verificação do pacote interrompe em códigos não inteiros/strings decimais, sem alterar conversões compartilhadas.
- `auditoria-tipos-roa.test.ts` verifica o auditor com contraprovas de cada coluna: texto real (não número com @), número finito, data como serial e formato, vazios obrigatórios, espaços nas pontas, fórmulas e colunas ausentes. Coluna preenchível totalmente vazia é SEM DADOS, não 100% de tipo.
- Contrato: 18 colunas textuais, 10 numéricas (incluindo a auxiliar `Codigo da Natureza dos Gasto`), uma data e três obrigatoriamente vazias. A classificação das 32 colunas é exposta em tabela única para validação de Luis. Divergências fora dos dois campos são registradas sem correção.
- `ROA_TIPOS_OUTPUT=/tmp/roa-v4 bun run test -- --maxWorkers=2` executa a suíte completa e grava evidências/exportações fora do projeto. Só associar suíte verde à nova v4 após resultado real; não atualizar validações anteriores nem ativar.
- `conformidade-roa-relatorio-tipos-saida.json` é um relatório novo; os retratos P12.1/T10/T13 permanecem intactos. Relatórios Markdown/Excel e cópia exportada v4 são entregues em Files depois da conferência dos hashes e da inserção exclusiva da nova versão.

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

- `conformidade-roa-perfil-cloud-origem.json`: leitura da versão vigente no Lovable Cloud antes de T10; não substitui o perfil local nem altera seus tipos: CD_NG/CD_CA textuais estão corretos por decisão de Luis.
- `conformidade-roa-relatorio-t10.json`: evidências dos campos 6/7/10 com as versões Cloud atual/T10 e contrato local atual/T10 explicitamente escolhidas. Gabarito compara também a exportação/releitura. Hashes ligam os resultados à definição exata.
- `ROA_T10_OUTPUT=/tmp/roa-t10 bun run test -- src/test/conformidade-roa.test.ts --maxWorkers=1` gera novo relatório T10; a suíte completa deve ser executada antes de associar evidência verde ao rascunho.
- C6 mantém CA 5 e seus avisos; aviso/premissa do fallback é PARCIAL e não foi corrigido. T14 continua excluindo somente 9; 53/55/56/84/96 são contraprovas sintéticas mínimas, preservam linha e códigos vazios com aviso agregado.
- `rastrearPremissa` é opcional nos passos domínio; só T10 a habilita. Perfis antigos e configurações existentes não são alterados. Premissa refere-se à linha encontrada na tabela, não a constantes nem fallback.
- Histórico T10 nasce não ativo; o perfil vigente continua v1. Ativação e retorno exigem confirmação na tela, identidade verificada e CAS; testes e migrações nunca ativam versões.

## Correção dos esperados de tipo — 13/12/2026

- CD_NG/CD_CA são TEXTO; nulos continuam nulos. Não houve mudança de regra, motor, perfil ou exportador.
- Origem Cloud e rascunho T10 são auditados explicitamente; o contrato local permanece inteiro e suas divergências são FALHA, não aprovadas por equivalência numérica.
- A comparação geral com o gabarito não comprova tipo. A auditoria lê as células exportadas e distingue texto de número.
- Novo gabarito recebido de Luis (`PARA_ROA_GABARITO-2.xlsx`, SHA-256 500ecdcd3c9749555b66ae707137eb767be265167ef8862b69f6c900b2b6459a), copiado exatamente para a fixture oficial; CD_NG/CD_CA textuais verificados sem conversão artificial.
- Relatórios P12.1 e pós-primeira-correção permanecem históricos; as evidências T10 atuais registram o esperado textual corrigido. Nenhuma validação no Cloud nem ativação é atualizada.

## Correção exclusiva da semente local — aprovada em 13/12/2026

- A etapa anterior corrigiu apenas esperados e conservou a divergência numérica local. Nesta etapa, somente tipoSaida/descrição CD_NG/CD_CA da semente passa a texto; passos e demais campos intactos.
- Origem Cloud e rascunho T10 não são gravados, migrados ou ativados. Hashes de definição/validação são conferidos antes/depois.
- Conformidade exige texto real nas quatro definições, inclusive exportação/releitura. Valores CD_NG/CD_CA passam a OK; status agregado CD_CA continua PARCIAL pelo aviso C6 não corrigido.
- Prompt IA permanece intacto, inclusive o exemplo anterior que cita inteiro: dependência de documentação registrada, não corrigida nesta etapa.
