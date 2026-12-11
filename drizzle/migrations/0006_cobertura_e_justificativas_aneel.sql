ALTER TABLE public.processamentos_aneel ADD COLUMN cobertura jsonb, ADD COLUMN chaves_complementacao text[] NOT NULL DEFAULT '{}';
CREATE TABLE public.entrega_justificativas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 entrega_id uuid NOT NULL REFERENCES public.entregas_aneel(id) ON DELETE CASCADE,
 aba text NOT NULL,
 coluna text NOT NULL DEFAULT '',
 justificativa text NOT NULL,
 aprovado_por text NOT NULL,
 aprovado_em timestamptz NOT NULL DEFAULT now(),
 UNIQUE(entrega_id, aba, coluna)
);
GRANT ALL ON public.entrega_justificativas TO service_role;
ALTER TABLE public.entrega_justificativas ENABLE ROW LEVEL SECURITY;
CREATE INDEX entrega_justificativas_entrega_id_idx ON public.entrega_justificativas(entrega_id);
COMMENT ON COLUMN public.entrega_justificativas.coluna IS 'Empty string means the whole tab is not applicable; otherwise dispenses blank cells of this destination column. Values remain blank.';