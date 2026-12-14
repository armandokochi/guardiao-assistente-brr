CREATE TABLE public.complemento_decisoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  processamento_id uuid NOT NULL REFERENCES public.processamentos_aneel(id) ON DELETE CASCADE,
  processamento_anterior_id uuid NOT NULL REFERENCES public.processamentos_aneel(id),
  aba text NOT NULL,
  frente text NOT NULL,
  colunas_chave text[] NOT NULL,
  chave text NOT NULL,
  coluna text NOT NULL,
  valor_aprovado jsonb,
  valor_novo jsonb,
  decisao text NOT NULL CHECK (decisao IN ('usar_origem')),
  motivo text NOT NULL CHECK (length(btrim(motivo)) >= 5),
  decidido_por text NOT NULL,
  decidido_user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX complemento_decisoes_processamento_idx ON public.complemento_decisoes (processamento_id);
CREATE INDEX complemento_decisoes_anterior_idx ON public.complemento_decisoes (processamento_anterior_id);
ALTER TABLE public.complemento_decisoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.complemento_decisoes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.complemento_decisoes TO service_role;
CREATE FUNCTION public.complemento_decisoes_somente_inclusao() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Decisões de complementação são somente de inclusão.';
END $$;
REVOKE EXECUTE ON FUNCTION public.complemento_decisoes_somente_inclusao() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER complemento_decisoes_somente_inclusao BEFORE UPDATE OR DELETE ON public.complemento_decisoes
FOR EACH ROW EXECUTE FUNCTION public.complemento_decisoes_somente_inclusao();