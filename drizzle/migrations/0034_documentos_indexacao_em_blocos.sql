ALTER TABLE public.documentos ADD COLUMN texto_path text;
ALTER TABLE public.documento_versoes ADD COLUMN texto_path text;
CREATE TABLE public.documento_indexacoes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), usuario_id text NOT NULL, documento_id uuid NOT NULL,
 substitui boolean NOT NULL, esperada timestamptz, meta jsonb NOT NULL, partes jsonb NOT NULL,
 caracteres integer NOT NULL CHECK(caracteres BETWEEN 1 AND 60000000), total integer NOT NULL CHECK(total BETWEEN 1 AND 667),
 concluido integer NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'preparado' CHECK(status IN ('preparado','executando','pausado','concluido')),
 erro text, lease uuid, lease_em timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.documento_indexacoes TO service_role;
ALTER TABLE public.documento_indexacoes ENABLE ROW LEVEL SECURITY;
CREATE INDEX documento_indexacoes_usuario_idx ON public.documento_indexacoes(usuario_id,created_at DESC);
CREATE INDEX documento_indexacoes_documento_idx ON public.documento_indexacoes(documento_id);
CREATE TABLE public.documento_indexacao_trechos (
 indexacao_id uuid NOT NULL REFERENCES public.documento_indexacoes(id) ON DELETE CASCADE,
 ordem integer NOT NULL, conteudo text NOT NULL, embedding extensions.vector(3072) NOT NULL,
 PRIMARY KEY(indexacao_id,ordem)
);
GRANT ALL ON public.documento_indexacao_trechos TO service_role;
ALTER TABLE public.documento_indexacao_trechos ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.confirmar_bloco_documento(p_id uuid,p_lease uuid,p_bloco integer,p_trechos jsonb) RETURNS boolean LANGUAGE plpgsql SET search_path=public,extensions AS $$
DECLARE j public.documento_indexacoes; n integer; item jsonb; pos integer:=0;
BEGIN
 SELECT * INTO j FROM public.documento_indexacoes WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR j.status<>'executando' OR j.lease IS DISTINCT FROM p_lease OR j.concluido<>p_bloco THEN RETURN false; END IF;
 n:=LEAST(50,CEIL((j.caracteres-p_bloco*90000)::numeric/1800)::integer);
 IF jsonb_typeof(p_trechos)<>'array' OR jsonb_array_length(p_trechos)<>n THEN RAISE EXCEPTION 'Bloco incompleto'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_trechos) LOOP
  IF length(item->>'conteudo') NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Trecho inválido'; END IF;
  INSERT INTO public.documento_indexacao_trechos VALUES(p_id,p_bloco*50+pos,item->>'conteudo',(item->>'embedding')::extensions.vector(3072)); pos:=pos+1;
 END LOOP;
 UPDATE public.documento_indexacoes SET concluido=concluido+1,lease=NULL,lease_em=NULL,status='preparado',erro=NULL WHERE id=p_id;
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.publicar_documento_indexado(p_id uuid,p_usuario text,p_texto text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE j public.documento_indexacoes; atual public.documentos; caminho text;
BEGIN
 SELECT * INTO j FROM public.documento_indexacoes WHERE id=p_id AND usuario_id=p_usuario FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Indexação indisponível'; END IF;
 IF j.status='concluido' THEN RETURN j.documento_id; END IF;
 IF j.status<>'preparado' OR j.concluido<>j.total OR (SELECT count(*) FROM public.documento_indexacao_trechos WHERE indexacao_id=p_id)<>CEIL(j.caracteres::numeric/1800)::integer THEN RAISE EXCEPTION 'Indexação incompleta'; END IF;
 IF j.caracteres<=300000 AND length(p_texto)<>j.caracteres THEN RAISE EXCEPTION 'Texto integral incompleto'; END IF;
 IF length(p_texto)>300000 THEN RAISE EXCEPTION 'Texto deve permanecer no armazenamento'; END IF;
 caminho:='indexacoes/'||p_usuario||'/'||p_id;
 IF j.substitui THEN
  SELECT * INTO atual FROM public.documentos WHERE id=j.documento_id FOR UPDATE;
  IF NOT FOUND OR atual.updated_at IS DISTINCT FROM j.esperada THEN RAISE EXCEPTION 'Documento alterado por outra pessoa. A versão atual foi preservada.'; END IF;
  INSERT INTO public.documento_versoes(documento_id,versao,data_publicacao,url_origem,arquivo_path,texto,texto_path,substituido_por) VALUES(atual.id,atual.versao,atual.data_publicacao,atual.url_origem,atual.arquivo_path,atual.texto,atual.texto_path,p_usuario);
 ELSE
  INSERT INTO public.documentos(id,nome,tipo,criado_por) VALUES(j.documento_id,j.meta->>'nome',j.meta->>'tipo',p_usuario);
 END IF;
 UPDATE public.documentos SET nome=j.meta->>'nome',tipo=j.meta->>'tipo',orgao=j.meta->>'orgao',versao=j.meta->>'versao',data_publicacao=(j.meta->>'data_publicacao')::date,url_origem=j.meta->>'url_origem',arquivo_path=j.meta->'arquivoEnviado'->>'path',arquivo_nome=j.meta->'arquivoEnviado'->>'nome',texto=p_texto,texto_path=caminho,caracteres=j.caracteres,updated_at=now() WHERE id=j.documento_id;
 DELETE FROM public.documento_trechos WHERE documento_id=j.documento_id;
 INSERT INTO public.documento_trechos(documento_id,ordem,conteudo,embedding) SELECT j.documento_id,ordem,conteudo,embedding FROM public.documento_indexacao_trechos WHERE indexacao_id=p_id;
 UPDATE public.documento_indexacoes SET status='concluido',erro=NULL WHERE id=p_id;
 DELETE FROM public.documento_indexacao_trechos WHERE indexacao_id=p_id;
 RETURN j.documento_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.confirmar_bloco_documento(uuid,uuid,integer,jsonb),public.publicar_documento_indexado(uuid,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.confirmar_bloco_documento(uuid,uuid,integer,jsonb),public.publicar_documento_indexado(uuid,text,text) TO service_role;