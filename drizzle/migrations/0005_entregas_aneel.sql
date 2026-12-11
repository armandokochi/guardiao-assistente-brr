CREATE TABLE public.entregas_aneel (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  distribuidora text NOT NULL,
  referencia text NOT NULL,
  tipo_laudo text NOT NULL DEFAULT 'Anual',
  layout_id uuid REFERENCES public.layouts_aneel(id),
  abas text[] NOT NULL DEFAULT '{}',
  escolhas jsonb NOT NULL DEFAULT '{}'::jsonb,
  criado_por text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX entregas_aneel_layout_idx ON public.entregas_aneel(layout_id);
ALTER TABLE public.entregas_aneel ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.entregas_aneel TO service_role;
ALTER TABLE public.processamentos_aneel ADD COLUMN entrega_id uuid REFERENCES public.entregas_aneel(id) ON DELETE SET NULL;
CREATE INDEX processamentos_aneel_entrega_idx ON public.processamentos_aneel(entrega_id);