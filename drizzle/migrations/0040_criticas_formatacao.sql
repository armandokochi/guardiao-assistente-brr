CREATE TABLE public.formatacao_criticas (
  processamento_id uuid PRIMARY KEY REFERENCES public.processamentos_aneel(id) ON DELETE CASCADE,
  formato text NOT NULL DEFAULT 'criticas-v1',
  situacao text NOT NULL CHECK (situacao IN ('registrada', 'acima_limite')),
  dados_path text,
  total integer NOT NULL CHECK (total >= 0),
  celulas integer NOT NULL CHECK (celulas >= 0),
  conjunto jsonb NOT NULL DEFAULT '[]'::jsonb,
  nao_executadas jsonb NOT NULL DEFAULT '[]'::jsonb,
  resumo jsonb NOT NULL DEFAULT '{}'::jsonb,
  herdado_de uuid,
  resolucao jsonb,
  criado_por text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (situacao <> 'registrada' OR celulas = 0 OR dados_path IS NOT NULL)
);
GRANT ALL ON public.formatacao_criticas TO service_role;
ALTER TABLE public.formatacao_criticas ENABLE ROW LEVEL SECURITY;