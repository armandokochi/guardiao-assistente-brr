ALTER TABLE public.tabelas_dominio
  ADD COLUMN colunas_chave text[] NOT NULL DEFAULT '{}',
  ADD COLUMN colunas_resultado text[] NOT NULL DEFAULT '{}',
  ADD COLUMN motivo text NOT NULL DEFAULT '' CHECK (char_length(motivo) <= 1000);
ALTER TABLE public.tabelas_dominio_versoes
  ADD COLUMN colunas_chave text[] NOT NULL DEFAULT '{}',
  ADD COLUMN colunas_resultado text[] NOT NULL DEFAULT '{}',
  ADD COLUMN motivo text NOT NULL DEFAULT '';
COMMENT ON COLUMN public.tabelas_dominio.linhas IS 'Array of {valores: {coluna: valor}, status: validado|premissa, fonte: documento e versão}';