import * as XLSX from "xlsx";

export type Linha = Record<string, unknown>;

export const TIPOS = ["Obras em Curso", "Obras Encerradas (ODI)", "Incremental 6º Ciclo", "AIS"] as const;
export const DIST_PADRAO = "Distribuidora 1";
export const DISTRIBUIDORAS: string[] = Array.from({ length: 9 }, (_, i) => `Distribuidora ${i + 1}`);

export async function lerPlanilha(file: File): Promise<Linha[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0] ?? ""];
  if (!ws) return [];
  return XLSX.utils.sheet_to_json<Linha>(ws, { defval: null });
}

/** Cabeçalho no padrão: MAIÚSCULO, sem acentos, espaços viram "_". */
export function normalizarCabecalho(h: string): string {
  return h
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .toUpperCase();
}

/** Converte "1.234,56" / "R$ 1.234,56" em número; retorna null se não for número. */
export function normalizarNumero(v: unknown): number | null {
  if (typeof v === "number") return v;
  if (typeof v !== "string") return null;
  const s = v.replace(/R\$|\s/g, "");
  if (!/^-?[\d.,]+$/.test(s)) return null;
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) ? n : null;
}

/** Datas para dd/mm/aaaa. Aceita Date, ISO (aaaa-mm-dd) e dd/mm/aaaa. */
export function normalizarData(v: unknown): string | null {
  const pad = (n: number) => String(n).padStart(2, "0");
  if (v instanceof Date && !isNaN(v.getTime())) return `${pad(v.getDate())}/${pad(v.getMonth() + 1)}/${v.getFullYear()}`;
  if (typeof v !== "string") return null;
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const br = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (br) return `${pad(Number(br[1]))}/${pad(Number(br[2]))}/${br[3]}`;
  return null;
}

export function formatarModeloAneel(linhas: Linha[]): Linha[] {
  return linhas.map((l) => {
    const out: Linha = {};
    for (const [k, v] of Object.entries(l)) {
      const chave = normalizarCabecalho(k);
      const data = normalizarData(v);
      const num = data ? null : normalizarNumero(v);
      out[chave] = data ?? num ?? (typeof v === "string" ? v.trim() : v);
    }
    return out;
  });
}

export function resumoEstatistico(linhas: Linha[]) {
  const colunas = Object.keys(linhas[0] ?? {});
  const porColuna = colunas.map((c) => {
    const vals = linhas.map((l) => l[c]);
    const vazios = vals.filter((v) => v === null || v === "").length;
    const nums = vals.map(normalizarNumero).filter((n): n is number => n !== null);
    const negativos = nums.filter((n) => n < 0).length;
    return { coluna: c, vazios, distintos: new Set(vals.map(String)).size, numericos: nums.length, negativos };
  });
  const chaves = linhas.map((l) => JSON.stringify(l));
  const duplicadas = chaves.length - new Set(chaves).size;
  return { total: linhas.length, colunas: porColuna, duplicadas };
}

export function textoParaIA(linhas: Linha[]) {
  const r = resumoEstatistico(linhas);
  return `Total de linhas: ${r.total}\nLinhas duplicadas: ${r.duplicadas}\nColunas:\n${r.colunas
    .map((c) => `- ${c.coluna}: vazios=${c.vazios}, distintos=${c.distintos}, numéricos=${c.numericos}, negativos=${c.negativos}`)
    .join("\n")}\n\nAmostra (até 40 linhas):\n${JSON.stringify(linhas.slice(0, 40))}`;
}

export function baixarPlanilha(linhas: Linha[], nome: string) {
  const ws = XLSX.utils.json_to_sheet(linhas);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Dados");
  XLSX.writeFile(wb, nome);
}

export function baixarTexto(texto: string, nome: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}
