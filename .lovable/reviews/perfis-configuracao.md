# Perfis de configuração — proposta

## O que muda para o usuário
- Nova aba **Perfis** na Configuração DE × PARA (ao lado de "Campos DE × PARA" e "Tabelas de domínio"): lista por layout/aba, versões com autor, data e motivo, e "Comparar versões" (campos, ligações, filtros e arquivos alterados).
- Botão **"Salvar esta configuração como perfil"** no editor: grava nova versão (exige motivo); nunca sobrescreve versão anterior.
- Após a leitura dos arquivos na Formatação, o sistema compara com as assinaturas dos perfis da aba. Se reconhecer, mostra o cartão **"Padrão reconhecido: ROA · padrão v1 — 5 arquivos, base movimento-obra-odi, 32 de 32 campos"** com **Aplicar e continuar** e **Ver detalhes**.
- Aplicar preenche base, ligações (incl. chave composta da origem-86), filtros e regras; campos ficam como **"Proposta do perfil"** (não "Revisado"). Se já houver configuração, pede confirmação antes de substituir.
- Falta de arquivo/coluna: aplica o possível e lista "falta a coluna X no arquivo Y".
- Reconhecimento por padrão de nome + colunas, sem depender da distribuidora.

## Perfil "ROA · padrão" (v1)
Cadastrado para Layout_Quadros ANEEL, aba ROA, com os papéis, filtro (excluir natureza 9), as 32 regras e o dicionário de sinônimos exatamente como no pedido, usando os tipos de regra já existentes (sem código livre) e as tabelas de domínio Natureza x NG/CA e Unidade de Medida.

## Arquivos
Novos:
- `drizzle/migrations/…_perfis_configuracao.sql` — tabelas `perfis_configuracao` e `perfis_configuracao_versoes` (aditiva, acesso só pelo servidor).
- `src/lib/perfis.ts` — formato do perfil, reconhecimento por assinatura, aplicação (o que falta), comparação de versões.
- `src/lib/perfil-roa-padrao.ts` — definição do "ROA · padrão".
- `src/lib/perfis.server.ts` / `src/lib/perfis.functions.ts` — listar, salvar versão (com verificação de identidade e versão esperada).
- `src/components/PerfisConfiguracao.tsx`, `src/components/CartaoPerfilReconhecido.tsx`.
- Testes: `src/lib/perfis.test.ts`, `src/test/perfil-roa.test.ts` (com a fixture real já existente: reconhece, 32/32, base e ligação origem-86).

Ajustes:
- `src/lib/formatacao.ts` — campo opcional `propostaPerfil` no item do mapa (configurações antigas inalteradas).
- `src/lib/editor-de-para-vista.ts` — selo "Proposta do perfil".
- `src/routes/configuracao-de-para.tsx`, `src/components/EditorDePara.tsx`, `src/routes/formatacao.tsx` — aba, botão e cartão.
- `AGENTS.md`, `src/lib/AGENTS.md`, `roadmap.md`, memória da funcionalidade.

Não altera cálculos, consolidação, geração do XLSX nem autenticação.

## Pontos a confirmar durante a implementação
- "32 de 32" será contado sobre os campos do layout ROA lidos do modelo atual; se o layout tiver número diferente, o cartão mostrará o número real.
- Regras "só NG 1/2" usarão condição sobre o resultado do CD_NG (campo Aneel), já suportado.
