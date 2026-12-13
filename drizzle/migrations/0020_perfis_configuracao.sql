CREATE TABLE public.perfis_configuracao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  aba text NOT NULL,
  layout_nome text NOT NULL DEFAULT '',
  versao integer NOT NULL DEFAULT 1,
  definicao jsonb NOT NULL,
  atualizado_por text NOT NULL DEFAULT '',
  motivo text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT perfis_configuracao_nome_aba_key UNIQUE (aba, nome)
);
CREATE TABLE public.perfis_configuracao_versoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  perfil_id uuid NOT NULL REFERENCES public.perfis_configuracao(id),
  versao integer NOT NULL,
  definicao jsonb NOT NULL,
  criado_por text NOT NULL DEFAULT '',
  motivo text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT perfis_configuracao_versoes_key UNIQUE (perfil_id, versao)
);
ALTER TABLE public.perfis_configuracao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perfis_configuracao_versoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.perfis_configuracao, public.perfis_configuracao_versoes FROM anon, authenticated;
GRANT ALL ON public.perfis_configuracao, public.perfis_configuracao_versoes TO service_role;