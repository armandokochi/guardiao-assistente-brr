ALTER TABLE public.documentos ADD COLUMN padroes_processos text[] NOT NULL DEFAULT '{}'::text[], ADD COLUMN padroes_versao integer NOT NULL DEFAULT 0;
UPDATE public.documentos SET padroes_processos = ARRAY['formatacao','analise']::text[];
ALTER TABLE public.documentos ADD CONSTRAINT documentos_padrao_processos_validos CHECK (padroes_processos <@ ARRAY['formatacao','analise','assistente']::text[]), ADD CONSTRAINT documentos_padrao_versao_valida CHECK (padroes_versao >= 0);
GRANT ALL ON public.documentos TO service_role;
CREATE FUNCTION public.salvar_documentos_padrao(p_itens jsonb) RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
DECLARE item jsonb; doc public.documentos; ids uuid[] := '{}'::uuid[]; processos text[];
BEGIN
 IF jsonb_typeof(p_itens) IS DISTINCT FROM 'array' OR jsonb_array_length(p_itens) > 1000 THEN RAISE EXCEPTION 'Lista de documentos inválida.'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_itens) ORDER BY value->>'id' LOOP
  IF (item->>'id')::uuid = ANY(ids) THEN RAISE EXCEPTION 'Documento repetido.'; END IF;
  ids := array_append(ids, (item->>'id')::uuid);
  SELECT * INTO doc FROM public.documentos WHERE id = (item->>'id')::uuid FOR UPDATE;
  IF NOT FOUND OR doc.padroes_versao IS DISTINCT FROM (item->>'versao')::integer THEN RAISE EXCEPTION 'Os documentos foram alterados por outra pessoa. Recarregue antes de salvar.'; END IF;
  IF jsonb_typeof(item->'processos') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Marcações inválidas.'; END IF;
  SELECT coalesce(array_agg(DISTINCT value), '{}'::text[]) INTO processos FROM jsonb_array_elements_text(item->'processos');
  IF NOT processos <@ ARRAY['formatacao','analise','assistente']::text[] THEN RAISE EXCEPTION 'Processo inválido.'; END IF;
  UPDATE public.documentos SET padroes_processos=processos, padroes_versao=padroes_versao+1 WHERE id=doc.id;
 END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.salvar_documentos_padrao(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.salvar_documentos_padrao(jsonb) TO service_role;