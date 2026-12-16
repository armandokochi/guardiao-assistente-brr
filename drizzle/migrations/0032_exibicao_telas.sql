CREATE TABLE public.exibicao_telas (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  telas_ocultas text[] NOT NULL DEFAULT '{}',
  versao integer NOT NULL DEFAULT 0,
  atualizado_por text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.exibicao_telas (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.exibicao_telas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.exibicao_telas FROM anon, authenticated;
GRANT SELECT, UPDATE ON public.exibicao_telas TO service_role;

CREATE TABLE public.exibicao_telas_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  versao integer NOT NULL,
  telas_ocultas text[] NOT NULL,
  autor text NOT NULL,
  autor_user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exibicao_telas_eventos_criado_idx ON public.exibicao_telas_eventos (created_at DESC);
ALTER TABLE public.exibicao_telas_eventos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.exibicao_telas_eventos FROM anon, authenticated;
GRANT SELECT, INSERT ON public.exibicao_telas_eventos TO service_role;
CREATE OR REPLACE FUNCTION public.exibicao_telas_eventos_somente_inclusao() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN RAISE EXCEPTION 'Histórico de exibição de telas é somente inclusão'; END $$;
CREATE TRIGGER exibicao_telas_eventos_somente_inclusao BEFORE UPDATE OR DELETE ON public.exibicao_telas_eventos FOR EACH ROW EXECUTE FUNCTION public.exibicao_telas_eventos_somente_inclusao();

CREATE OR REPLACE FUNCTION public.salvar_exibicao_telas(p_esperada integer, p_ocultas text[], p_autor text, p_user text) RETURNS boolean
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v integer;
BEGIN
  UPDATE public.exibicao_telas
     SET telas_ocultas = coalesce(p_ocultas, '{}'), versao = versao + 1, atualizado_por = p_autor, updated_at = now()
   WHERE id AND versao = p_esperada
  RETURNING versao INTO v;
  IF v IS NULL THEN RETURN false; END IF;
  INSERT INTO public.exibicao_telas_eventos (versao, telas_ocultas, autor, autor_user_id)
  VALUES (v, coalesce(p_ocultas, '{}'), p_autor, p_user);
  RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.salvar_exibicao_telas(integer, text[], text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.salvar_exibicao_telas(integer, text[], text, text) TO service_role;