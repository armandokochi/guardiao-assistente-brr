CREATE TABLE public.lotes_fracionados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entrega_id uuid NULL,
  layout_id uuid NULL,
  aba text NOT NULL,
  frente integer NOT NULL DEFAULT 0,
  partes jsonb NOT NULL,
  grupos jsonb NOT NULL,
  revisao integer NOT NULL DEFAULT 1,
  criado_por text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lotes_fracionados_busca_idx ON public.lotes_fracionados (entrega_id, aba, frente, created_at DESC);
ALTER TABLE public.lotes_fracionados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lotes_fracionados FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.lotes_fracionados TO service_role;