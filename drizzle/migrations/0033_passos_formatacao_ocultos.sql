ALTER TABLE public.exibicao_telas ADD COLUMN passos_ocultos integer[] NOT NULL DEFAULT '{}', ADD CONSTRAINT passos_ocultos_validos CHECK (passos_ocultos <@ ARRAY[1,3,4,6]);
ALTER TABLE public.exibicao_telas_eventos ADD COLUMN passos_ocultos integer[] NOT NULL DEFAULT '{}';
CREATE FUNCTION public.salvar_exibicao_telas_passos(p_esperada integer, p_ocultas text[], p_passos integer[], p_autor text, p_user text) RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v integer;
BEGIN
IF NOT coalesce(p_passos, '{}') <@ ARRAY[1,3,4,6] THEN RAISE EXCEPTION 'Passos 2, 5 e 7 ficam visíveis'; END IF;
UPDATE public.exibicao_telas SET telas_ocultas=coalesce(p_ocultas,'{}'), passos_ocultos=coalesce(p_passos,'{}'), versao=versao+1, atualizado_por=p_autor, updated_at=now() WHERE id AND versao=p_esperada RETURNING versao INTO v;
IF v IS NULL THEN RETURN false; END IF;
INSERT INTO public.exibicao_telas_eventos (versao,telas_ocultas,passos_ocultos,autor,autor_user_id) VALUES(v,coalesce(p_ocultas,'{}'),coalesce(p_passos,'{}'),p_autor,p_user);
RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.salvar_exibicao_telas_passos(integer,text[],integer[],text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.salvar_exibicao_telas_passos(integer,text[],integer[],text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.salvar_exibicao_telas(p_esperada integer, p_ocultas text[], p_autor text, p_user text) RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE v integer; passos integer[];
BEGIN
UPDATE public.exibicao_telas SET telas_ocultas=coalesce(p_ocultas,'{}'),versao=versao+1,atualizado_por=p_autor,updated_at=now() WHERE id AND versao=p_esperada RETURNING versao,passos_ocultos INTO v,passos;
IF v IS NULL THEN RETURN false; END IF;
INSERT INTO public.exibicao_telas_eventos(versao,telas_ocultas,passos_ocultos,autor,autor_user_id) VALUES(v,coalesce(p_ocultas,'{}'),passos,p_autor,p_user);
RETURN true;
END $$;