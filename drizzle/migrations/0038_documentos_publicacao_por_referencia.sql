ALTER TABLE public.documentos ADD COLUMN indexacao_id uuid;
ALTER TABLE public.documento_versoes ADD COLUMN indexacao_id uuid;
CREATE INDEX documentos_indexacao_idx ON public.documentos(indexacao_id);
CREATE INDEX documento_versoes_indexacao_idx ON public.documento_versoes(indexacao_id);
CREATE INDEX documento_trechos_doc_ordem_idx ON public.documento_trechos(documento_id,ordem);
CREATE OR REPLACE FUNCTION public.publicar_documento_indexado(p_id uuid,p_usuario text,p_texto text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE j public.documento_indexacoes; atual public.documentos; caminho text;
BEGIN
 SELECT * INTO j FROM public.documento_indexacoes WHERE id=p_id AND usuario_id=p_usuario FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Indexação indisponível'; END IF;
 IF j.status='concluido' THEN RETURN j.documento_id; END IF;
 IF j.status<>'preparado' OR j.concluido<>j.total OR (SELECT count(*) FROM public.documento_indexacao_trechos WHERE indexacao_id=p_id)<>CEIL(j.caracteres::numeric/1800)::integer THEN RAISE EXCEPTION 'Indexação incompleta'; END IF;
 IF j.caracteres<=300000 AND public.documento_comprimento_utf16(p_texto)<>j.caracteres THEN RAISE EXCEPTION 'Texto integral incompleto'; END IF;
 IF length(p_texto)>300000 THEN RAISE EXCEPTION 'Texto deve permanecer no armazenamento'; END IF;
 caminho:='indexacoes/'||p_usuario||'/'||p_id;
 IF j.substitui THEN
  SELECT * INTO atual FROM public.documentos WHERE id=j.documento_id FOR UPDATE;
  IF NOT FOUND OR atual.updated_at IS DISTINCT FROM j.esperada THEN RAISE EXCEPTION 'Documento alterado por outra pessoa. A versão atual foi preservada.'; END IF;
  INSERT INTO public.documento_versoes(documento_id,versao,data_publicacao,url_origem,arquivo_path,texto,texto_path,indexacao_id,substituido_por) VALUES(atual.id,atual.versao,atual.data_publicacao,atual.url_origem,atual.arquivo_path,atual.texto,atual.texto_path,atual.indexacao_id,p_usuario);
 ELSE
  INSERT INTO public.documentos(id,nome,tipo,criado_por) VALUES(j.documento_id,j.meta->>'nome',j.meta->>'tipo',p_usuario);
 END IF;
 UPDATE public.documentos SET nome=j.meta->>'nome',tipo=j.meta->>'tipo',orgao=j.meta->>'orgao',versao=j.meta->>'versao',data_publicacao=(j.meta->>'data_publicacao')::date,url_origem=j.meta->>'url_origem',arquivo_path=j.meta->'arquivoEnviado'->>'path',arquivo_nome=j.meta->'arquivoEnviado'->>'nome',texto=p_texto,texto_path=caminho,indexacao_id=p_id,caracteres=j.caracteres,updated_at=now() WHERE id=j.documento_id;
 IF j.meta ? 'buscaId' THEN
 UPDATE public.documento_buscas SET status='aceita',decidido_por=p_usuario,decidido_em=now() WHERE id=(j.meta->>'buscaId')::uuid AND documento_id=j.documento_id AND status='pendente';
 IF NOT FOUND THEN RAISE EXCEPTION 'A sugestão oficial já foi decidida. O documento atual foi preservado.'; END IF;
 END IF;
 UPDATE public.documento_indexacoes SET status='concluido',erro=NULL WHERE id=p_id;
 RETURN j.documento_id;
END $$;
REVOKE ALL ON FUNCTION public.publicar_documento_indexado(uuid,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.publicar_documento_indexado(uuid,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.buscar_trechos(consulta extensions.vector,ids uuid[],limite integer) RETURNS TABLE(documento_id uuid,ordem integer,conteudo text,similaridade double precision) LANGUAGE plpgsql STABLE SET search_path=public,extensions AS $$
DECLARE ativos uuid[]; n integer:=greatest(1,least(coalesce(limite,60),60));
BEGIN
 PERFORM extensions.vector_dims(consulta);
 PERFORM set_config('hnsw.ef_search','120',true);
 PERFORM set_config('hnsw.iterative_scan','strict_order',true);
 SELECT array_agg(d.indexacao_id) INTO ativos FROM public.documentos d WHERE d.id=ANY(ids) AND d.indexacao_id IS NOT NULL;
 RETURN QUERY WITH candidatos AS MATERIALIZED (
 SELECT t.indexacao_id,t.ordem FROM public.documento_indexacao_trechos t
 WHERE t.indexacao_id=ANY(ativos) AND t.embedding IS NOT NULL
 ORDER BY t.embedding::extensions.halfvec(3072) <=> consulta::extensions.halfvec(3072) LIMIT n*2
 ), encontrados AS (
 SELECT d.id AS doc,t.ordem AS pos,t.conteudo AS txt,1-(t.embedding <=> consulta) AS score
 FROM candidatos c JOIN public.documento_indexacao_trechos t ON t.indexacao_id=c.indexacao_id AND t.ordem=c.ordem
 JOIN public.documentos d ON d.indexacao_id=t.indexacao_id WHERE d.id=ANY(ids)
 UNION ALL
 SELECT t.documento_id,t.ordem,t.conteudo,1-(t.embedding <=> consulta)
 FROM public.documento_trechos t JOIN public.documentos d ON d.id=t.documento_id
 WHERE d.id=ANY(ids) AND d.indexacao_id IS NULL AND t.embedding IS NOT NULL
 ) SELECT e.doc,e.pos,e.txt,e.score FROM encontrados e ORDER BY e.score DESC,e.doc,e.pos LIMIT n;
END $$;
REVOKE ALL ON FUNCTION public.buscar_trechos(extensions.vector,uuid[],integer) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.buscar_trechos(extensions.vector,uuid[],integer) TO service_role;
CREATE FUNCTION public.amostra_documento(p_id uuid) RETURNS TABLE(conteudo text) LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT t.conteudo FROM public.documento_indexacao_trechos t JOIN public.documentos d ON d.indexacao_id=t.indexacao_id WHERE d.id=p_id ORDER BY t.ordem LIMIT 50
$$;
REVOKE ALL ON FUNCTION public.amostra_documento(uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.amostra_documento(uuid) TO service_role;
CREATE FUNCTION public.limpar_trechos_legados(p_documento uuid) RETURNS integer LANGUAGE plpgsql SET search_path=public AS $$
DECLARE n integer;
BEGIN
 PERFORM 1 FROM public.documentos WHERE id=p_documento AND indexacao_id IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN 0; END IF;
 DELETE FROM public.documento_trechos WHERE id IN (SELECT id FROM public.documento_trechos WHERE documento_id=p_documento ORDER BY id LIMIT 100);
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.limpar_trechos_legados(uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.limpar_trechos_legados(uuid) TO service_role;
COMMENT ON COLUMN public.documentos.indexacao_id IS 'Active completed index; null retains legacy chunks. Archived indexes are preserved.';
