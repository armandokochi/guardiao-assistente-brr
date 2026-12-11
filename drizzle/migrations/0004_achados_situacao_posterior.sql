ALTER TABLE public.analise_achados ADD COLUMN valor_base_posterior jsonb;
ALTER TABLE public.analise_achados ADD COLUMN situacao_posterior text;
ALTER TABLE public.analise_achados ADD COLUMN verificado_em timestamptz;