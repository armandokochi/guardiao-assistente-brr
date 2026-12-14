import * as XLSX from "xlsx";
import { normalizarNumero } from "./planilha";
import { paraSerialData } from "./tipos-saida";

export type LinhaComparacao = Record<string, unknown>;
export type Diferenca = { chave: string; coluna: string; gerado: unknown; esperado: unknown };
export type ResumoColuna = { coluna: string; iguais: number; total: number; percentual: number };
export type ResultadoComparacao = {
  chave: string; colunas: ResumoColuna[]; iguais: number; total: number; percentual: number;
  soGerado: string[]; soEsperado: string[]; repetidasGerado: string[]; repetidasEsperado: string[]; diferencas: Diferenca[];
};
export type OpcoesComparacao = { chave: string; ignorar?: string[]; tolerancia?: number };

const norm = (s: string) => s.trim().toUpperCase();
const texto = (v: unknown) => (v === null || v === undefined ? "" : v instanceof Date ? String(paraSerialData(v)) : String(v).replace(/\s+/g, " ").trim().toUpperCase());
const vazio = (v: unknown) => texto(v) === "";

/** Igualdade de célula: números com tolerância, datas pelo serial, texto sem caixa nem espaços extras. */
export function celulasIguais(a: unknown, b: unknown, tolerancia = 0.01): boolean {
  if (vazio(a) && vazio(b)) return true;
  if (vazio(a) || vazio(b)) return false;
  const da = a instanceof Date || (typeof a === "string" && /^\d{4}([-/])\d{2}\1\d{2}|^\d{2}\/\d{2}\/\d{4}$/.test(a.trim())) ? paraSerialData(a) : null;
  const db = b instanceof Date || (typeof b === "string" && /^\d{4}([-/])\d{2}\1\d{2}|^\d{2}\/\d{2}\/\d{4}$/.test(b.trim())) ? paraSerialData(b) : null;
  if (da != null || db != null) { const x = da ?? normalizarNumero(a); const y = db ?? normalizarNumero(b); if (x != null && y != null) return Math.abs(x - y) < 1e-9; }
  const ta = texto(a), tb = texto(b);
  if (ta === tb) return true;
  // Texto com zero à esquerda ("00", CNPJ) nunca é igualado a número: a perda do zero é diferença.
  const zeroEsq = (v: unknown) => typeof v === "string" && /^0\d/.test(v.trim());
  if ((typeof a === "number" || typeof b === "number") && !zeroEsq(a) && !zeroEsq(b)) {
    const x = typeof a === "number" ? a : normalizarNumero(a); const y = typeof b === "number" ? b : normalizarNumero(b);
    if (x != null && y != null) return Math.abs(x - y) <= tolerancia + 1e-9;
  }
  return false;
}

function indexar(linhas: LinhaComparacao[], chave: string) {
  const mapa = new Map<string, LinhaComparacao>(); const repetidas = new Set<string>();
  for (const l of linhas) { const k = texto(l[chave]); if (!k) continue; if (mapa.has(k)) repetidas.add(k); else mapa.set(k, l); }
  return { mapa, repetidas: [...repetidas] };
}

/** Compara linha a linha pela chave e célula a célula nas colunas do esperado. */
export function compararComGabarito(gerado: LinhaComparacao[], esperado: LinhaComparacao[], opcoes: OpcoesComparacao): ResultadoComparacao {
  const tol = opcoes.tolerancia ?? 0.01;
  const ignorar = new Set((opcoes.ignorar ?? []).map(norm));
  const colunasEsp = [...new Set(esperado.flatMap((l) => Object.keys(l)))];
  const achar = (l: LinhaComparacao) => { const m = new Map(Object.keys(l).map((k) => [norm(k), k])); return (c: string) => l[m.get(norm(c)) ?? c]; };
  const chaveG = Object.keys(gerado[0] ?? {}).find((k) => norm(k) === norm(opcoes.chave)) ?? opcoes.chave;
  const chaveE = colunasEsp.find((k) => norm(k) === norm(opcoes.chave)) ?? opcoes.chave;
  const g = indexar(gerado, chaveG), e = indexar(esperado, chaveE);
  const colunas = colunasEsp.filter((c) => norm(c) !== norm(opcoes.chave) && !ignorar.has(norm(c)));
  const cont = new Map(colunas.map((c) => [c, { iguais: 0, total: 0 }]));
  const diferencas: Diferenca[] = [];
  for (const [k, le] of e.mapa) {
    const lg = g.mapa.get(k); if (!lg) continue;
    const vg = achar(lg);
    for (const c of colunas) {
      const s = cont.get(c)!; s.total++;
      if (celulasIguais(vg(c), le[c], tol)) s.iguais++;
      else diferencas.push({ chave: k, coluna: c, gerado: vg(c) ?? null, esperado: le[c] ?? null });
    }
  }
  const soGerado = [...g.mapa.keys()].filter((k) => !e.mapa.has(k));
  const soEsperado = [...e.mapa.keys()].filter((k) => !g.mapa.has(k));
  const resumo = colunas.map((c) => { const s = cont.get(c)!; return { coluna: c, ...s, percentual: s.total ? (s.iguais / s.total) * 100 : 100 }; });
  const iguais = resumo.reduce((t, r) => t + r.iguais, 0), total = resumo.reduce((t, r) => t + r.total, 0);
  // Linhas faltantes contam como células diferentes no total geral.
  const faltantes = (soGerado.length + soEsperado.length) * colunas.length;
  return { chave: opcoes.chave, colunas: resumo, iguais, total: total + faltantes, percentual: total + faltantes ? (iguais / (total + faltantes)) * 100 : 100,
    soGerado, soEsperado, repetidasGerado: g.repetidas, repetidasEsperado: e.repetidas, diferencas };
}

/** Lê a primeira aba que tem a coluna chave; o cabeçalho é a primeira linha que contém a chave. */
export function lerTabelaComChave(wb: XLSX.WorkBook, chave: string): LinhaComparacao[] {
  for (const nome of wb.SheetNames) {
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[nome]!, { header: 1, defval: null, raw: true });
    const i = aoa.findIndex((r) => r.some((c) => typeof c === "string" && norm(c) === norm(chave)));
    if (i < 0) continue;
    const cab = aoa[i]!.map((c) => (c == null ? "" : String(c).trim()));
    return aoa.slice(i + 1).filter((r) => r.some((c) => !vazio(c))).map((r) => Object.fromEntries(cab.flatMap((c, j) => (c ? [[c, r[j] ?? null]] : []))));
  }
  throw new Error(`Nenhuma aba tem a coluna chave "${chave}".`);
}

/** Lista de diferenças em XLSX (bytes). */
export function diferencasXlsx(r: ResultadoComparacao): Uint8Array {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.colunas.map((c) => ({ Coluna: c.coluna, Iguais: c.iguais, Total: c.total, "% iguais": Number(c.percentual.toFixed(2)) }))), "Por coluna");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.diferencas.map((d) => ({ [r.chave]: d.chave, Coluna: d.coluna, Gerado: d.gerado, Esperado: d.esperado }))), "Diferenças");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([...r.soGerado.map((k) => ({ [r.chave]: k, Situação: "Só no gerado" })), ...r.soEsperado.map((k) => ({ [r.chave]: k, Situação: "Só no esperado" }))]), "Linhas faltantes");
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as Uint8Array;
}
