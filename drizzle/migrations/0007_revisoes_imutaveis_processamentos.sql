ALTER TABLE public.processamentos_aneel ADD COLUMN processamento_anterior_id uuid REFERENCES public.processamentos_aneel(id);
CREATE INDEX processamentos_aneel_anterior_idx ON public.processamentos_aneel(processamento_anterior_id);
ALTER TABLE public.entrega_justificativas ADD COLUMN aprovado_user_id uuid;
CREATE OR REPLACE FUNCTION public.confirmar_correcao_aneel(p_achado uuid, p_path_anterior text, p_path_novo text, p_cobertura jsonb, p_aceitar boolean, p_valor jsonb, p_user text) RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_processamento uuid;
BEGIN
 SELECT processamento_id INTO v_processamento FROM public.analise_achados WHERE id = p_achado AND status = 'pendente' FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF p_aceitar THEN
  UPDATE public.processamentos_aneel SET dados_path = p_path_novo, cobertura = p_cobertura WHERE id = v_processamento AND dados_path = p_path_anterior;
  IF NOT FOUND THEN RETURN false; END IF;
 END IF;
 UPDATE public.analise_achados SET status = CASE WHEN p_aceitar THEN 'aceito' ELSE 'recusado' END, valor_final = p_valor, decidido_por = p_user, decidido_em = now() WHERE id = p_achado;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.confirmar_correcao_aneel(uuid,text,text,jsonb,boolean,jsonb,text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirmar_correcao_aneel(uuid,text,text,jsonb,boolean,jsonb,text) TO service_role;