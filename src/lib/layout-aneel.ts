import * as XLSX from "xlsx";
import { z } from "zod";

export const colunaLayoutSchema = z.object({ nome: z.string().max(300), codigo: z.string().max(120) });
export const abaLayoutSchema = z.object({
  aba: z.string().max(120),
  titulo: z.string().max(300),
  colunas: z.array(colunaLayoutSchema).max(400),
});
export const estruturaSchema = z.array(abaLayoutSchema).max(200);
export type ColunaLayout = z.infer<typeof colunaLayoutSchema>;
export type AbaLayout = z.infer<typeof abaLayoutSchema>;

export type FrenteLayout = { nome: string; cabecalho: number; inicio: number; fim: number; chave: string; colunasFixas: string[]; linhasFixas: Record<string, string | number>[] };
/** Locate repeated table headers as independent fronts; template dimensions are not invented records. */
export function frentesLayout(wb: XLSX.WorkBook, estrutura: AbaLayout[]): Record<string, FrenteLayout[]> {
  const out: Record<string, FrenteLayout[]> = {};
  for (const a of estrutura) {
    const ws = wb.Sheets[a.aba]; if (!ws || !a.colunas.length) continue;
    const linhas = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null, range: 0 }).slice(0, 200);
    const norm = (v: unknown) => texto(v).replace(/\s+/g, "").toUpperCase();
    const headers: number[] = [];
    linhas.forEach((r, i) => { if (a.colunas.every((c) => r.some((v) => norm(v) === norm(c.nome))) && i > (headers.at(-1) ?? -2) + 1) headers.push(i); });
    const key = a.colunas.find((c) => /conta|atividade/i.test(c.nome)) ?? a.colunas[0]!;
    const fixas = a.colunas.filter((c) => /conta|atividade|identificador.*linha/i.test(c.nome) || c.codigo === key.codigo);
    out[a.aba] = headers.map((h, n) => {
      const row = linhas[h] ?? [];
      const indices = a.colunas.map((c) => row.findIndex((v) => norm(v) === norm(c.nome)));
      const proxima = (linhas[h + 1] ?? []).filter((v) => texto(v));
      let inicio = h + 1;
      if (proxima.length && proxima.every((v) => TIPOS_DADO.test(texto(v)))) inicio += 2;
      else if (a.colunas.filter((c, j) => norm(linhas[h + 1]?.[indices[j] ?? -1]) === norm(c.codigo)).length >= a.colunas.length * 0.7) inicio++;
      const fim = headers[n + 1] ?? linhas.length;
      const chaveIndice = indices[a.colunas.indexOf(key)] ?? -1;
      const linhasFixas = linhas.slice(inicio, fim).flatMap((r) => {
        const valor = r[chaveIndice];
        if (valor == null || !texto(valor) || a.aba === "5A" && !/^\d+$/.test(texto(valor))) return [];
        return [Object.fromEntries(fixas.map((c) => { const i = indices[a.colunas.indexOf(c)] ?? -1; const v = r[i]; return [c.codigo, typeof v === "number" ? v : texto(v)]; }))];
      });
      const titulo = linhas.slice(Math.max(0, h - 3), h).reverse().find((r) => r.filter((v) => texto(v)).length === 1)?.find((v) => texto(v));
      return { nome: headers.length > 1 ? `Frente ${n + 1} · ${texto(titulo) || a.aba}` : "Principal", cabecalho: h, inicio, fim, chave: key.codigo, colunasFixas: fixas.map((c) => c.codigo), linhasFixas };
    });
  }
  return out;
}

const texto = (v: unknown) => (v === null || v === undefined ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim());
/** Código técnico: um só "token" sem espaços (ex.: Cd_ODI, Vl_UC/UAR). */
const ehCodigo = (s: string) => /^[A-Za-z][\w/.%-]*$/.test(s);
const TIPOS_DADO = /^(inteiro|varchar|duplo|data|texto|decimal|numero)/i;

/** Lê abas e colunas do layout: título na 1ª linha, nomes na 1ª linha "larga", códigos na linha seguinte (quando houver). */
export function lerEstrutura(linhasPorAba: Array<{ aba: string; linhas: unknown[][] }>): AbaLayout[] {
  return linhasPorAba.map(({ aba, linhas }) => {
    const titulo = texto(linhas[0]?.find((c) => texto(c))) || aba;
    const cheias = (r: unknown[] | undefined) => (r ?? []).filter((c) => texto(c)).length;
    let iNome = linhas.findIndex((r, i) => i > 0 && cheias(r) >= 2);
    if (iNome < 0) return { aba, titulo, colunas: [] };
    // Pula linhas de numeração (1, 2, 3...) usadas em algumas abas.
    if ((linhas[iNome] ?? []).every((c) => !texto(c) || /^\d+$/.test(texto(c))) && cheias(linhas[iNome + 1]) >= 2) iNome++;
    // Group titles are not column headers: prefer the denser textual header below them.
    for (let i = iNome + 1; i <= Math.min(iNome + 2, linhas.length - 1); i++) {
      const r = linhas[i] ?? [];
      const valores = r.filter((c) => texto(c));
      const descricoes = valores.filter((c) => typeof c === "string" && !texto(c).startsWith("=") && !TIPOS_DADO.test(texto(c)) && !/^\d+$/.test(texto(c)));
      if (valores.length > cheias(linhas[iNome]) * 1.5 && descricoes.length >= 2 && descricoes.length >= valores.length * 0.3) { iNome = i; break; }
    }
    const nomes = linhas[iNome] ?? [];
    let cod = linhas[iNome + 1] ?? [];
    if (cod.filter((c) => texto(c)).every((c) => TIPOS_DADO.test(texto(c)))) cod = linhas[iNome + 2] ?? [];
    const preenchidosCod = cod.filter((c) => texto(c));
    // Linha de códigos quando a maioria das células parece código técnico (algumas têm espaço por erro de digitação).
    const usaCodigo = preenchidosCod.length >= 2 && preenchidosCod.filter((c) => ehCodigo(texto(c))).length >= preenchidosCod.length * 0.7;
    const colunas: ColunaLayout[] = [];
    const vistos = new Set<string>();
    nomes.forEach((n, j) => {
      const nome = texto(n);
      if (!nome) return;
      let codigo = usaCodigo && texto(cod[j]) ? texto(cod[j]).replace(/\s+/g, "") : nome;
      while (vistos.has(codigo)) codigo = `${codigo}_${j}`;
      vistos.add(codigo);
      colunas.push({ nome, codigo });
    });
    return { aba, titulo, colunas };
  });
}

export async function lerLayoutArquivo(file: File): Promise<AbaLayout[]> {
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
  return lerEstrutura(
    wb.SheetNames.map((aba) => ({
      aba,
      linhas: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[aba]!, { header: 1, defval: null, range: 0 }).slice(0, 12),
    })),
  );
}
