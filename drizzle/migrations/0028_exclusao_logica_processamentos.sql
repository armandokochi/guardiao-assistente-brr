ALTER TABLE public.processamentos_aneel ADD COLUMN IF NOT EXISTS excluido_em timestamptz, ADD COLUMN IF NOT EXISTS excluido_por text, ADD COLUMN IF NOT EXISTS excluido_motivo text;
CREATE INDEX IF NOT EXISTS processamentos_aneel_ativos_idx ON public.processamentos_aneel (created_at DESC) WHERE excluido_em IS NULL;
CREATE INDEX IF NOT EXISTS processamentos_aneel_anterior_idx ON public.processamentos_aneel (processamento_anterior_id);
CREATE TABLE public.processamentos_exclusoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  processamento_id uuid NOT NULL REFERENCES public.processamentos_aneel(id),
  acao text NOT NULL CHECK (acao IN ('excluir','restaurar')),
  motivo text NOT NULL CHECK (length(btrim(motivo)) >= 10),
  autor text NOT NULL,
  autor_user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX processamentos_exclusoes_proc_idx ON public.processamentos_exclusoes (processamento_id, created_at DESC);
ALTER TABLE public.processamentos_exclusoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.processamentos_exclusoes FROM anon, authenticated;
GRANT SELECT, INSERT ON public.processamentos_exclusoes TO service_role;
CREATE OR REPLACE FUNCTION public.processamentos_exclusoes_somente_inclusao() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN RAISE EXCEPTION 'Registro de exclusões é somente inclusão'; END $$;
CREATE TRIGGER processamentos_exclusoes_somente_inclusao BEFORE UPDATE OR DELETE ON public.processamentos_exclusoes FOR EACH ROW EXECUTE FUNCTION public.processamentos_exclusoes_somente_inclusao();