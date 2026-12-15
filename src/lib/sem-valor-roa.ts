/** Image-approved absence policy; applied at presentation/export, never to calculation inputs. */
export type IndicacaoSemValor = "N/A" | "Vazio";
export const CAMPOS_SEM_VALOR_ROA: Readonly<Record<string, IndicacaoSemValor>> = Object.freeze({
  IDE_RO_ANALITICO: "N/A", CD_ODI: "N/A", CD_SUBODI: "N/A", CD_CLS_CUSTO: "N/A",
  COD_ITEM: "Vazio", CD_NG: "N/A", CD_CA: "Vazio", FLG_PLPT: "Vazio",
  QTD: "N/A", UNIDADE: "Vazio", VL_TOT: "N/A", DT_LCMTO: "N/A",
  CD_PEDIDO: "Vazio", TXT_DOC: "N/A", NR_TI: "N/A", NR_TUC: "Vazio",
  NR_A1: "Vazio", NR_A2: "Vazio", NR_A3: "Vazio", NR_A4: "Vazio", NR_A5: "Vazio", NR_A6: "Vazio",
  DESCRICAO: "N/A", Cod_UAR: "Vazio", CodigodaNaturezadosGasto: "N/A",
});
const normalizar = (s: string) => s.replace(/\s+/g, "").toUpperCase();

export function indicacaoSemValorRoa(nomePerfil: string, aba: string, codigo: string): IndicacaoSemValor | undefined {
  if (aba.trim().toUpperCase() !== "ROA" || !/^ROA\s*·\s*padrão\s+v4$/i.test(nomePerfil.trim())) return undefined;
  return Object.entries(CAMPOS_SEM_VALOR_ROA).find(([c]) => normalizar(c) === normalizar(codigo))?.[1];
}

export function valorSemDadoPrevia(aba: string, valor: unknown, indicacao?: IndicacaoSemValor): unknown {
  if (aba.trim().toUpperCase() !== "ROA" || !indicacao) return valor;
  const vazio = valor == null || (typeof valor === "string" && valor.trim() === "");
  return vazio ? (indicacao === "N/A" ? "N/A" : null) : valor;
}
/** Persisted per-field policy; empty maps preserve every historical export. */
export type PoliticaSemValor = Record<string, IndicacaoSemValor>;
export type PoliticasSemValor = Record<string, PoliticaSemValor>;
export function politicaDoMapa(mapa: unknown): PoliticaSemValor {
  if (!Array.isArray(mapa)) return {};
  const out: PoliticaSemValor = {};
  for (const m of mapa) if (m && typeof m.codigo === "string" && (m.semValorSaida === "N/A" || m.semValorSaida === "Vazio")) {
    const esperado = Object.entries(CAMPOS_SEM_VALOR_ROA).find(([c]) => normalizar(c) === normalizar(m.codigo))?.[1];
    if (esperado && esperado === m.semValorSaida) out[m.codigo] = esperado;
  }
  return out;
}
const indicesPolitica = new WeakMap<PoliticaSemValor, Map<string, IndicacaoSemValor>>();
export function valorExportacaoRoa(aba: string, codigo: string, valor: unknown, politica?: PoliticaSemValor): unknown {
  if (!politica || aba.trim().toUpperCase() !== "ROA") return valor;
  let indice = indicesPolitica.get(politica);
  if (!indice) { indice = new Map(Object.entries(politica).map(([c, v]) => [normalizar(c), v])); indicesPolitica.set(politica, indice); }
  const indicacao = indice.get(normalizar(codigo));
  return valorSemDadoPrevia(aba, valor, indicacao);
}

/** Derive only the 25 approved absence flags; never rewrite rules or output types. */
export function acrescentarPoliticaSemValor<T extends { campos: { codigo: string; semValorSaida?: IndicacaoSemValor | undefined }[] }>(origem: T): T {
  const destino = structuredClone(origem);
  for (const c of destino.campos) {
    const indicacao = Object.entries(CAMPOS_SEM_VALOR_ROA).find(([k]) => normalizar(k) === normalizar(c.codigo))?.[1];
    if (indicacao) c.semValorSaida = indicacao;
  }
  return destino;
}
