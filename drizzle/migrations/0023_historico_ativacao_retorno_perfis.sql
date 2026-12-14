CREATE TABLE public.perfis_configuracao_ativacoes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ordem bigserial NOT NULL UNIQUE,
 perfil_id uuid NOT NULL REFERENCES public.perfis_configuracao(id),
 versao_ativada integer NOT NULL,
 versao_anterior integer NOT NULL,
 tipo text NOT NULL CHECK (tipo IN ('ativacao','retorno')),
 autor text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 motivo text NOT NULL,
 hash_definicao text NOT NULL
);
CREATE INDEX perfis_ativacoes_perfil_ordem_idx ON public.perfis_configuracao_ativacoes(perfil_id, ordem DESC);
REVOKE ALL ON public.perfis_configuracao_ativacoes FROM anon, authenticated;
GRANT SELECT, INSERT ON public.perfis_configuracao_ativacoes TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.perfis_configuracao_ativacoes_ordem_seq TO service_role;
ALTER TABLE public.perfis_configuracao_ativacoes ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.ativar_versao_perfil_registrada(p_perfil uuid,p_esperada integer,p_destino integer,p_confirmado boolean,p_quem text,p_motivo text) RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE atual public.perfis_configuracao%ROWTYPE; alvo public.perfis_configuracao_versoes%ROWTYPE; origem public.perfis_configuracao_versoes%ROWTYPE; v jsonb; cols text[];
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
 IF (SELECT count(*) FROM jsonb_array_elements(v->'gabaritos') g WHERE g->>'versao'=alvo.versao::text AND g->>'antes'='100' AND g->>'relido'='100' AND (g->>'linhas')::integer>0)<>1 THEN RAISE EXCEPTION 'Gabarito da versao nao validado em 100 por cento'; END IF;
 IF jsonb_typeof(v->'celulasV4') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Auditoria ausente'; END IF;
 cols:=ARRAY['IDE_RO_ANALITICO','CD_ODI','CD_SUBODI','CD_CLS_CUSTO','COD_ITEM','CD_NG','CD_CA','FLG_PLPT','QTD','UNIDADE','VL_TOT','DT_LCMTO','CD_PEDIDO','TXT_DOC','NR_TI','NR_TUC','NR_A1','NR_A2','NR_A3','NR_A4','NR_A5','NR_A6','TXT_NOM_FORN','TXT_NF','TXT_ITEMNF','NR_SERIENF','CNPJ_FORN','FLG_DOA_OE','FLG_INCOR_OE','DESCRICAO','Cod_UAR','Codigo da Natureza dos Gasto'];
 IF jsonb_array_length(v->'celulasV4')<>32 OR (SELECT count(DISTINCT c->>0) FROM jsonb_array_elements(v->'celulasV4') c WHERE c->>0=ANY(cols))<>32 OR EXISTS(SELECT 1 FROM jsonb_array_elements(v->'celulasV4') c WHERE jsonb_typeof(c) IS DISTINCT FROM 'array' OR jsonb_array_length(c)<>7 OR c->>5 IS DISTINCT FROM '0' OR c->>6 IS DISTINCT FROM '0' OR (c->>'2')::integer<0 OR (c->>'3')::integer<0 OR (c->>'4')::integer<0 OR (c->>1='vazia' AND c->>2<>'0') OR (c->>1<>'vazia' AND c->>2 IS DISTINCT FROM c->>3)) THEN RAISE EXCEPTION 'Auditoria de tipos incompleta ou divergente'; END IF;
 INSERT INTO public.perfis_configuracao_ativacoes(perfil_id,versao_ativada,versao_anterior,tipo,autor,motivo,hash_definicao) VALUES(p_perfil,alvo.versao,atual.versao,'ativacao',p_quem,p_motivo,md5(alvo.definicao::text));
 UPDATE public.perfis_configuracao_versoes SET estado='historica' WHERE perfil_id=p_perfil AND versao=atual.versao;
 UPDATE public.perfis_configuracao_versoes SET estado='vigente' WHERE id=alvo.id;
 UPDATE public.perfis_configuracao SET versao=alvo.versao,definicao=alvo.definicao,atualizado_por=p_quem,motivo=p_motivo,updated_at=now() WHERE id=p_perfil;
 RETURN true;
END $$;
CREATE FUNCTION public.retornar_versao_perfil_registrada(p_perfil uuid,p_esperada integer,p_evento uuid,p_confirmado boolean,p_quem text,p_motivo text) RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE atual public.perfis_configuracao%ROWTYPE; evento public.perfis_configuracao_ativacoes%ROWTYPE; alvo public.perfis_configuracao_versoes%ROWTYPE;
BEGIN
 IF p_confirmado IS DISTINCT FROM true OR length(trim(coalesce(p_quem,'')))=0 OR length(trim(coalesce(p_motivo,'')))<3 THEN RAISE EXCEPTION 'Confirmacao, autor e motivo obrigatorios'; END IF;
 SELECT * INTO atual FROM public.perfis_configuracao WHERE id=p_perfil FOR UPDATE;
 IF NOT FOUND OR atual.versao IS DISTINCT FROM p_esperada THEN RETURN false; END IF;
 SELECT * INTO evento FROM public.perfis_configuracao_ativacoes WHERE perfil_id=p_perfil ORDER BY ordem DESC LIMIT 1;
 IF NOT FOUND OR evento.id IS DISTINCT FROM p_evento OR evento.tipo<>'ativacao' OR evento.versao_ativada IS DISTINCT FROM atual.versao OR evento.hash_definicao IS DISTINCT FROM md5(atual.definicao::text) THEN RETURN false; END IF;
 SELECT * INTO alvo FROM public.perfis_configuracao_versoes WHERE perfil_id=p_perfil AND versao=evento.versao_anterior;
 IF NOT FOUND THEN RAISE EXCEPTION 'Versao anterior registrada indisponivel'; END IF;
 INSERT INTO public.perfis_configuracao_ativacoes(perfil_id,versao_ativada,versao_anterior,tipo,autor,motivo,hash_definicao) VALUES(p_perfil,alvo.versao,atual.versao,'retorno',p_quem,p_motivo,md5(alvo.definicao::text));
 UPDATE public.perfis_configuracao_versoes SET estado='historica' WHERE perfil_id=p_perfil AND versao=atual.versao;
 UPDATE public.perfis_configuracao_versoes SET estado='vigente' WHERE id=alvo.id;
 UPDATE public.perfis_configuracao SET versao=alvo.versao,definicao=alvo.definicao,atualizado_por=p_quem,motivo=p_motivo,updated_at=now() WHERE id=p_perfil;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.ativar_versao_perfil_registrada(uuid,integer,integer,boolean,text,text),public.retornar_versao_perfil_registrada(uuid,integer,uuid,boolean,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ativar_versao_perfil_registrada(uuid,integer,integer,boolean,text,text),public.retornar_versao_perfil_registrada(uuid,integer,uuid,boolean,text,text) TO service_role;