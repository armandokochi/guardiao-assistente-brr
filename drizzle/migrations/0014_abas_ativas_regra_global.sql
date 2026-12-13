CREATE OR REPLACE FUNCTION public.validar_aba_processamento_aneel() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE l public.layouts_aneel; e public.entregas_aneel;
BEGIN
 SELECT * INTO l FROM public.layouts_aneel WHERE id=NEW.layout_id FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Layout indisponível'; END IF;
 IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(l.estrutura) a WHERE a->>'aba'=NEW.aba) OR (l.abas_habilitadas IS NOT NULL AND NOT (NEW.aba=ANY(l.abas_habilitadas))) THEN RAISE EXCEPTION 'Aba desabilitada para preenchimentos'; END IF;
 IF NEW.entrega_id IS NOT NULL THEN
  SELECT * INTO e FROM public.entregas_aneel WHERE id=NEW.entrega_id FOR SHARE;
  IF NOT FOUND OR e.layout_id IS DISTINCT FROM NEW.layout_id OR e.distribuidora IS DISTINCT FROM NEW.distribuidora THEN RAISE EXCEPTION 'Preenchimento incompatível com a entrega'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.validar_aba_processamento_aneel() FROM PUBLIC, anon, authenticated;
COMMENT ON COLUMN public.entregas_aneel.abas IS 'Snapshot histórico da abertura; operações, progresso e conclusão usam as abas atualmente habilitadas do layout, sem apagar histórico.';