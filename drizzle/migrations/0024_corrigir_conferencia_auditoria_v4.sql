CREATE FUNCTION public.conferir_auditoria_tipos_v4(p_evidencia jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 WITH contrato AS (SELECT '[ ["IDE_RO_ANALITICO","numero",2786,2786,0,0,0], ["CD_ODI","numero",2786,2786,0,0,0], ["CD_SUBODI","texto",2786,2786,0,0,0], ["CD_CLS_CUSTO","numero",2786,2786,0,0,0], ["COD_ITEM","texto",2104,2104,682,0,0], ["CD_NG","texto",2786,2786,0,0,0], ["CD_CA","texto",581,581,2205,0,0], ["FLG_PLPT","vazia",0,2786,2786,0,0], ["QTD","numero",2786,2786,0,0,0], ["UNIDADE","texto",2106,2106,680,0,0], ["VL_TOT","numero",2786,2786,0,0,0], ["DT_LCMTO","data",2786,2786,0,0,0], ["CD_PEDIDO","vazia",0,2786,2786,0,0], ["TXT_DOC","texto",2786,2786,0,0,0], ["NR_TI","numero",2786,2786,0,0,0], ["NR_TUC","texto",2106,2106,680,0,0], ["NR_A1","texto",2106,2106,680,0,0], ["NR_A2","texto",2106,2106,680,0,0], ["NR_A3","texto",2106,2106,680,0,0], ["NR_A4","texto",2106,2106,680,0,0], ["NR_A5","texto",2106,2106,680,0,0], ["NR_A6","texto",2106,2106,680,0,0], ["TXT_NOM_FORN","texto",188,188,2598,0,0], ["TXT_NF","texto",188,188,2598,0,0], ["TXT_ITEMNF","vazia",0,2786,2786,0,0], ["NR_SERIENF","texto",114,114,2672,0,0], ["CNPJ_FORN","texto",188,188,2598,0,0], ["FLG_DOA_OE","numero",2786,2786,0,0,0], ["FLG_INCOR_OE","numero",2786,2786,0,0,0], ["DESCRICAO","texto",2786,2786,0,0,0], ["Cod_UAR","numero",408,408,2378,0,0], ["Codigo da Natureza dos Gasto","numero",2786,2786,0,0,0] ]'::jsonb AS esperado)
 SELECT coalesce(CASE WHEN jsonb_typeof(p_evidencia->'celulasV4')='array' THEN jsonb_array_length(p_evidencia->'celulasV4')=32 AND (p_evidencia->'celulasV4') @> esperado AND esperado @> (p_evidencia->'celulasV4') ELSE false END,false) FROM contrato;
$$;
REVOKE ALL ON FUNCTION public.conferir_auditoria_tipos_v4(jsonb) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.conferir_auditoria_tipos_v4(jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.ativar_versao_perfil_registrada(p_perfil uuid,p_esperada integer,p_destino integer,p_confirmado boolean,p_quem text,p_motivo text) RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE atual public.perfis_configuracao%ROWTYPE; alvo public.perfis_configuracao_versoes%ROWTYPE; origem public.perfis_configuracao_versoes%ROWTYPE; v jsonb;
BEGIN
 IF p_confirmado IS DISTINCT FROM true OR length(trim(coalesce(p_quem,'')))=0 OR length(trim(coalesce(p_motivo,'')))<3 THEN RAISE EXCEPTION 'Confirmacao, autor e motivo obrigatorios'; END IF;
 SELECT * INTO atual FROM public.perfis_configuracao WHERE id=p_perfil FOR UPDATE;
 IF NOT FOUND OR atual.versao IS DISTINCT FROM p_esperada THEN RETURN false; END IF;
 SELECT * INTO alvo FROM public.perfis_configuracao_versoes WHERE perfil_id=p_perfil AND versao=p_destino;
 IF NOT FOUND OR alvo.versao=atual.versao OR alvo.versao<>4 OR atual.nome<>'ROA · padrão' OR alvo.estado NOT IN ('rascunho_tipos','historica') THEN RAISE EXCEPTION 'Destino de ativacao nao permitido'; END IF;
 v:=alvo.validacao;
 IF v IS NULL OR v->>'tipo' IS DISTINCT FROM 'tipos_saida' OR v->>'suiteVerde' IS DISTINCT FROM 'true' OR v->>'destinoHash' IS DISTINCT FROM md5(alvo.definicao::text) THEN RAISE EXCEPTION 'Evidencia ausente ou hash divergente'; END IF;
 SELECT * INTO origem FROM public.perfis_configuracao_versoes WHERE perfil_id=p_perfil AND versao=alvo.origem_versao;
 IF NOT FOUND OR v->>'origemHash' IS DISTINCT FROM md5(origem.definicao::text) OR v->>'origemVersao' IS DISTINCT FROM alvo.origem_versao::text THEN RAISE EXCEPTION 'Evidencia de origem divergente'; END IF;
 IF jsonb_typeof(v->'gabaritos') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Gabarito ausente'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(v->'gabaritos') g WHERE g->>'versao'=alvo.versao::text AND g->>'antes'='100' AND g->>'relido'='100' AND (g->>'linhas')::integer=2786)<>1 THEN RAISE EXCEPTION 'Gabarito da versao nao validado em 100 por cento'; END IF;
 IF public.conferir_auditoria_tipos_v4(v) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Auditoria de tipos incompleta ou divergente'; END IF;
 INSERT INTO public.perfis_configuracao_ativacoes(perfil_id,versao_ativada,versao_anterior,tipo,autor,motivo,hash_definicao) VALUES(p_perfil,alvo.versao,atual.versao,'ativacao',p_quem,p_motivo,md5(alvo.definicao::text));
 UPDATE public.perfis_configuracao_versoes SET estado='historica' WHERE perfil_id=p_perfil AND versao=atual.versao;
 UPDATE public.perfis_configuracao_versoes SET estado='vigente' WHERE id=alvo.id;
 UPDATE public.perfis_configuracao SET versao=alvo.versao,definicao=alvo.definicao,atualizado_por=p_quem,motivo=p_motivo,updated_at=now() WHERE id=p_perfil;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.ativar_versao_perfil_registrada(uuid,integer,integer,boolean,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ativar_versao_perfil_registrada(uuid,integer,integer,boolean,text,text) TO service_role;