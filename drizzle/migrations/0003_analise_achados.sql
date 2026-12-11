CREATE TABLE public.analise_achados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  processamento_id uuid NOT NULL REFERENCES public.processamentos_aneel(id) ON DELETE CASCADE,
  rodada uuid NOT NULL,
  regra_codigo text NOT NULL,
  regra_texto text,
  linha integer NOT NULL,
  coluna text NOT NULL,
  valor_original jsonb,
  valor_sugerido jsonb,
  comentario text NOT NULL DEFAULT '',
  severidade text NOT NULL DEFAULT 'Média',
  origem text NOT NULL DEFAULT 'ia',
  status text NOT NULL DEFAULT 'pendente',
  valor_final jsonb,
  decidido_por text,
  decidido_em timestamptz,
  criado_por text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX analise_achados_proc_idx ON public.analise_achados (processamento_id, created_at DESC);
ALTER TABLE public.analise_achados ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.analise_achados TO service_role;