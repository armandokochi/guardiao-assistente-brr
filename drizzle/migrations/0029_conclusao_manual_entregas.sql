CREATE TABLE public.entrega_conclusoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entrega_id uuid NOT NULL REFERENCES public.entregas_aneel(id),
  acao text NOT NULL CHECK (acao IN ('concluir','reabrir')),
  motivo text NOT NULL CHECK (length(btrim(motivo)) >= 10),
  autor text NOT NULL,
  autor_user_id text NOT NULL,
  percentual_medido numeric NOT NULL,
  pendencias jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX entrega_conclusoes_entrega_idx ON public.entrega_conclusoes (entrega_id, created_at DESC);
ALTER TABLE public.entrega_conclusoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.entrega_conclusoes FROM anon, authenticated;
GRANT SELECT, INSERT ON public.entrega_conclusoes TO service_role;
CREATE OR REPLACE FUNCTION public.entrega_conclusoes_somente_inclusao() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN RAISE EXCEPTION 'Registro de conclusões é somente inclusão'; END $$;
CREATE TRIGGER entrega_conclusoes_somente_inclusao BEFORE UPDATE OR DELETE ON public.entrega_conclusoes FOR EACH ROW EXECUTE FUNCTION public.entrega_conclusoes_somente_inclusao();