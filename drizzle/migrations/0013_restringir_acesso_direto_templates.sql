REVOKE ALL ON public.templates_de_para, public.correlacoes_templates FROM anon, authenticated;
GRANT ALL ON public.templates_de_para, public.correlacoes_templates TO service_role;