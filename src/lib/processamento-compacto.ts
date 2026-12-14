import { gunzipSync, gzipSync, strFromU8, strToU8 } from "fflate";

/** Linha salva de um processamento (valores simples). */
export type LinhaSalva = Record<string, string | number | boolean | null>;
/** Formato compacto: nomes de coluna uma vez só, cada linha como vetor de valores. */
export type ParteCompacta = { formato: "colunar-v1"; colunas: string[]; linhas: (string | number | boolean | null)[][] };
/** Manifesto do processamento salvo em várias partes compactadas. */
export type Manifesto = { formato: "partes-v1"; linhas: number; partes: string[] };

export const LINHAS_POR_PARTE = 50_000;
export const LINHAS_POR_ARQUIVO_EXPORTADO = 400_000;

export function compactar(linhas: LinhaSalva[]): ParteCompacta {
  const colunas: string[] = []; const pos = new Map<string, number>();
  for (const l of linhas) for (const k of Object.keys(l)) if (!pos.has(k)) { pos.set(k, colunas.length); colunas.push(k); }
  return { formato: "colunar-v1", colunas, linhas: linhas.map((l) => colunas.map((c) => (c in l ? l[c]! : null))) };
}
export function expandir(p: ParteCompacta): LinhaSalva[] {
  return p.linhas.map((v) => { const o: LinhaSalva = {}; p.colunas.forEach((c, i) => { const x = v[i]; if (x !== null && x !== undefined) o[c] = x; else if (i < v.length && x === null) o[c] = null; }); return o; });
}
/** Divide em partes compactadas e gzipadas, prontas para o armazenamento. */
export function partesCompactadas(linhas: LinhaSalva[], porParte = LINHAS_POR_PARTE): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < linhas.length || (i === 0 && out.length === 0); i += porParte) out.push(gzipSync(strToU8(JSON.stringify(compactar(linhas.slice(i, i + porParte)))), { level: 6 }));
  return out;
}
export function lerParte(bytes: Uint8Array): LinhaSalva[] {
  const p = JSON.parse(strFromU8(gunzipSync(bytes))) as ParteCompacta;
  if (p?.formato !== "colunar-v1" || !Array.isArray(p.colunas) || !Array.isArray(p.linhas)) throw new Error("Parte do processamento em formato desconhecido.");
  return expandir(p);
}
/** Lê o conteúdo de um caminho salvo: JSON antigo (lista de objetos), manifesto de partes ou parte compactada. */
export async function lerProcessamentoSalvo(bytes: Uint8Array, lerCaminho: (p: string) => Promise<Uint8Array>): Promise<LinhaSalva[]> {
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) return lerParte(bytes);
  const j = JSON.parse(strFromU8(bytes)) as unknown;
  if (Array.isArray(j)) return j as LinhaSalva[];
  const m = j as Manifesto;
  if (m?.formato !== "partes-v1" || !Array.isArray(m.partes)) throw new Error("Processamento salvo em formato desconhecido.");
  const linhas: LinhaSalva[] = [];
  for (const p of m.partes) for (const l of lerParte(await lerCaminho(p))) linhas.push(l);
  if (linhas.length !== m.linhas) throw new Error("Processamento incompleto: a quantidade de linhas das partes não confere.");
  return linhas;
}
/** Divide as linhas para exportação em arquivos de até 400 mil linhas (razao-analitico-ptN). */
export function partesExportacao<T>(linhas: T[], nomeBase: string, porArquivo = LINHAS_POR_ARQUIVO_EXPORTADO): { nome: string; linhas: T[] }[] {
  const base = nomeBase.replace(/\.xlsx$/i, "");
  if (linhas.length <= porArquivo) return [{ nome: `${base}.xlsx`, linhas }];
  const out: { nome: string; linhas: T[] }[] = [];
  for (let i = 0; i < linhas.length; i += porArquivo) out.push({ nome: `${base}-pt${out.length + 1}.xlsx`, linhas: linhas.slice(i, i + porArquivo) });
  return out;
}
/** Lê uma parte compactada e a entrega em fatias de objetos (5 mil linhas): memória limitada a uma parte compacta. */
export function* fatiasParte(bytes: Uint8Array, tamanho = 1_000): Generator<LinhaSalva[]> {
  let texto: string | null = strFromU8(gunzipSync(bytes));
  const p = JSON.parse(texto) as ParteCompacta; texto = null;
  if (p?.formato !== "colunar-v1" || !Array.isArray(p.colunas) || !Array.isArray(p.linhas)) throw new Error("Parte do processamento em formato desconhecido.");
  for (let i = 0; i < p.linhas.length; i += tamanho) {
    const fatia = p.linhas.slice(i, i + tamanho).map((v) => { const o: LinhaSalva = {}; p.colunas.forEach((c, j) => { if (j < v.length) o[c] = v[j] ?? null; }); return o; });
    for (let k = i; k < Math.min(i + tamanho, p.linhas.length); k++) (p.linhas as unknown[])[k] = null; // libera a parte compacta conforme avança
    yield fatia;
  }
}
