DO $$ DECLARE definicao text; BEGIN
 SELECT pg_get_functiondef('public.publicar_documento_indexado(uuid,text,text)'::regprocedure) INTO definicao;
 definicao:=replace(definicao,
 'UPDATE public.documento_indexacoes SET status=''concluido'',erro=NULL WHERE id=p_id;',
 'IF j.meta ? ''buscaId'' THEN
 UPDATE public.documento_buscas SET status=''aceita'',decidido_por=p_usuario,decidido_em=now() WHERE id=(j.meta->>''buscaId'')::uuid AND documento_id=j.documento_id AND status=''pendente'';
 IF NOT FOUND THEN RAISE EXCEPTION ''A sugestão oficial já foi decidida. O documento atual foi preservado.''; END IF;
 END IF;
 UPDATE public.documento_indexacoes SET status=''concluido'',erro=NULL WHERE id=p_id;');
 EXECUTE definicao;
END $$;