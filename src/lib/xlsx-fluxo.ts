import { Inflate } from "fflate";
import * as XLSX from "xlsx";
import { nomesCabecalho } from "./sinonimos-vinculo";

/**
 * Leitor de XLSX por fluxo: lê o índice do ZIP, descompacta cada parte em blocos e
 * interpreta a aba linha a linha. Nunca monta a aba inteira como um único texto
 * (o navegador limita textos a ~512 MB). Reproduz os valores do leitor padrão
 * (`XLSX.read` + `sheet_to_json` com `defval: null` e `cellDates: true`).
 */

export type Linha = Record<string, unknown>;
export type LoteFluxo = { aba: string; colunas: string[]; linhas: Linha[]; linhasExcel: number[] };
export type AbaFluxo = { aba: string; colunas: string[]; registros: number; temCabecalho: boolean };
export type EntradaZip = { nome: string; metodo: number; compactado: number; tamanho: number; deslocamento: number };

/** Limite de texto do navegador (V8): 536.870.888 caracteres. */
export const LIMITE_TEXTO = 536_870_888;
const MB = 1024 * 1024;
export const formatarMB = (bytes: number) => `${Math.round(bytes / MB).toLocaleString("pt-BR")} MB`;

const u16 = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8);
const u32 = (b: Uint8Array, i: number) => (b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16)) + b[i + 3]! * 0x1000000;
const u64 = (b: Uint8Array, i: number) => u32(b, i) + u32(b, i + 4) * 0x100000000;
const bytes = async (arquivo: Blob, inicio: number, fim: number) => new Uint8Array(await arquivo.slice(inicio, fim).arrayBuffer());

export async function ehZip(arquivo: Blob) {
  const b = await bytes(arquivo, 0, 4);
  return b.length === 4 && u32(b, 0) === 0x04034b50;
}

/** Lê o diretório central do ZIP (com ZIP64) sem carregar o arquivo. */
export async function listarZip(arquivo: Blob): Promise<EntradaZip[]> {
  const tam = arquivo.size;
  const cauda = await bytes(arquivo, Math.max(0, tam - 65557), tam);
  let p = -1;
  for (let i = cauda.length - 22; i >= 0; i--) if (u32(cauda, i) === 0x06054b50) { p = i; break; }
  if (p < 0) throw new Error("arquivo não é uma planilha .xlsx válida (índice do ZIP não encontrado).");
  let total = u16(cauda, p + 10), tamDir = u32(cauda, p + 12), inicioDir = u32(cauda, p + 16);
  if (total === 0xffff || tamDir === 0xffffffff || inicioDir === 0xffffffff) {
    const loc = p - 20;
    if (loc >= 0 && u32(cauda, loc) === 0x07064b50) {
      const fim64 = u64(cauda, loc + 8);
      const r = await bytes(arquivo, fim64, fim64 + 56);
      total = u64(r, 32); tamDir = u64(r, 40); inicioDir = u64(r, 48);
    }
  }
  const dir = await bytes(arquivo, inicioDir, inicioDir + tamDir);
  const nomeDec = new TextDecoder();
  const out: EntradaZip[] = [];
  for (let i = 0, n = 0; n < total && i + 46 <= dir.length; n++) {
    if (u32(dir, i) !== 0x02014b50) throw new Error("índice do ZIP corrompido.");
    const metodo = u16(dir, i + 10), nl = u16(dir, i + 28), el = u16(dir, i + 30), cl = u16(dir, i + 32);
    let compactado = u32(dir, i + 20), tamanho = u32(dir, i + 24), deslocamento = u32(dir, i + 42);
    const nome = nomeDec.decode(dir.subarray(i + 46, i + 46 + nl));
    for (let e = i + 46 + nl, fimE = e + el; e + 4 <= fimE;) {
      const id = u16(dir, e), len = u16(dir, e + 2);
      if (id === 1) {
        let q = e + 4;
        if (tamanho === 0xffffffff) { tamanho = u64(dir, q); q += 8; }
        if (compactado === 0xffffffff) { compactado = u64(dir, q); q += 8; }
        if (deslocamento === 0xffffffff) { deslocamento = u64(dir, q); }
      }
      e += 4 + len;
    }
    out.push({ nome, metodo, compactado, tamanho, deslocamento });
    i += 46 + nl + el + cl;
  }
  return out;
}

/** Descompacta uma entrada em blocos de texto UTF-8. */
async function fluxoTexto(arquivo: Blob, e: EntradaZip, aoTexto: (t: string) => void) {
  const cab = await bytes(arquivo, e.deslocamento, e.deslocamento + 30);
  if (u32(cab, 0) !== 0x04034b50) throw new Error(`parte "${e.nome}" do arquivo está corrompida.`);
  const inicio = e.deslocamento + 30 + u16(cab, 26) + u16(cab, 28);
  const dec = new TextDecoder("utf-8");
  const leitor = arquivo.slice(inicio, inicio + e.compactado).stream().getReader();
  if (e.metodo === 0) {
    for (;;) { const { done, value } = await leitor.read(); if (done) break; aoTexto(dec.decode(value, { stream: true })); }
  } else if (e.metodo === 8) {
    const inf = new Inflate((dados) => aoTexto(dec.decode(dados, { stream: true })));
    for (;;) { const { done, value } = await leitor.read(); if (done) break; inf.push(value, false); }
    inf.push(new Uint8Array(0), true);
  } else throw new Error(`compactação ${e.metodo} não suportada em "${e.nome}".`);
  aoTexto(dec.decode());
}

async function lerTextoPequeno(arquivo: Blob, e: EntradaZip | undefined) {
  if (!e) return "";
  let s = ""; await fluxoTexto(arquivo, e, (t) => { s += t; }); return s;
}

const ENT: Record<string, string> = { "&quot;": '"', "&apos;": "'", "&gt;": ">", "&lt;": "<", "&amp;": "&" };
const encRe = /&(?:quot|apos|gt|lt|amp|#x?([\da-fA-F]+));/gi, codRe = /_x([\da-fA-F]{4})_/gi;
/** Igual ao `unescapexml` do leitor padrão. */
export function desescapar(s: string): string {
  if (s.indexOf("&") < 0 && s.indexOf("_x") < 0 && s.indexOf("<![CDATA[") < 0) return s;
  const i = s.indexOf("<![CDATA[");
  if (i === -1) return s.replace(encRe, (m, c) => ENT[m] || String.fromCharCode(parseInt(c, m.indexOf("x") > -1 ? 16 : 10)) || m).replace(codRe, (_m, c) => String.fromCharCode(parseInt(c, 16)));
  const j = s.indexOf("]]>");
  return desescapar(s.slice(0, i)) + s.slice(i + 9, j) + desescapar(s.slice(j + 3));
}

const sitRe = /<(?:\w+:)?t[^>]*>([^<]*)<\/(?:\w+:)?t>/g, rPhRe = /<(?:\w+:)?rPh.*?>([\s\S]*?)<\/(?:\w+:)?rPh>/g;
/** Igual ao `parse_si` do leitor padrão (texto simples ou runs ricos, sem fonética). */
export function textoSi(x: string): string {
  if (!x) return "";
  if (/^\s*<(?:\w+:)?t[^>]*>/.test(x)) return desescapar(x.slice(x.indexOf(">") + 1).split(/<\/(?:\w+:)?t>/)[0] || "");
  if (/<(?:\w+:)?r>/.test(x)) return desescapar((x.replace(rPhRe, "").match(sitRe) || []).join("").replace(/<[^>]*>/g, ""));
  return "";
}

async function lerStrings(arquivo: Blob, e: EntradaZip | undefined): Promise<string[]> {
  const out: string[] = [];
  if (!e) return out;
  let buf = "";
  await fluxoTexto(arquivo, e, (t) => {
    buf += t;
    let pos = 0;
    for (;;) {
      const a = buf.indexOf("<si", pos); if (a < 0) break;
      const ab = buf.indexOf(">", a); if (ab < 0) break;
      if (buf[ab - 1] === "/") { out.push(""); pos = ab + 1; continue; }
      const f = buf.indexOf("</si>", ab); if (f < 0) { pos = a; break; }
      out.push(textoSi(buf.slice(ab + 1, f).trim())); pos = f + 5;
    }
    buf = buf.slice(pos);
  });
  return out;
}

const regAttr = new Map<string, RegExp>();
const attr = (tag: string, nome: string) => {
  let re = regAttr.get(nome);
  if (!re) { re = new RegExp(`\\s${nome}="([^"]*)"`); regAttr.set(nome, re); }
  const m = re.exec(tag); return m ? m[1]! : undefined;
};

function lerEstilos(xml: string): boolean[] {
  const fmts: Record<number, string> = { ...(XLSX.SSF.get_table() as Record<number, string>) };
  for (const m of xml.matchAll(/<(?:\w+:)?numFmt\b[^>]*>/g)) {
    const id = attr(m[0], "numFmtId"), code = attr(m[0], "formatCode");
    if (id != null && code != null) fmts[+id] = desescapar(code);
  }
  const bloco = /<(?:\w+:)?cellXfs\b[^>]*>([\s\S]*?)<\/(?:\w+:)?cellXfs>/.exec(xml)?.[1] ?? "";
  return [...bloco.matchAll(/<(?:\w+:)?xf\b[^>]*>/g)].map((m) => { const f = fmts[+(attr(m[0], "numFmtId") ?? 0)]; return !!f && XLSX.SSF.is_date(f); });
}

const base = new Date(1899, 11, 30, 0, 0, 0), ref = new Date();
const dnthresh = base.getTime() + (ref.getTimezoneOffset() - base.getTimezoneOffset()) * 60000, refoffset = ref.getTimezoneOffset();
/** Igual ao `numdate` do leitor padrão. */
function numdate(v: number) {
  const out = new Date(); out.setTime(v * 24 * 60 * 60 * 1000 + dnthresh);
  if (out.getTimezoneOffset() !== refoffset) out.setTime(out.getTime() + (out.getTimezoneOffset() - refoffset) * 60000);
  return out;
}

const colIdx = (r: string) => { let n = 0; for (let i = 0; i < r.length; i++) { const c = r.charCodeAt(i) - 64; if (c < 1 || c > 26) break; n = 26 * n + c; } return n - 1; };
const celRe = /<(?:\w+:)?c[\s>\/]/g;

export type OpcoesFluxo = { tamanhoLote?: number; aoProgresso?: (registros: number) => void };

/** Lê todas as abas de um XLSX por fluxo, entregando linhas em lotes. */
export async function lerXlsxFluxo(arquivo: Blob, aoLote: (l: LoteFluxo) => void, opcoes: OpcoesFluxo = {}): Promise<AbaFluxo[]> {
  const tamLote = opcoes.tamanhoLote ?? 20000;
  const zip = await listarZip(arquivo);
  const porNome = new Map(zip.map((e) => [e.nome.replace(/^\//, ""), e]));
  const wbXml = await lerTextoPequeno(arquivo, porNome.get("xl/workbook.xml"));
  const relsXml = await lerTextoPequeno(arquivo, porNome.get("xl/_rels/workbook.xml.rels"));
  const date1904 = /date1904="(1|true)"/.test(wbXml);
  const rels = new Map<string, { alvo: string; tipo: string }>();
  for (const m of relsXml.matchAll(/<(?:\w+:)?Relationship\b[^>]*>/g)) rels.set(attr(m[0], "Id") ?? "", { alvo: attr(m[0], "Target") ?? "", tipo: attr(m[0], "Type") ?? "" });
  const caminho = (alvo: string) => alvo.startsWith("/") ? alvo.slice(1) : `xl/${alvo}`.replace(/\/\.\//g, "/");
  const relTipo = (t: string) => [...rels.values()].find((r) => r.tipo.endsWith(`/${t}`));
  const sstRel = relTipo("sharedStrings"), stRel = relTipo("styles");
  const strings = await lerStrings(arquivo, porNome.get(sstRel ? caminho(sstRel.alvo) : "xl/sharedStrings.xml"));
  const datas = lerEstilos(await lerTextoPequeno(arquivo, porNome.get(stRel ? caminho(stRel.alvo) : "xl/styles.xml")));
  const abas = [...wbXml.matchAll(/<(?:\w+:)?sheet\b[^>]*>/g)].map((m) => ({ nome: desescapar(attr(m[0], "name") ?? ""), rid: /\sr:id="([^"]*)"/.exec(m[0])?.[1] ?? "" }));
  const resultado: AbaFluxo[] = [];
  for (const aba of abas) {
    const rel = rels.get(aba.rid);
    if (!rel || !rel.tipo.endsWith("/worksheet")) continue;
    const entrada = porNome.get(caminho(rel.alvo));
    if (!entrada) throw new Error(`a aba "${aba.nome}" não foi encontrada dentro do arquivo.`);
    resultado.push(await lerAba(arquivo, entrada, aba.nome, strings, datas, date1904, tamLote, aoLote, opcoes.aoProgresso));
  }
  return resultado;
}

type Celula = { c: number; v: unknown };

function valorCelula(tag: string, corpo: string, strings: string[], datas: boolean[], date1904: boolean): unknown | typeof SEM {
  const t = attr(tag, "t");
  const mv = corpo ? /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(corpo) : null;
  const v = mv && mv[1] !== "" ? desescapar(mv[1]!) : undefined;
  if (t == null && v === undefined) return SEM;
  switch (t ?? "n") {
    case "n": {
      if (v == null || v === "") return SEM;
      let n = parseFloat(v);
      const s = attr(tag, "s");
      if (datas[s !== undefined ? +s : 0] && s !== undefined) { if (date1904) n += 1462; return numdate(n); }
      return n;
    }
    case "s": if (v === undefined) return SEM; return strings[parseInt(v, 10)];
    case "str": return v ?? "";
    case "inlineStr": { const m = /<(?:\w+:)?is>([\s\S]*?)<\/(?:\w+:)?is>/.exec(corpo); return m ? textoSi(m[1]!) : ""; }
    case "b": return v === "1" || v === "true" || v === "TRUE";
    case "d": return v === undefined ? SEM : new Date(v);
    case "e": return null;
    default: return v === undefined ? SEM : v;
  }
}
const SEM = Symbol("sem-valor");

function celulasDaLinha(xml: string, strings: string[], datas: boolean[], date1904: boolean): Celula[] {
  const out: Celula[] = [];
  celRe.lastIndex = 0;
  let m: RegExpExecArray | null, seq = -1;
  const inicios: number[] = [];
  while ((m = celRe.exec(xml))) inicios.push(m.index);
  for (let k = 0; k < inicios.length; k++) {
    const seg = xml.slice(inicios[k], inicios[k + 1] ?? xml.length);
    const fimTag = seg.indexOf(">");
    const tag = seg.slice(0, fimTag + 1);
    const corpo = tag.endsWith("/>") ? "" : seg.slice(fimTag + 1);
    const r = attr(tag, "r");
    const c = r ? colIdx(r) : seq + 1;
    seq = c;
    const v = valorCelula(tag, corpo, strings, datas, date1904);
    if (v !== SEM) out.push({ c, v });
  }
  return out;
}

const decodeRef = (r: string) => { const m = /^([A-Z]+)(\d+)$/.exec(r.replace(/\$/g, "")); return m ? { c: colIdx(m[1]!), r: +m[2]! - 1 } : null; };

async function lerAba(arquivo: Blob, entrada: EntradaZip, nome: string, strings: string[], datas: boolean[], date1904: boolean, tamLote: number, aoLote: (l: LoteFluxo) => void, aoProgresso?: (n: number) => void): Promise<AbaFluxo> {
  let buf = "", dim: { s: { r: number; c: number }; e: { c: number } } | null = null, cabecalhoLido = false, temCabecalho = false;
  let chaves: string[] = [], inicioCol = 0, registros = 0, lote: Linha[] = [], loteN: number[] = [], linhaAtual = 0;
  const emitir = () => { if (lote.length) { aoLote({ aba: nome, colunas: chaves, linhas: lote, linhasExcel: loteN }); registros += lote.length; aoProgresso?.(registros); lote = []; loteN = []; } };
  const definirCabecalho = (cels: Celula[]) => {
    const ini = dim ? dim.s.c : cels.length ? Math.min(...cels.map((c) => c.c)) : 0;
    const fim = dim ? dim.e.c : cels.length ? Math.max(...cels.map((c) => c.c)) : -1;
    inicioCol = ini;
    const raw: unknown[] = Array.from({ length: fim - ini + 1 }, () => undefined);
    for (const c of cels) if (c.c >= ini && c.c <= fim) raw[c.c - ini] = c.v;
    const originais = raw.filter((v) => v != null && String(v).trim());
    const duplicado = new Set(originais.map(String)).size < originais.length;
    if (duplicado) chaves = nomesCabecalho(raw);
    else {
      const cnt: Record<string, number> = {};
      chaves = raw.map((v) => {
        const base = v == null ? "__EMPTY" : v instanceof Date ? XLSX.SSF.format(14, v) : typeof v === "number" ? XLSX.SSF.format("General", v) : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v);
        let nomeC = base, n = cnt[base] || 0;
        if (!n) cnt[base] = 1; else { do { nomeC = `${base}_${n++}`; } while (cnt[nomeC]); cnt[base] = n; cnt[nomeC] = 1; }
        return nomeC;
      });
    }
    temCabecalho = originais.length > 0;
    cabecalhoLido = true;
  };
  const processarLinha = (rowTag: string, corpo: string) => {
    const r = attr(rowTag, "r");
    linhaAtual = r != null ? parseInt(r, 10) : linhaAtual + 1;
    const cels = corpo ? celulasDaLinha(corpo, strings, datas, date1904) : [];
    if (!cabecalhoLido) {
      if (dim && linhaAtual - 1 < dim.s.r) return;
      if (!dim && !cels.length) return;
      definirCabecalho(cels); return;
    }
    if (!cels.length) return;
    const o: Linha = {};
    for (const k of chaves) o[k] = null;
    let vazio = true;
    for (const c of cels) {
      const k = chaves[c.c - inicioCol];
      if (k === undefined) continue;
      o[k] = c.v;
      if (c.v != null) vazio = false;
    }
    if (vazio) return;
    lote.push(o); loteN.push(linhaAtual);
    if (lote.length >= tamLote) emitir();
  };
  await fluxoTexto(arquivo, entrada, (t) => {
    buf += t;
    let pos = 0;
    if (!dim && !cabecalhoLido) {
      const sd = buf.indexOf("<sheetData");
      const cab = sd >= 0 ? buf.slice(0, sd) : "";
      const d = /<(?:\w+:)?dimension\b[^>]*\sref="([^"]+)"/.exec(cab);
      if (d) { const [a, b] = d[1]!.split(":"); const s = decodeRef(a!), e = decodeRef(b ?? a!); if (s && e) dim = { s, e: { c: e.c } }; }
    }
    for (;;) {
      const a = buf.indexOf("<row", pos); if (a < 0) { pos = Math.max(pos, buf.length - 8); break; }
      const ab = buf.indexOf(">", a); if (ab < 0) { pos = a; break; }
      const tag = buf.slice(a, ab + 1);
      if (tag.endsWith("/>")) { processarLinha(tag, ""); pos = ab + 1; continue; }
      const f = buf.indexOf("</row>", ab); if (f < 0) { pos = a; break; }
      processarLinha(tag, buf.slice(ab + 1, f)); pos = f + 6;
    }
    buf = buf.slice(pos);
  });
  emitir();
  return { aba: nome, colunas: chaves, registros, temCabecalho };
}

/** Acima disto (aba ou textos compartilhados descompactados) a leitura usa o fluxo. */
export const LIMITE_LEITURA_PADRAO = 96 * MB;

export type ModoLeitura = { modo: "padrao" } | { modo: "xlsx"; maiorParte: number } | { modo: "texto" };

/** Escolhe o leitor: arquivos pequenos seguem o leitor padrão (resultado idêntico ao histórico). */
export async function escolherLeitura(arquivo: File): Promise<ModoLeitura> {
  const nome = arquivo.name.toLowerCase();
  if (/\.(csv|txt)$/.test(nome)) return arquivo.size > LIMITE_LEITURA_PADRAO ? { modo: "texto" } : { modo: "padrao" };
  if (/\.(xlsx|xlsm)$/.test(nome) && await ehZip(arquivo)) {
    const zip = await listarZip(arquivo);
    const maior = Math.max(0, ...zip.filter((e) => /^xl\/(worksheets\/.*\.xml|sharedStrings\.xml)$/i.test(e.nome)).map((e) => e.tamanho));
    return maior > LIMITE_LEITURA_PADRAO ? { modo: "xlsx", maiorParte: maior } : { modo: "padrao" };
  }
  if (/\.(xlsb|xls)$/.test(nome)) {
    const maior = await ehZip(arquivo) ? Math.max(0, ...(await listarZip(arquivo)).map((e) => e.tamanho)) : arquivo.size;
    if (maior > LIMITE_TEXTO) throw new Error(`arquivo acima do limite de leitura (${formatarMB(maior)}; limite ${formatarMB(LIMITE_TEXTO)} para .xls/.xlsb). Salve como .xlsx ou CSV e envie de novo.`);
  }
  return { modo: "padrao" };
}
