CREATE TABLE public.analise_rodadas (
 rodada uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 processamento_id uuid NOT NULL REFERENCES public.processamentos_aneel(id),
 ordem bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 status text NOT NULL DEFAULT 'em_andamento' CHECK (status IN ('em_andamento','concluida')),
 total integer NOT NULL DEFAULT 0 CHECK (total >= 0),
 criado_por text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
GRANT ALL ON public.analise_rodadas TO service_role;
ALTER TABLE public.analise_rodadas ENABLE ROW LEVEL SECURITY;
CREATE INDEX analise_rodadas_processamento_ordem_idx ON public.analise_rodadas(processamento_id, ordem DESC);
INSERT INTO public.analise_rodadas (rodada, processamento_id, status, total, criado_por, created_at)
SELECT rodada, processamento_id, 'concluida', count(*)::integer, max(criado_por), min(created_at)
FROM public.analise_achados GROUP BY rodada, processamento_id ORDER BY min(created_at), rodada;