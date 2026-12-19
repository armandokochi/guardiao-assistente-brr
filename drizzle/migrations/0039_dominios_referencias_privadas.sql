ALTER TABLE public.tabelas_dominio ADD COLUMN referencia_partes jsonb;
ALTER TABLE public.tabelas_dominio_versoes ADD COLUMN referencia_partes jsonb;
CREATE OR REPLACE FUNCTION public.salvar_tabela_dominio_referencia(p_id uuid, p_esperada integer, p_nome text, p_descricao text, p_chaves text[], p_resultados text[], p_referencia jsonb, p_autor text, p_motivo text)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_id uuid; v_versao integer;
BEGIN
  IF p_esperada < 0 OR length(trim(p_motivo)) < 3 OR p_referencia IS NULL OR jsonb_typeof(p_referencia) <> 'object' THEN RAISE EXCEPTION 'Referencia ou motivo invalido'; END IF;
  IF p_id IS NULL THEN
    IF p_esperada <> 0 THEN RAISE EXCEPTION 'Versao invalida'; END IF;
    INSERT INTO public.tabelas_dominio(nome, descricao, colunas, colunas_chave, colunas_resultado, linhas, versao, atualizado_por, motivo, referencia_partes)
    VALUES(p_nome,p_descricao,p_chaves || p_resultados,p_chaves,p_resultados,'[]'::jsonb,1,p_autor,p_motivo,p_referencia) RETURNING id,versao INTO v_id,v_versao;
  ELSE
    UPDATE public.tabelas_dominio SET nome=p_nome,descricao=p_descricao,colunas=p_chaves || p_resultados,colunas_chave=p_chaves,colunas_resultado=p_resultados,linhas='[]'::jsonb,referencia_partes=p_referencia,versao=versao+1,atualizado_por=p_autor,motivo=p_motivo,updated_at=now()
    WHERE id=p_id AND versao=p_esperada RETURNING id,versao INTO v_id,v_versao;
    IF v_id IS NULL THEN RAISE EXCEPTION 'A tabela foi alterada por outra pessoa'; END IF;
  END IF;
  INSERT INTO public.tabelas_dominio_versoes(tabela_id,versao,colunas,colunas_chave,colunas_resultado,linhas,criado_por,motivo,referencia_partes)
  VALUES(v_id,v_versao,p_chaves || p_resultados,p_chaves,p_resultados,'[]'::jsonb,p_autor,p_motivo,p_referencia);
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.salvar_tabela_dominio_referencia(uuid,integer,text,text,text[],text[],jsonb,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.salvar_tabela_dominio_referencia(uuid,integer,text,text,text[],text[],jsonb,text,text) TO service_role;