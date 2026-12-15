-- Piloto da Opção B (processamento no banco). Aplicado SOMENTE em banco PostgreSQL isolado de teste;
-- não é migração do Lovable Cloud. Regras: chave repetida bloqueia, IDs aprovados preservados,
-- novas linhas a partir do maior ID + 1, conflito real bloqueia acima de 500, nada aprovado é alterado.
CREATE TABLE piloto_entregas_modo (
  entrega_id uuid PRIMARY KEY,
  modo text NOT NULL DEFAULT 'navegador' CHECK (modo IN ('navegador', 'banco'))
);
CREATE TABLE piloto_linhas (
  lote_id uuid NOT NULL,
  ide bigint,
  chave text NOT NULL,
  impressao bytea NOT NULL,          -- 128 bits sobre as 31 colunas, sem IDE
  vl_tot numeric,
  linha jsonb NOT NULL,
  aprovada boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX piloto_linhas_chave ON piloto_linhas (lote_id, chave) WHERE aprovada;
CREATE UNIQUE INDEX piloto_linhas_ide ON piloto_linhas (lote_id, ide) WHERE aprovada;
CREATE TABLE piloto_novas (lote_id uuid NOT NULL, chave text NOT NULL, impressao bytea NOT NULL, vl_tot numeric, linha jsonb NOT NULL);
CREATE INDEX piloto_novas_lote ON piloto_novas (lote_id, chave);

-- Aprovadas nunca mudam.
CREATE FUNCTION piloto_protege_aprovadas() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.aprovada THEN RAISE EXCEPTION 'Linha aprovada não pode ser removida'; END IF;
  IF TG_OP = 'UPDATE' AND OLD.aprovada THEN RAISE EXCEPTION 'Linha aprovada não pode ser alterada'; END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
CREATE TRIGGER piloto_linhas_protege BEFORE UPDATE OR DELETE ON piloto_linhas FOR EACH ROW EXECUTE FUNCTION piloto_protege_aprovadas();

-- Confere e complementa: chave repetida nas novas bloqueia; conflito real (mesma chave, impressão diferente)
-- bloqueia acima de 500 ou sem decisão; chaves iguais com mesma impressão são mantidas; o resto recebe maior ID + 1.
CREATE FUNCTION piloto_complementar(p_lote uuid, p_decididas text[] DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE rep bigint; conf bigint; pend bigint; base bigint; ins bigint;
BEGIN
  SELECT count(*) INTO rep FROM (SELECT chave FROM piloto_novas WHERE lote_id = p_lote GROUP BY chave HAVING count(*) > 1) d;
  IF rep > 0 THEN RETURN jsonb_build_object('bloqueado', 'chave repetida', 'chaves', rep); END IF;
  SELECT count(*) INTO conf FROM piloto_novas n JOIN piloto_linhas a ON a.lote_id = n.lote_id AND a.chave = n.chave AND a.aprovada
    WHERE n.lote_id = p_lote AND a.impressao <> n.impressao;
  IF conf > 500 THEN RETURN jsonb_build_object('bloqueado', 'conflitos acima de 500', 'conflitos', conf); END IF;
  SELECT count(*) INTO pend FROM piloto_novas n JOIN piloto_linhas a ON a.lote_id = n.lote_id AND a.chave = n.chave AND a.aprovada
    WHERE n.lote_id = p_lote AND a.impressao <> n.impressao AND NOT (n.chave = ANY (p_decididas));
  IF pend > 0 THEN RETURN jsonb_build_object('bloqueado', 'conflitos sem decisão', 'conflitos', conf, 'pendentes', pend); END IF;
  SELECT COALESCE(max(ide), 0) INTO base FROM piloto_linhas WHERE lote_id = p_lote AND aprovada;
  INSERT INTO piloto_linhas (lote_id, ide, chave, impressao, vl_tot, linha, aprovada)
    SELECT p_lote, base + row_number() OVER (ORDER BY n.ctid), n.chave, n.impressao, n.vl_tot, n.linha, true
    FROM piloto_novas n WHERE n.lote_id = p_lote
      AND NOT EXISTS (SELECT 1 FROM piloto_linhas a WHERE a.lote_id = n.lote_id AND a.chave = n.chave AND a.aprovada);
  GET DIAGNOSTICS ins = ROW_COUNT;
  DELETE FROM piloto_novas WHERE lote_id = p_lote;
  RETURN jsonb_build_object('inseridas', ins, 'conflitos', conf, 'primeiro', base + 1, 'ultimo', base + ins);
END $$;

-- Conferência antes do download: IDE contínuo 1..n, contagem e soma de VL_TOT.
CREATE FUNCTION piloto_conferir(p_lote uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object('linhas', count(*), 'min', min(ide), 'max', max(ide), 'vl_tot', COALESCE(sum(vl_tot), 0),
    'continuo', count(*) = 0 OR (min(ide) = 1 AND max(ide) = count(*)))
  FROM piloto_linhas WHERE lote_id = p_lote AND aprovada
$$;
