import * as XLSX from "xlsx";
import { z } from "zod";
import { normalizarData, normalizarNumero, type Linha } from "./planilha";
import type { AbaLayout } from "./layout-aneel";

/** Uma fonte = uma aba de um arquivo de extração. */
export type Fonte = { id: string; arquivo: string; aba: string; colunas: string[]; linhas: Linha[] };

export const origemSchema = z.object({ fonte: z.string().max(400), coluna: z.string().max(300) });
export const itemMapaSchema = z.object({
  codigo: z.string().max(120),
  origem: origemSchema.nullable(),
  justificativa: z.string().max(1000).optional(),
});
export const ligacaoSchema = z.object({ fonte: z.string().max(400), chaveBase: z.string().max(300), chaveFonte: z.string().max(300) });
export const juncaoSchema = z.object({ base: z.string().max(400), ligacoes: z.array(ligacaoSchema).max(50) });
export type ItemMapa = z.infer<typeof itemMapaSchema>;
export type Juncao = z.infer<typeof juncaoSchema>;

export const idFonte = (arquivo: string, aba: string) => `${arquivo} › ${aba}`;

export async function lerFontes(file: File): Promise<Fonte[]> {
  try {
    return await lerConteudoFonte(file);
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : typeof erro === "string" ? erro : "Falha de leitura sem detalhes disponíveis.";
    throw new Error(`Não foi possível ler o arquivo "${file.name}": ${motivo || "Falha de leitura sem detalhes disponíveis."}`);
  }
}

async function lerConteudoFonte(file: File): Promise<Fonte[]> {
  const buf = await file.arrayBuffer();
  const txt = /\.txt$/i.test(file.name);
  let texto = "";
  if (txt) {
    const bytes = new Uint8Array(buf);
    const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : null;
    if (utf16) texto = new TextDecoder(utf16, { fatal: true }).decode(buf);
    else {
      try { texto = new TextDecoder("utf-8", { fatal: true }).decode(buf); }
      catch { texto = new TextDecoder("windows-1252").decode(buf); }
    }
    texto = texto.replace(/^\uFEFF/, "");
    if (!texto.trim()) return [];
  }
  const wb = txt
    ? XLSX.read(texto, { type: "string", raw: true })
    : XLSX.read(buf, { cellDates: true });
  const fontes = wb.SheetNames.map((aba) => {
    const linhas = XLSX.utils.sheet_to_json<Linha>(wb.Sheets[aba]!, { defval: null });
    const nomes = new Set<string>();
    for (const linha of linhas) for (const nome of Object.keys(linha)) nomes.add(nome);
    const colunas = [...nomes];
    return { id: idFonte(file.name, aba), arquivo: file.name, aba, colunas, linhas };
  }).filter((f) => f.linhas.length > 0);
  if (txt && !fontes.length) {
    const temCabecalhos = wb.SheetNames.some((aba) => {
      const [cabecalho] = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[aba]!, { header: 1 });
      return cabecalho && cabecalho.filter((c) => c != null && String(c).trim()).length >= 2;
    });
    if (temCabecalhos) return [];
  }
  if (txt && (!fontes.length || fontes.some((f) => f.colunas.length < 2))) {
    throw new Error(`O TXT "${file.name}" deve ter cabeçalhos na primeira linha e dados em colunas separados por tabulação, ponto e vírgula ou vírgula.`);
  }
  return fontes;
}

const chave = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim().toUpperCase());

function normalizar(v: unknown) {
  if (v === null || v === undefined || v === "") return null;
  const d = normalizarData(v);
  if (d) return d;
  const n = normalizarNumero(v);
  if (n !== null) return n;
  return typeof v === "string" ? v.trim() : v;
}

/**
 * Junta as fontes a partir da base (uma linha de saída por linha da base) e
 * preenche cada coluna Aneel pela origem aprovada. Ligação: 1ª linha da fonte com a mesma chave.
 */
export function consolidar(fontes: Fonte[], juncao: Juncao, mapa: ItemMapa[], destino: AbaLayout) {
  const porId = new Map(fontes.map((f) => [f.id, f]));
  const base = porId.get(juncao.base);
  if (!base) throw new Error("Escolha a planilha base da junção.");
  const indices = new Map<string, { lig: Juncao["ligacoes"][number]; idx: Map<string, Linha> }>();
  for (const lig of juncao.ligacoes) {
    const f = porId.get(lig.fonte);
    if (!f || f.id === base.id) continue;
    const idx = new Map<string, Linha>();
    for (const l of f.linhas) {
      const k = chave(l[lig.chaveFonte]);
      if (k && !idx.has(k)) idx.set(k, l);
    }
    indices.set(f.id, { lig, idx });
  }
  const porCodigo = new Map(mapa.map((m) => [m.codigo, m]));
  let semLigacao = 0;
  const linhas = base.linhas.map((lb) => {
    const out: Linha = {};
    let faltou = false;
    for (const c of destino.colunas) {
      const o = porCodigo.get(c.codigo)?.origem;
      if (!o) { out[c.codigo] = null; continue; }
      if (o.fonte === base.id) { out[c.codigo] = normalizar(lb[o.coluna]); continue; }
      const ix = indices.get(o.fonte);
      const par = ix ? ix.idx.get(chave(lb[ix.lig.chaveBase])) : undefined;
      if (!par) faltou = true;
      out[c.codigo] = par ? normalizar(par[o.coluna]) : null;
    }
    if (faltou) semLigacao++;
    return out;
  });
  return { linhas, semLigacao };
}

/** Remove do mapeamento sugerido origens que não existem nas fontes enviadas. */
export function validarMapa(mapa: ItemMapa[], fontes: Fonte[], destino: AbaLayout): ItemMapa[] {
  const cols = new Map(fontes.map((f) => [f.id, new Set(f.colunas)]));
  const sugerido = new Map(mapa.map((m) => [m.codigo, m]));
  return destino.colunas.map((c) => {
    const m = sugerido.get(c.codigo);
    const ok = m?.origem && cols.get(m.origem.fonte)?.has(m.origem.coluna);
    return { codigo: c.codigo, origem: ok ? m!.origem : null, justificativa: ok ? m?.justificativa : undefined };
  });
}

/** Reaproveita um mapeamento aprovado antes, trocando o nome do arquivo pelo atual quando a aba e a coluna existem. */
export function reaproveitarMapa(anterior: ItemMapa[], fontes: Fonte[], destino: AbaLayout): ItemMapa[] {
  const ajustado = anterior.map((m) => {
    if (!m.origem) return m;
    const aba = m.origem.fonte.split(" › ").pop();
    const f = fontes.find((x) => x.id === m.origem!.fonte) ?? fontes.find((x) => x.aba === aba && x.colunas.includes(m.origem!.coluna));
    return f ? { ...m, origem: { fonte: f.id, coluna: m.origem.coluna } } : { ...m, origem: null };
  });
  return validarMapa(ajustado, fontes, destino);
}

/** Restore only valid configuration against reuploaded sources and the current layout. */
export function reaproveitarConfiguracoes(anterior: { juncao: Juncao; mapa: ItemMapa[] }, fontes: Fonte[], destino: AbaLayout) {
  if (!fontes.length) throw new Error("Reenvie as extrações antes de reaproveitar as configurações.");
  return { juncao: ajustarJuncao(anterior.juncao, fontes), mapa: reaproveitarMapa(anterior.mapa, fontes, destino) };
}

export function baixarAneel(destino: AbaLayout, linhas: Linha[], nome: string) {
  const aoa: unknown[][] = [[destino.titulo], [], destino.colunas.map((c) => c.nome), destino.colunas.map((c) => c.codigo)];
  for (const l of linhas) aoa.push(destino.colunas.map((c) => l[c.codigo] ?? null));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), destino.aba.slice(0, 31));
  XLSX.writeFile(wb, nome);
}

/** Mantém só ligações válidas para as planilhas carregadas. */
export function ajustarJuncao(j: Juncao, fontes: Fonte[]): Juncao {
  const porId = new Map(fontes.map((f) => [f.id, f]));
  const baseId = porId.has(j.base) ? j.base : fontes.find((f) => f.aba === j.base.split(" › ").pop())?.id ?? fontes[0]?.id ?? "";
  const base = porId.get(baseId);
  const ligacoes = j.ligacoes.flatMap((l) => {
    const f = porId.get(l.fonte) ?? fontes.find((x) => x.aba === l.fonte.split(" › ").pop());
    return f && f.id !== baseId && base?.colunas.includes(l.chaveBase) && f.colunas.includes(l.chaveFonte) ? [{ ...l, fonte: f.id }] : [];
  });
  return { base: baseId, ligacoes };
}

const normCol = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Propõe abas Aneel compatíveis: fração das colunas da aba (código ou nome) encontradas nas colunas das planilhas. */
export function sugerirAbas(fontes: Pick<Fonte, "colunas">[], abas: AbaLayout[], minimo = 0.3, max = 6): { aba: string; cobertura: number }[] {
  const origem = new Set(fontes.flatMap((f) => f.colunas.map(normCol)).filter((c) => c.length > 1));
  return abas
    .filter((a) => a.colunas.length)
    .map((a) => ({ aba: a.aba, cobertura: a.colunas.filter((c) => origem.has(normCol(c.codigo)) || origem.has(normCol(c.nome))).length / a.colunas.length }))
    .filter((s) => s.cobertura >= minimo)
    .sort((x, y) => y.cobertura - x.cobertura)
    .slice(0, max);
}
