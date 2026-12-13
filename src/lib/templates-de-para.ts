import * as XLSX from 'xlsx';
import { z } from 'zod';
import { itemMapaSchema, paresLigacao, juncaoSchema, type Fonte, type ItemMapa, type Juncao } from './formatacao';
const valor = z.union([z.string().max(1000), z.number(), z.boolean(), z.null()]);
export const tabelaTemplateSchema = z.object({ tabela: z.string().min(1).max(300), linhaCabecalho: z.number().int().min(1).max(200), colunas: z.array(z.string().min(1).max(300)).min(1).max(400), amostra: z.array(z.record(valor)).max(3), formulas: z.array(z.object({ celula: z.string().max(30), expressao: z.string().max(1000) })).max(30) });
export const resumoTemplateSchema = z.array(tabelaTemplateSchema).min(1).max(30).refine(s=>JSON.stringify(s).length<=120000,'A prévia excede o limite. Reduza as tabelas ou o conteúdo dos exemplos.');
export type ResumoTemplate = z.infer<typeof resumoTemplateSchema>;
export const alvoTemplatesSchema = z.object({ layoutId: z.string().uuid(), aba: z.string().min(1).max(120), frente: z.number().int().min(0).max(199) });
export const uploadTemplateSchema = alvoTemplatesSchema.extend({ lado: z.enum(['DE', 'PARA']), nome: z.string().trim().min(1).max(120), versaoAnterior: z.number().int().min(0), arquivoNome: z.string().min(1).max(300).regex(/\.(xlsx|xls|xlsb|csv|txt)$/i), base64: z.string().min(1).max(14_000_000), resumo: resumoTemplateSchema });
export const propostaTemplatesSchema = alvoTemplatesSchema.extend({ templateIds: z.array(z.string().uuid()).min(2).max(12) });
export const aprovarTemplateSchema = propostaTemplatesSchema.extend({ nome: z.string().trim().min(1).max(120), versaoAnterior: z.number().int().min(0), mapa: z.array(itemMapaSchema).max(400), juncao: juncaoSchema, observacoes: z.string().max(4000) });
export type TemplateReferencia = { id: string; lado: string; arquivo_nome: string; resumo: unknown };
export function fontesTemplates(templates: TemplateReferencia[]): Fonte[] {
  return templates.filter(t => t.lado === 'DE').flatMap(t => resumoTemplateSchema.parse(t.resumo).map(s => ({ id: `template:${t.id} › ${s.tabela}`, arquivo: t.arquivo_nome, aba: s.tabela, colunas: s.colunas, linhas: s.amostra })));
}
export function validarCorrelacao(mapa: ItemMapa[], juncao: Juncao, fontes: Fonte[], codigos: string[]) {
  const existe = (f: string, c: string) => fontes.some(x => x.id === f && x.colunas.includes(c));
  if (!fontes.some(f => f.id === juncao.base)) throw new Error('Escolha uma tabela base dos templates DE.');
  if (juncao.agrupamento?.some(c => !existe(juncao.base, c)) || juncao.ligacoes.some(l => { const ps = paresLigacao(l); return !ps.length || ps.some(([b, f]) => !existe(juncao.base, b) || !existe(l.fonte, f)); })) throw new Error('Chave de busca não existe nos templates.');
  if (!mapa.some(m => m.origem || m.calculo)) throw new Error('Configure ao menos um campo antes de aprovar.');
  if (new Set(mapa.map(m => m.codigo)).size !== mapa.length || mapa.some(m => !codigos.includes(m.codigo))) throw new Error('Campo de destino inválido ou duplicado.');
  for (const m of mapa) {
    if ((m.origem || m.calculo) && (!m.revisado || !m.justificativa?.trim())) throw new Error('Revise e justifique cada campo configurado antes de aprovar.');
    if (m.origem && m.calculo) throw new Error('Escolha origem direta ou cálculo, não ambos.');
    if (m.origem && !existe(m.origem.fonte, m.origem.coluna)) throw new Error('Origem não existe nos templates DE.');
    if (m.calculo?.operandos.some(o => 'fonte' in o && (!existe(o.fonte, o.coluna) || o.filtros.some(f => !existe(o.fonte, f.coluna))))) throw new Error('Operando não existe nos templates DE.');
  }
}
/** Explicit reuse resolves only the exact file and sheet; no first-sheet fallback. */
export function adaptarCorrelacao(mapa: ItemMapa[], juncao: Juncao, modelos: Fonte[], atuais: Fonte[]) {
  const resolver = (id: string) => {
    const m = modelos.find(f => f.id === id);
    const candidatos = m ? atuais.filter(f => f.arquivo === m.arquivo && f.aba === m.aba) : [];
    return candidatos.length === 1 ? candidatos[0]!.id : id;
  };
  return { mapa: mapa.map(m => ({ ...m, origem: m.origem ? { ...m.origem, fonte: resolver(m.origem.fonte) } : null, ...(m.calculo ? { calculo: { ...m.calculo, operandos: m.calculo.operandos.map(o => 'fonte' in o ? { ...o, fonte: resolver(o.fonte) } : o) } } : {}), revisado: false })), juncao: { ...juncao, base: resolver(juncao.base), ligacoes: juncao.ligacoes.map(l => ({ ...l, fonte: resolver(l.fonte) })) } };
}
/** Parse only a bounded preview; formula strings are evidence, never executable code. */
export async function lerTemplate(file: File, linhaCabecalho: number): Promise<ResumoTemplate> {
  if (!/\.(xlsx|xls|xlsb|csv|txt)$/i.test(file.name) || file.size > 10_000_000) throw new Error('Use XLSX, XLS, XLSB, CSV ou TXT de até 10 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let entrada: string | Uint8Array = bytes;
  if (/\.(txt|csv)$/i.test(file.name)) {
    const enc = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : 'utf-8';
    try { entrada = new TextDecoder(enc, { fatal: true }).decode(bytes); } catch { entrada = new TextDecoder('windows-1252').decode(bytes); }
    entrada = entrada.replace(/^\uFEFF/, '');
  }
  const wb = XLSX.read(entrada, { type: typeof entrada === 'string' ? 'string' : 'array', sheetRows: linhaCabecalho + 4, cellFormula: true });
  const tabelas = wb.SheetNames.slice(0, 30).flatMap(tabela => {
    const ws = wb.Sheets[tabela]; if (!ws) return [];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null, range: 0 });
    const header = rows[linhaCabecalho - 1] ?? [];
    const campos = header.map((v, i) => ({ nome: String(v ?? '').trim().slice(0, 300), i })).filter(c => c.nome);
    if (!campos.length) return [];
    if (new Set(campos.map(c => c.nome)).size !== campos.length) throw new Error(`Cabeçalhos repetidos em ${tabela}. Selecione a linha com códigos únicos.`);
    const amostra = rows.slice(linhaCabecalho, linhaCabecalho + 3).filter(r => r.some(v => v != null && v !== '')).map(r => Object.fromEntries(campos.map(c => { const v = r[c.i]; return [c.nome, typeof v === 'number' || typeof v === 'boolean' ? v : v == null ? null : String(v).slice(0, 1000)]; })));
    const formulas = Object.entries(ws).filter(([k, c]) => !k.startsWith('!') && c.f).slice(0, 30).map(([celula, c]) => ({ celula, expressao: String(c.f).slice(0, 1000) }));
    return [{ tabela, linhaCabecalho, colunas: campos.map(c => c.nome), amostra, formulas }];
  });
  if (!tabelas.length) throw new Error('Nenhum cabeçalho encontrado. Confira a linha informada.');
  return resumoTemplateSchema.parse(tabelas);
}
export async function arquivoTemplateBase64(file: File) { const bytes = new Uint8Array(await file.arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); }
