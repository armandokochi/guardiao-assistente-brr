import type { AchadoNovo } from "./analise-aneel";
import type { Linha } from "./planilha";

/** Quadros ROA (Razão de Obras Analítico): 1 linha por lançamento contábil. */
export const ABAS_ROA = ["ROA", "ROA ODS", "ROA Saldo em Curso"] as const;
export const ehAbaRoa = (aba: string) => (ABAS_ROA as readonly string[]).includes(aba.trim());
/** Reconhece o ROA pelos códigos técnicos, independentemente do nome da aba. */
export const colunasSaoRoa = (colunas: string[]) => ["IDE_RO_ANALITICO", "CD_ODI", "VL_TOT", "DT_LCMTO"].every((c) => colunas.includes(c));

export const OBRIGATORIAS_ROA = ["CD_ODI", "CD_CLS_CUSTO", "VL_TOT", "DT_LCMTO"] as const;
export const FLAGS_ROA = ["FLG_PLPT", "FLG_DOA_OE", "FLG_INCOR_OE"] as const;
export const NUMERICAS_ROA = ["QTD", "VL_TOT"] as const;

const vazio = (v: unknown) => v === null || v === undefined || String(v).trim() === "";
const valor = (v: unknown) => (v === undefined ? null : typeof v === "object" && v !== null ? String(v) : (v as string | number | boolean | null));

function dataValida(v: unknown): boolean {
  if (v instanceof Date) return !isNaN(v.getTime());
  if (typeof v === "number") return Number.isFinite(v) && v > 0 && v < 2_958_466;
  const s = String(v).trim();
  const m = s.match(/^(\d{4})[-/](\d{2})[-/](\d{2})/) ?? s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return false;
  const [a, b, c] = m[1]!.length === 4 ? [+m[1]!, +m[2]!, +m[3]!] : [+m[3]!, +m[2]!, +m[1]!];
  const d = new Date(Date.UTC(a, b - 1, c));
  return d.getUTCFullYear() === a && d.getUTCMonth() === b - 1 && d.getUTCDate() === c;
}

/** Shared date-only rule: no project-closure comparison, exactly one finding per invalid cell. */
export function validarDataRoa(linhas: Linha[], colunas: string[]): AchadoNovo[] {
  if (!colunas.includes("DT_LCMTO")) return [];
  return linhas.flatMap((l, i) => vazio(l["DT_LCMTO"]) || !dataValida(l["DT_LCMTO"]) ? [{
    regra_codigo: "ROA-DATA", linha: i, coluna: "DT_LCMTO", valor_original: valor(l["DT_LCMTO"]), valor_sugerido: null,
    comentario: "ROA: DT_LCMTO ausente ou inválida.", severidade: "Alta" as const, origem: "automatica" as const,
  }] : []);
}

export function cnpjValido(v: unknown): boolean {
  const d = String(v ?? "").replace(/\D/g, "");
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const dv = (n: number) => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +d[i]! * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === +d[12]! && dv(13) === +d[13]!;
}

/** Conferências determinísticas do ROA sobre todas as linhas. Só sugerem; mudanças exigem aceite humano. */
export function validarRoa(linhas: Linha[], colunas: string[]): AchadoNovo[] {
  const out: AchadoNovo[] = validarDataRoa(linhas, colunas);
  const tem = (c: string) => colunas.includes(c);
  const add = (regra: string, i: number, c: string, original: unknown, comentario: string, severidade: AchadoNovo["severidade"], sugerido: AchadoNovo["valor_sugerido"] = null) =>
    out.push({ regra_codigo: regra, linha: i, coluna: c, valor_original: valor(original), valor_sugerido: sugerido, comentario, severidade, origem: "automatica" });
  const ides = new Map<string, number>();
  linhas.forEach((l, i) => {
    for (const c of OBRIGATORIAS_ROA) if (c !== "DT_LCMTO" && tem(c) && vazio(l[c])) add("ROA-OBRIGATORIO", i, c, l[c], `Campo obrigatório do ROA (${c}) vazio no lançamento.`, "Alta");
    for (const c of NUMERICAS_ROA) if (tem(c) && !vazio(l[c]) && typeof l[c] !== "number") add("ROA-NUMERO", i, c, l[c], `${c} deve ser numérico.`, "Alta");
    if (tem("VL_TOT") && l["VL_TOT"] === 0) add("ROA-VALOR-ZERO", i, "VL_TOT", 0, "Lançamento com valor zero. Confirme se deve constar no razão.", "Baixa");
    for (const c of FLAGS_ROA) if (tem(c) && !vazio(l[c]) && !["0", "1"].includes(String(l[c]).trim())) add("ROA-FLAG", i, c, l[c], `${c} aceita somente 1 (Sim) ou 0 (Não).`, "Média");
    if (tem("CNPJ_FORN") && !vazio(l["CNPJ_FORN"]) && !cnpjValido(l["CNPJ_FORN"])) add("ROA-CNPJ", i, "CNPJ_FORN", l["CNPJ_FORN"], "CNPJ do fornecedor inválido (dígitos verificadores).", "Média");
    if (tem("IDE_RO_ANALITICO") && !vazio(l["IDE_RO_ANALITICO"])) {
      const k = String(l["IDE_RO_ANALITICO"]).trim().toUpperCase();
      const p = ides.get(k);
      if (p === undefined) ides.set(k, i);
      else add("ROA-IDE-DUPLICADO", i, "IDE_RO_ANALITICO", l["IDE_RO_ANALITICO"], `Identificador de linha repetido (linha ${p + 1}). Cada lançamento precisa de identificador único.`, "Alta");
    }
  });
  return out;
}
