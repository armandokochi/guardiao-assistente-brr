CREATE FUNCTION public.documento_comprimento_utf16(p_texto text) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT coalesce(sum(CASE WHEN ascii(c)>65535 THEN 2 ELSE 1 END),0)::integer FROM regexp_split_to_table(p_texto,'') c $$;
REVOKE EXECUTE ON FUNCTION public.documento_comprimento_utf16(text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.documento_comprimento_utf16(text) TO service_role;
DO $$ DECLARE definicao text; BEGIN
 SELECT pg_get_functiondef('public.publicar_documento_indexado(uuid,text,text)'::regprocedure) INTO definicao;
 definicao:=replace(definicao,'length(p_texto)<>j.caracteres','public.documento_comprimento_utf16(p_texto)<>j.caracteres');
 EXECUTE definicao;
END $$;