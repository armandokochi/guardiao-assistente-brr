CREATE TABLE public.layouts_aneel (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  arquivo_path text,
  arquivo_nome text,
  estrutura jsonb NOT NULL DEFAULT '[]'::jsonb,
  atual boolean NOT NULL DEFAULT false,
  criado_por text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.processamentos_aneel (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  layout_id uuid REFERENCES public.layouts_aneel(id) ON DELETE SET NULL,
  aba text NOT NULL,
  distribuidora text,
  nome text NOT NULL,
  arquivos text[] NOT NULL DEFAULT '{}',
  juncao jsonb NOT NULL DEFAULT '{}'::jsonb,
  mapeamento jsonb NOT NULL DEFAULT '[]'::jsonb,
  linhas integer NOT NULL DEFAULT 0,
  dados_path text,
  criado_por text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX processamentos_aneel_aba_idx ON public.processamentos_aneel (aba, created_at DESC);
CREATE INDEX processamentos_aneel_layout_idx ON public.processamentos_aneel (layout_id);
ALTER TABLE public.layouts_aneel ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.processamentos_aneel ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.layouts_aneel TO service_role;
GRANT ALL ON public.processamentos_aneel TO service_role;