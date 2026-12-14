import type { ItemMapa } from "./formatacao";

export type CategoriaAvisoROA = "C6" | "C12" | "DC";
export type ReferenciaAvisoROA = { registro: number; arquivo: string; aba: string; linhaExcel?: number };
export type EvidenciaAvisoROA = { categoria: CategoriaAvisoROA; campos: string[]; referencia: ReferenciaAvisoROA; documento: unknown; valor: unknown; natureza?: unknown; indicador?: unknown; complementoReconhecido?: boolean; agrupado?: boolean };
const curto = (v: unknown) => String(v ?? "").slice(0, 80).replace(/[\r\n]/g, " ");
const moeda = (v: unknown) => typeof v === "number" && Number.isFinite(v) ? `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "indisponível";

/** Only mappings explicitly attributed to the ROA profile opt into these diagnostics. */
export function campoDoPerfilROA(aba: string, mapa: ItemMapa[], codigo: string): boolean {
  return aba === "ROA" && ["CD_CA", "COD_ITEM", "QTD", "VL_TOT"].includes(codigo) && /^Proposta do perfil ROA · padrão(?: v\d+)?:/.test(mapa.find(m => m.codigo === codigo)?.justificativa ?? "");
}

/** Fixed categories, complete counters and ten bounded examples; never stores the full occurrence list. */
export function criarAvisosROA() {
  const grupos = new Map<CategoriaAvisoROA, { total: number; exemplos: string[]; valor: number; indisponiveis: number; campos: Set<string> }>();
  function adicionar(e: EvidenciaAvisoROA) {
    const g = grupos.get(e.categoria) ?? { total: 0, exemplos: [], valor: 0, indisponiveis: 0, campos: new Set<string>() };
    g.total++; e.campos.forEach(c => g.campos.add(c));
    if (typeof e.valor === "number" && Number.isFinite(e.valor)) g.valor += e.valor; else g.indisponiveis++;
    if (g.exemplos.length < 10) {
      const r = e.referencia;
      const local = `registro nº ${r.registro} da base${r.linhaExcel !== undefined ? `, linha do Excel ${r.linhaExcel}` : ""}; arquivo/parte ${curto(r.arquivo)}, aba ${curto(r.aba)}${e.documento != null && String(e.documento) !== "" ? `; TXT_DOC ${curto(e.documento)}` : ""}`;
      const causa = e.categoria === "C6" ? `natureza ${curto(e.natureza)}; ${e.complementoReconhecido ? "CA 5 por complemento NAT.18x sem correspondência" : "CA 5 por falta de complemento NAT.18x"}; Premissa (validar)` : e.categoria === "C12" ? "material sem código informado e sem código encontrado no complemento; COD_ITEM mantido vazio" : `indicador D/C ausente ou inválido; encontrado: ${e.indicador == null || String(e.indicador).trim() === "" ? "ausente" : `\"${curto(e.indicador)}\"`}; campos afetados: ${e.campos.join(" / ")}; valores mantidos vazios`;
      g.exemplos.push(`${local}; ${causa}; valor afetado: ${moeda(e.valor)}${e.agrupado ? " por registro (resultado agrupado; valor não repartido)" : ""}.`);
    }
    grupos.set(e.categoria, g);
  }
  function textos(): string[] {
    return [...grupos].map(([categoria, g]) => `${[...g.campos].sort().join(" / ")}: ${categoria === "DC" ? "indicador D/C ausente ou inválido" : categoria === "C6" ? "Premissa de fallback CA 5" : "Material sem código"}; ${g.total} registro(s) afetado(s); valor conhecido: ${moeda(g.valor)}${g.indisponiveis ? `; ${g.indisponiveis} valor(es) indisponível(is)` : ""}. ${g.exemplos.join(" ")} ${g.total > g.exemplos.length ? `${g.total - g.exemplos.length} registro(s) não detalhado(s). ` : ""}Até 10 exemplos por categoria; lista completa reservada à etapa de críticas (P5).`);
  }
  return { adicionar, textos };
}