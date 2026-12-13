CREATE OR REPLACE FUNCTION public.selecionar_versao_perfil_t10(p_perfil uuid, p_esperada integer, p_destino integer, p_confirmado boolean, p_quem text, p_retorno boolean DEFAULT false) RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
DECLARE atual public.perfis_configuracao%ROWTYPE; alvo public.perfis_configuracao_versoes%ROWTYPE; ativa public.perfis_configuracao_versoes%ROWTYPE;
BEGIN
 IF p_confirmado IS DISTINCT FROM true THEN RAISE EXCEPTION 'Confirmacao explicita obrigatoria'; END IF;
 SELECT * INTO atual FROM public.perfis_configuracao WHERE id=p_perfil FOR UPDATE;
 IF NOT FOUND OR atual.versao<>p_esperada THEN RETURN false; END IF;
 SELECT * INTO alvo FROM public.perfis_configuracao_versoes WHERE perfil_id=p_perfil AND versao=p_destino;
 IF NOT FOUND THEN RAISE EXCEPTION 'Versao de destino inexistente'; END IF;
 IF p_retorno THEN
   SELECT * INTO ativa FROM public.perfis_configuracao_versoes WHERE perfil_id=p_perfil AND versao=atual.versao;
   IF NOT FOUND OR ativa.estado<>'aprovada_t10' OR ativa.origem_versao IS DISTINCT FROM p_destino THEN RAISE EXCEPTION 'Retorno permitido somente para a origem T10'; END IF;
 ELSE
   IF alvo.estado NOT IN ('rascunho_t10','aprovada_t10') OR alvo.origem_versao IS DISTINCT FROM atual.versao OR alvo.validacao IS NULL OR (alvo.validacao->>'suiteVerde') IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Rascunho T10 sem origem ou validacao'; END IF;
   IF jsonb_array_length(COALESCE(alvo.validacao->'gabaritos','[]'::jsonb))<2 OR EXISTS (SELECT 1 FROM jsonb_array_elements(alvo.validacao->'gabaritos') g WHERE (g->>'percentual') IS DISTINCT FROM '100' OR (g->>'relido') IS DISTINCT FROM '100') THEN RAISE EXCEPTION 'Gabarito T10 ainda nao validado'; END IF;
   UPDATE public.perfis_configuracao_versoes SET estado='aprovada_t10' WHERE id=alvo.id;
 END IF;
 UPDATE public.perfis_configuracao SET versao=alvo.versao, definicao=alvo.definicao, atualizado_por=p_quem, motivo=CASE WHEN p_retorno THEN 'Retorno confirmado para a versao de origem T10' ELSE 'Ativacao T10 explicitamente confirmada' END, updated_at=now() WHERE id=p_perfil;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.selecionar_versao_perfil_t10(uuid,integer,integer,boolean,text,boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.selecionar_versao_perfil_t10(uuid,integer,integer,boolean,text,boolean) TO service_role;