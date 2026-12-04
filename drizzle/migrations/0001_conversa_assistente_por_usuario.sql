CREATE TABLE public.assistente_conversas (
 user_id uuid PRIMARY KEY,
 geracao uuid NOT NULL DEFAULT gen_random_uuid(),
 revisao integer NOT NULL DEFAULT 0,
 mensagens jsonb NOT NULL DEFAULT '[]'::jsonb,
 documentos uuid[] NOT NULL DEFAULT '{}',
 pendente uuid,
 erro text,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.assistente_conversas TO authenticated;
GRANT ALL ON public.assistente_conversas TO service_role;
ALTER TABLE public.assistente_conversas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Ler propria conversa" ON public.assistente_conversas FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Criar propria conversa" ON public.assistente_conversas FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Atualizar propria conversa" ON public.assistente_conversas FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);