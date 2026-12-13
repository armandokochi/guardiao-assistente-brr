CREATE TABLE public.tabelas_dominio (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL UNIQUE CHECK (char_length(nome) BETWEEN 1 AND 120),
  descricao text NOT NULL DEFAULT '' CHECK (char_length(descricao) <= 2000),
  colunas text[] NOT NULL CHECK (cardinality(colunas) BETWEEN 1 AND 30),
  linhas jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(linhas) = 'array' AND jsonb_array_length(linhas) <= 5000),
  versao integer NOT NULL DEFAULT 1 CHECK (versao >= 1),
  atualizado_por text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.tabelas_dominio_versoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tabela_id uuid NOT NULL REFERENCES public.tabelas_dominio(id) ON DELETE CASCADE,
  versao integer NOT NULL,
  colunas text[] NOT NULL,
  linhas jsonb NOT NULL,
  criado_por text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tabela_id, versao)
);
CREATE INDEX tabelas_dominio_versoes_tabela_idx ON public.tabelas_dominio_versoes (tabela_id);
ALTER TABLE public.tabelas_dominio ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tabelas_dominio_versoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tabelas_dominio, public.tabelas_dominio_versoes FROM anon, authenticated;
GRANT ALL ON public.tabelas_dominio, public.tabelas_dominio_versoes TO service_role;