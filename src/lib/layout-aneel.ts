import * as XLSX from "xlsx";
import { z } from "zod";

import { tipoSaidaSchema, tipoDeDescricao, tipoDeFormato } from "./tipos-saida";

/** `tipo` é opcional: sugestão lida da linha de tipos ou do formato da célula do layout. */
/** `codigoOficial` guarda o código técnico como está no layout quando difere de `codigo` (sem espaços). Opcional. */
export const colunaLayoutSchema = z.object({ nome: z.string().max(300), codigo: z.string().max(120), tipo: tipoSaidaSchema.optional(), codigoOficial: z.string().max(200).optional() });
export const abaLayoutSchema = z.object({
  aba: z.string().max(120),
  titulo: z.string().max(300),
  colunas: z.array(colunaLayoutSchema).max(400),
});
export const estruturaSchema = z.array(abaLayoutSchema).max(200);
export type ColunaLayout = z.infer<typeof colunaLayoutSchema>;
export type AbaLayout = z.infer<typeof abaLayoutSchema>;

export type FrenteLayout = { nome: string; cabecalho: number; inicio: number; fim: number; chave: string; colunas: ColunaLayout[]; indices: number[]; colunasFixas: string[]; linhasFixas: Record<string, string | number>[] };
/** Resolve only fixed dimension formulas made of a cell reference and optional integer offset. */
export function valorFixoModelo(ws: XLSX.WorkSheet, ref: string, profundidade = 0): string | number | null {
  if (profundidade > 16) return null;
  const c = ws[ref]; if (!c) return null;
  if (c.f) {
    const m = /^([A-Z]+\d+)(?:\s*([+-])\s*(\d+))?$/.exec(c.f);
    if (!m?.[1]) return null;
    const v = valorFixoModelo(ws, m[1], profundidade + 1);
    return m[2] ? v != null && Number.isFinite(Number(v)) ? Number(v) + (m[2] === "+" ? 1 : -1) * Number(m[3]) : null : v;
  }
  return typeof c.v === "number" || typeof c.v === "string" ? c.v : null;
}
/** Locate repeated table headers as independent fronts; template dimensions are not invented records. */
export function frentesLayout(wb: XLSX.WorkBook, estrutura: AbaLayout[]): Record<string, FrenteLayout[]> {
  const out: Record<string, FrenteLayout[]> = {};
  for (const a of estrutura) {
    const ws = wb.Sheets[a.aba]; if (!ws || !a.colunas.length) continue;
    const linhas = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null, range: 0 }).slice(0, 200);
    const norm = (v: unknown) => texto(v).replace(/\s+/g, "").toUpperCase();
    const headers: number[] = [];
    const assinatura = a.colunas.filter((c) => /identificador.*linha|conta.*cont[aá]bil/i.test(c.nome));
    const fill = (ref: string) => (ws[ref]?.s as { fgColor?: { rgb?: string } } | undefined)?.fgColor?.rgb;
    const primeiro = linhas.findIndex((r) => a.colunas.every((c) => r.some((v) => norm(v) === norm(c.nome))));
    const cor = primeiro >= 0 ? fill(XLSX.utils.encode_cell({ r: primeiro, c: (linhas[primeiro] ?? []).findIndex((v) => texto(v)) })) : undefined;
    linhas.forEach((r, i) => {
      const valores = r.map((v, c) => ({ v, c })).filter(({ v }) => texto(v));
      const textos = valores.filter(({ v }) => typeof v === "string" && !TIPOS_DADO.test(texto(v)) && !/^\d+$/.test(texto(v)));
      const colorido = cor && textos.length >= 2 && valores.filter(({ c }) => fill(XLSX.utils.encode_cell({ r: i, c })) === cor).length >= valores.length * 0.7;
      if ((a.colunas.every((c) => r.some((v) => norm(v) === norm(c.nome))) || assinatura.length >= 2 && assinatura.every((c) => r.some((v) => norm(v) === norm(c.nome))) || colorido) && i > (headers.at(-1) ?? -2) + 1) headers.push(i);
    });
    out[a.aba] = headers.map((h, n) => {
      const row = linhas[h] ?? [];
      const local = lerEstrutura([{ aba: a.aba, linhas: [[a.titulo], [], row, linhas[h + 1] ?? [], linhas[h + 2] ?? []] }])[0]!;
      const colunas = local.colunas;
      const key = colunas.find((c) => /conta|atividade/i.test(c.nome)) ?? colunas[0]!;
      const fixas = colunas.filter((c) => /conta|atividade|identificador.*linha/i.test(c.nome) || c.codigo === key.codigo);
      let cursor = -1;
      const indices = colunas.map((c) => { const i = row.findIndex((v, j) => j > cursor && norm(v) === norm(c.nome)); cursor = i; return i; });
      const proxima = (linhas[h + 1] ?? []).filter((v) => texto(v));
      let inicio = h + 1;
      if (proxima.length && proxima.every((v) => TIPOS_DADO.test(texto(v)))) inicio += 2;
      else if (colunas.filter((c, j) => norm(linhas[h + 1]?.[indices[j] ?? -1]) === norm(c.codigo)).length >= colunas.length * 0.7) inicio++;
      const fim = headers[n + 1] ?? linhas.length;
      const chaveIndice = indices[colunas.indexOf(key)] ?? -1;
      const linhasFixas = linhas.slice(inicio, fim).flatMap((r, i) => {
        const valor = valorFixoModelo(ws, XLSX.utils.encode_cell({ r: inicio + i, c: chaveIndice }));
        if (valor == null || !texto(valor) || a.aba === "5A" && !/^\d+$/.test(texto(valor))) return [];
        return [Object.fromEntries(fixas.map((c) => { const col = indices[colunas.indexOf(c)] ?? -1; const v = valorFixoModelo(ws, XLSX.utils.encode_cell({ r: inicio + i, c: col })); return [c.codigo, typeof v === "number" ? v : texto(v)]; }))];
      });
      const titulo = linhas.slice(Math.max(0, h - 3), h).reverse().find((r) => r.filter((v) => texto(v)).length === 1)?.find((v) => texto(v));
      return { nome: headers.length > 1 ? `Frente ${n + 1} · ${texto(titulo) || a.aba}` : "Principal", cabecalho: h, inicio, fim, chave: key.codigo, colunas, indices, colunasFixas: fixas.map((c) => c.codigo), linhasFixas };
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
    let tipos: unknown[] = [];
    if (cod.filter((c) => texto(c)).every((c) => TIPOS_DADO.test(texto(c)))) { tipos = cod; cod = linhas[iNome + 2] ?? []; }
    const preenchidosCod = cod.filter((c) => texto(c));
    // Linha de códigos quando a maioria das células parece código técnico (algumas têm espaço por erro de digitação).
    const usaCodigo = preenchidosCod.length >= 2 && preenchidosCod.filter((c) => ehCodigo(texto(c))).length >= preenchidosCod.length * 0.7;
    const colunas: ColunaLayout[] = [];
    const vistos = new Set<string>();
    nomes.forEach((n, j) => {
      const nome = texto(n);
      if (!nome) return;
      let codigo = usaCodigo && texto(cod[j]) ? texto(cod[j]).replace(/\s+/g, "") : nome;
      const oficial = usaCodigo && texto(cod[j]) && texto(cod[j]) !== codigo ? texto(cod[j]) : undefined;
      while (vistos.has(codigo)) codigo = `${codigo}_${j}`;
      vistos.add(codigo);
      const tipo = tipoDeDescricao(tipos[j]);
      colunas.push({ nome, codigo, ...(tipo ? { tipo } : {}), ...(oficial ? { codigoOficial: oficial } : {}) });
    });
    return { aba, titulo, colunas };
  });
}

export async function lerLayoutArquivo(file: File): Promise<AbaLayout[]> {
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true, cellNF: true, cellStyles: true });
  return aplicarFormatosCelula(wb, lerEstrutura(
    wb.SheetNames.map((aba) => ({
      aba,
      linhas: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[aba]!, { header: 1, defval: null, range: 0 }).slice(0, 12),
    })),
  ));
}

/** Sem linha de tipos, usa o formato da célula da primeira linha de dados ("@", "yyyy-mm-dd"...) como sugestão. */
export function aplicarFormatosCelula(wb: XLSX.WorkBook, estrutura: AbaLayout[]): AbaLayout[] {
  return estrutura.map((a) => {
    const ws = wb.Sheets[a.aba];
    if (!ws || !a.colunas.length || a.colunas.every((c) => c.tipo)) return a;
    const frente = frentesLayout(wb, [a])[a.aba]?.[0];
    if (!frente) return a;
    return { ...a, colunas: a.colunas.map((c, j) => {
      if (c.tipo) return c;
      const col = frente.indices[j] ?? -1;
      const cel = col >= 0 ? ws[XLSX.utils.encode_cell({ r: frente.inicio, c: col })] : undefined;
      const tipo = tipoDeFormato(cel?.z);
      return tipo ? { ...c, tipo } : c;
    }) };
  });
}
