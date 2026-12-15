CREATE FUNCTION public.ativar_politica_sem_valor_roa(p_perfil uuid,p_esperada integer,p_destino integer,p_confirmado boolean,p_quem text,p_motivo text) RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE atual public.perfis_configuracao%ROWTYPE; alvo public.perfis_configuracao_versoes%ROWTYPE; origem public.perfis_configuracao_versoes%ROWTYPE; v jsonb; politica jsonb; campos_limpos jsonb; mapa jsonb;
BEGIN
 IF p_confirmado IS DISTINCT FROM true OR length(trim(coalesce(p_quem,'')))=0 OR length(trim(coalesce(p_motivo,'')))<3 THEN RAISE EXCEPTION 'Confirmacao, autor e motivo obrigatorios'; END IF;
 SELECT * INTO atual FROM public.perfis_configuracao WHERE id=p_perfil FOR UPDATE;
 IF NOT FOUND OR atual.versao IS DISTINCT FROM p_esperada THEN RETURN false; END IF;
 IF atual.nome<>'ROA · padrão' OR atual.aba<>'ROA' OR p_esperada<>4 OR p_destino<>5 THEN RAISE EXCEPTION 'Somente v4 para v5 permitida'; END IF;
 SELECT * INTO origem FROM public.perfis_configuracao_versoes WHERE perfil_id=p_perfil AND versao=4;
 IF NOT FOUND OR origem.definicao IS DISTINCT FROM atual.definicao THEN RAISE EXCEPTION 'Origem v4 divergente'; END IF;
 SELECT * INTO alvo FROM public.perfis_configuracao_versoes WHERE perfil_id=p_perfil AND versao=5;
 IF NOT FOUND OR alvo.origem_versao<>4 OR alvo.estado NOT IN ('rascunho_sem_valor','historica') THEN RAISE EXCEPTION 'Destino nao permitido'; END IF;
 politica:='{"IDE_RO_ANALITICO":"N/A","CD_ODI":"N/A","CD_SUBODI":"N/A","CD_CLS_CUSTO":"N/A","COD_ITEM":"Vazio","CD_NG":"N/A","CD_CA":"Vazio","FLG_PLPT":"Vazio","QTD":"N/A","UNIDADE":"Vazio","VL_TOT":"N/A","DT_LCMTO":"N/A","CD_PEDIDO":"Vazio","TXT_DOC":"N/A","NR_TI":"N/A","NR_TUC":"Vazio","NR_A1":"Vazio","NR_A2":"Vazio","NR_A3":"Vazio","NR_A4":"Vazio","NR_A5":"Vazio","NR_A6":"Vazio","DESCRICAO":"N/A","Cod_UAR":"Vazio","CodigodaNaturezadosGasto":"N/A"}'::jsonb;
 SELECT jsonb_agg(c-'semValorSaida' ORDER BY n),jsonb_object_agg(replace(c->>'codigo',' ',''),c->'semValorSaida') FILTER (WHERE c ? 'semValorSaida') INTO campos_limpos,mapa FROM jsonb_array_elements(alvo.definicao->'campos') WITH ORDINALITY AS x(c,n);
 IF jsonb_set(alvo.definicao,'{campos}',campos_limpos) IS DISTINCT FROM origem.definicao OR mapa IS DISTINCT FROM politica THEN RAISE EXCEPTION 'Alteracao fora dos 25 campos ou politica divergente'; END IF;
 v:=alvo.validacao;
 IF v->>'tipo' IS DISTINCT FROM 'sem_valor_roa' OR v->>'suiteVerde' IS DISTINCT FROM 'true' OR v->>'ausenciasVerificadas' IS DISTINCT FROM '25' OR v->>'origemHash' IS DISTINCT FROM md5(origem.definicao::text) OR v->>'destinoHash' IS DISTINCT FROM md5(alvo.definicao::text) THEN RAISE EXCEPTION 'Evidencia ou hash divergente'; END IF;
 IF jsonb_typeof(v->'gabaritos') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Gabarito ausente'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(v->'gabaritos') g WHERE g->>'versao'='5' AND g->>'antes'='100' AND g->>'relido'='100' AND g->>'linhas'='2786')<>1 OR public.conferir_auditoria_tipos_v4(v) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Gabarito ou auditoria 32/32 divergente'; END IF;
 INSERT INTO public.perfis_configuracao_ativacoes(perfil_id,versao_ativada,versao_anterior,tipo,autor,motivo,hash_definicao) VALUES(p_perfil,5,4,'ativacao',p_quem,p_motivo,md5(alvo.definicao::text));
 UPDATE public.perfis_configuracao_versoes SET estado='historica' WHERE id=origem.id;
 UPDATE public.perfis_configuracao_versoes SET estado='vigente' WHERE id=alvo.id;
 UPDATE public.perfis_configuracao SET versao=5,definicao=alvo.definicao,atualizado_por=p_quem,motivo=p_motivo,updated_at=now() WHERE id=p_perfil;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.ativar_politica_sem_valor_roa(uuid,integer,integer,boolean,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ativar_politica_sem_valor_roa(uuid,integer,integer,boolean,text,text) TO service_role;
COMMENT ON FUNCTION public.ativar_politica_sem_valor_roa(uuid,integer,integer,boolean,text,text) IS 'Only exact v4-derived 25-field absence policy; original v4 audit/activation unchanged; rollback via latest registered event.';