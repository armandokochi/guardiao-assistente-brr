CREATE TABLE public.ia_registros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo text NOT NULL,
  layout_id uuid,
  aba text NOT NULL DEFAULT '',
  usuario text NOT NULL DEFAULT '',
  prompt text NOT NULL,
  resposta text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ia_registros_layout_idx ON public.ia_registros (layout_id, created_at DESC);
ALTER TABLE public.ia_registros ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ia_registros FROM anon, authenticated;
GRANT ALL ON public.ia_registros TO service_role;