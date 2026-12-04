CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TABLE public.documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  tipo text NOT NULL DEFAULT 'Outro',
  orgao text,
  versao text,
  data_publicacao date,
  url_origem text,
  arquivo_path text,
  arquivo_nome text,
  texto text NOT NULL DEFAULT '',
  caracteres integer NOT NULL DEFAULT 0,
  criado_por text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.documentos TO service_role;
ALTER TABLE public.documentos ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.documento_versoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  documento_id uuid NOT NULL REFERENCES public.documentos(id) ON DELETE CASCADE,
  versao text,
  data_publicacao date,
  url_origem text,
  arquivo_path text,
  texto text NOT NULL DEFAULT '',
  substituido_por text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.documento_versoes TO service_role;
ALTER TABLE public.documento_versoes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.documento_trechos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  documento_id uuid NOT NULL REFERENCES public.documentos(id) ON DELETE CASCADE,
  ordem integer NOT NULL,
  conteudo text NOT NULL,
  embedding extensions.vector(3072)
);
CREATE INDEX documento_trechos_doc_idx ON public.documento_trechos(documento_id);
GRANT ALL ON public.documento_trechos TO service_role;
ALTER TABLE public.documento_trechos ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.documento_buscas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  documento_id uuid NOT NULL REFERENCES public.documentos(id) ON DELETE CASCADE,
  consulta text NOT NULL,
  sites text[] NOT NULL DEFAULT '{}',
  resultados jsonb NOT NULL DEFAULT '[]'::jsonb,
  candidato jsonb,
  status text NOT NULL DEFAULT 'sem_novidade',
  decidido_por text,
  decidido_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.documento_buscas TO service_role;
ALTER TABLE public.documento_buscas ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.buscar_trechos(consulta extensions.vector(3072), ids uuid[], limite integer)
RETURNS TABLE (documento_id uuid, ordem integer, conteudo text, similaridade double precision)
LANGUAGE sql STABLE
SET search_path = public, extensions
AS $$
  SELECT t.documento_id, t.ordem, t.conteudo, 1 - (t.embedding <=> consulta) AS similaridade
  FROM public.documento_trechos t
  WHERE t.documento_id = ANY(ids) AND t.embedding IS NOT NULL
  ORDER BY t.embedding <=> consulta
  LIMIT limite
$$;
REVOKE EXECUTE ON FUNCTION public.buscar_trechos(extensions.vector, uuid[], integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.buscar_trechos(extensions.vector, uuid[], integer) TO service_role;