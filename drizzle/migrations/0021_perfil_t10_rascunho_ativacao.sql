ALTER TABLE public.perfis_configuracao_versoes ADD COLUMN estado text NOT NULL DEFAULT 'historica', ADD COLUMN origem_versao integer, ADD COLUMN validacao jsonb;
COMMENT ON COLUMN public.perfis_configuracao_versoes.estado IS 'historica, rascunho_t10 ou aprovada_t10; a versao vigente permanece em perfis_configuracao. Remover estas colunas e a funcao adicionar-perfil-t10 reverte a extensao sem modificar definicoes anteriores.';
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
   IF ativa.estado<>'aprovada_t10' OR ativa.origem_versao IS DISTINCT FROM p_destino THEN RAISE EXCEPTION 'Retorno permitido somente para a origem T10'; END IF;
 ELSE
   IF alvo.estado NOT IN ('rascunho_t10','aprovada_t10') OR alvo.origem_versao IS DISTINCT FROM atual.versao OR alvo.validacao IS NULL THEN RAISE EXCEPTION 'Rascunho T10 sem origem ou validacao'; END IF;
   UPDATE public.perfis_configuracao_versoes SET estado='aprovada_t10' WHERE id=alvo.id;
 END IF;
 UPDATE public.perfis_configuracao SET versao=alvo.versao, definicao=alvo.definicao, atualizado_por=p_quem, motivo=CASE WHEN p_retorno THEN 'Retorno confirmado para a versao de origem T10' ELSE 'Ativacao T10 explicitamente confirmada' END, updated_at=now() WHERE id=p_perfil;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.selecionar_versao_perfil_t10(uuid,integer,integer,boolean,text,boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.selecionar_versao_perfil_t10(uuid,integer,integer,boolean,text,boolean) TO service_role;