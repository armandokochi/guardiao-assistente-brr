import { z } from "zod";
import { aplicarDerivadas, calculoValido, itemMapaSchema, juncaoSchema, paresLigacao, regraValida, temPreenchimento, type Fonte, type ItemMapa, type Juncao } from "./formatacao";
import type { AbaLayout } from "./layout-aneel";

export const TAMANHO_LOTE = 8;
export type DiagnosticoIA = { recuperados: number; pendentes: number; erros: string[]; tamanhosPrompt: number[]; falha?: string };
export type PropostaMapeamento = { juncao: Juncao; mapa: ItemMapa[]; observacoes: string; diagnostico?: DiagnosticoIA };
export type FonteIA = Pick<Fonte, "id" | "colunas"> & { amostra: Record<string, unknown>[]; registros?: number | undefined; chaves?: { coluna: string; amostrados: number; preenchidos: number; distintos: number }[] | undefined };
const objeto = (v: unknown): Record<string, unknown> | null => v !== null && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null;

/** Remove só vírgulas finais fora de strings; nunca altera o conteúdo dos valores. */
function semVirgulasFinais(t: string) {
  let out = "", aspas = false, escape = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (aspas) { out += c; if (escape) escape = false; else if (c === "\\") escape = true; else if (c === '"') aspas = false; continue; }
    if (c === '"') aspas = true;
    if (c === "," && /^[\s]*[}\]]/.test(t.slice(i + 1))) continue;
    out += c;
  }
  return out;
}
/** Busca objetos balanceados, ignorando cercas e texto externo. Não usa eval nem executa conteúdo. */
export function extrairJsonTolerante(texto: string): unknown {
  for (let inicio = 0; inicio < texto.length; inicio++) {
    if (texto[inicio] !== "{") continue;
    let nivel = 0, aspas = false, escape = false;
    for (let i = inicio; i < texto.length; i++) {
      const c = texto[i]!;
      if (aspas) { if (escape) escape = false; else if (c === "\\") escape = true; else if (c === '"') aspas = false; continue; }
      if (c === '"') aspas = true;
      else if (c === "{") nivel++;
      else if (c === "}" && --nivel === 0) {
        try { return JSON.parse(semVirgulasFinais(texto.slice(inicio, i + 1))); } catch { break; }
      }
    }
  }
  throw new Error("Resposta da IA fora do formato JSON.");
}

/** Schema estrito derivado dos contratos existentes; campos opcionais são nullable no transporte. */
export function schemaEstrito(s: z.ZodTypeAny): Record<string, unknown> {
  if (s instanceof z.ZodOptional || s instanceof z.ZodNullable) return { anyOf: [schemaEstrito(s.unwrap()), { type: "null" }] };
  if (s instanceof z.ZodDefault) return schemaEstrito(s.removeDefault());
  if (s instanceof z.ZodEffects) return schemaEstrito(s.innerType());
  if (s instanceof z.ZodObject) {
    const shape: Record<string, z.ZodTypeAny> = s.shape;
    return { type: "object", properties: Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, schemaEstrito(v)])), required: Object.keys(shape), additionalProperties: false };
  }
  if (s instanceof z.ZodArray) return { type: "array", items: schemaEstrito(s.element) };
  if (s instanceof z.ZodUnion || s instanceof z.ZodDiscriminatedUnion) return { anyOf: s.options.map((v: z.ZodTypeAny) => schemaEstrito(v)) };
  if (s instanceof z.ZodEnum) return { type: "string", enum: s.options };
  if (s instanceof z.ZodLiteral) return { type: typeof s.value, enum: [s.value] };
  if (s instanceof z.ZodString) return { type: "string" };
  if (s instanceof z.ZodNumber) return { type: "number" };
  if (s instanceof z.ZodBoolean) return { type: "boolean" };
  if (s instanceof z.ZodNull) return { type: "null" };
  throw new Error("Contrato de saída não suportado.");
}
/** Remove null apenas em propriedades opcionais, inclusive nos passos e operandos. */
function limparOpcionais(v: unknown, s: z.ZodTypeAny): unknown {
  if (s instanceof z.ZodOptional || s instanceof z.ZodNullable) return v == null ? v : limparOpcionais(v, s.unwrap());
  if (s instanceof z.ZodDefault) return limparOpcionais(v, s.removeDefault());
  if (s instanceof z.ZodEffects) return limparOpcionais(v, s.innerType());
  if (s instanceof z.ZodArray && Array.isArray(v)) return v.map(x => limparOpcionais(x, s.element));
  if (s instanceof z.ZodUnion || s instanceof z.ZodDiscriminatedUnion) {
    for (const opcao of s.options as z.ZodTypeAny[]) { const candidato = limparOpcionais(v, opcao); if (opcao.safeParse(candidato).success) return candidato; }
  }
  const o = objeto(v);
  if (s instanceof z.ZodObject && o) {
    const out = { ...o }; const shape: Record<string, z.ZodTypeAny> = s.shape;
    for (const [k, tipo] of Object.entries(shape)) {
      if (!(k in out)) continue;
      if (out[k] === null && (tipo instanceof z.ZodOptional || tipo instanceof z.ZodDefault)) delete out[k];
      else out[k] = limparOpcionais(out[k], tipo);
    }
    return out;
  }
  return v;
}
export const respostaMapaSchema = z.object({ juncao: juncaoSchema, mapa: z.array(itemMapaSchema), observacoes: z.string() });
export const SAIDA_MAPEAMENTO = schemaEstrito(respostaMapaSchema);

export function validarProposta(bruto: unknown, destino: AbaLayout, fontes: Pick<Fonte, "id" | "colunas">[], juncaoAnterior?: Juncao, tabelas?: { id: string; chaves: string[]; resultados: string[] }[]) {
  const o = objeto(bruto);
  const j = juncaoSchema.safeParse(limparOpcionais(o?.['juncao'], juncaoSchema));
  let juncao: Juncao = juncaoAnterior ?? { base: "", ligacoes: [] };
  const erros: string[] = [];
  if (j.success) {
    const fs = fontes.map(f => ({ ...f, arquivo: f.id, aba: f.id, linhas: [] }));
    const ds = j.data.derivadas ?? [];
    const derivadasOk = ds.every(d => fontes.some(f => f.id === d.fonte && d.partes.every(p => 'texto' in p || f.colunas.includes(p.coluna))));
    const ajustadas = aplicarDerivadas(fs, ds);
    const existe = (id: string, c: string) => ajustadas.some(f => f.id === id && f.colunas.includes(c));
    if (derivadasOk && ajustadas.some(f => f.id === j.data.base) && j.data.ligacoes.every(l => paresLigacao(l).length > 0 && paresLigacao(l).every(([a,b]) => existe(j.data.base,a) && existe(l.fonte,b))) && (j.data.filtros??[]).every(f => existe(j.data.base,f.coluna)) && (j.data.agrupamento??[]).every(c=>existe(j.data.base,c))) {
      if (!juncaoAnterior?.base) juncao = j.data;
      else if (JSON.stringify(j.data) !== JSON.stringify(juncaoAnterior)) erros.push("Ligação: proposta diferente da ligação já recuperada; preservada para revisão.");
    } else erros.push("Ligação: fonte, coluna ou chave derivada inexistente.");
  } else erros.push("Ligação: estrutura fora do contrato.");
  const fs = aplicarDerivadas(fontes.map(f=>({...f, arquivo:f.id, aba:f.id, linhas:[]})), juncao.derivadas);
  const itens = Array.isArray(o?.['mapa']) ? o['mapa'] : [];
  const validos: ItemMapa[] = [], mapa: ItemMapa[] = [];
  for (const c of destino.colunas) {
    const candidatos = itens.filter(v => objeto(v)?.['codigo'] === c.codigo);
    let motivo = candidatos.length !== 1 ? (candidatos.length ? "código duplicado na resposta" : "campo ausente na resposta") : "";
    const p = itemMapaSchema.safeParse(limparOpcionais(candidatos[0], itemMapaSchema));
    if (!motivo && !p.success) motivo = p.error.issues.map(i => `${i.path.join('.') || 'item'}: ${i.code}`).join('; ');
    if (!motivo && p.success) {
      const m = p.data;
      if (m.origem && !fs.some(f => f.id === m.origem!.fonte && f.colunas.includes(m.origem!.coluna))) motivo = "origem: fonte/coluna inexistente";
      if (m.calculo && !calculoValido(m.calculo,fs)) motivo = "cálculo: fonte/coluna/filtro inexistente";
      if (m.regra && !regraValida(m.regra,fs,destino)) motivo = "regra: fonte/coluna inexistente";
      if (m.regra && tabelas && m.regra.passos.some(p=>p.tipo==='dominio' && !tabelas.some(t=>t.id===p.tabelaId && t.resultados.includes(p.colunaResultado) && t.chaves.length===p.chaves.length))) motivo = "regra: tabela de domínio, chave ou resultado inexistente";
      if (!motivo) { const item = {...m, revisado:false, ...(temPreenchimento(m)?{propostaIA:true}:{})}; validos.push(item); mapa.push(item); continue; }
    }
    const razao = `${c.codigo}: ${motivo || 'item inválido'}`;
    erros.push(razao);
    mapa.push({ codigo:c.codigo, origem:null, revisado:false, justificativa:`Pendente: ${razao}`.slice(0,1000) });
  }
  return { mapa, validos, erros, juncao };
}

export function mesclarProposta(anterior: ItemMapa[], proposta: ItemMapa[]): ItemMapa[] {
  return proposta.map(m => { const antigo = anterior.find(a=>a.codigo===m.codigo); return antigo && (antigo.revisado || (!temPreenchimento(m) && temPreenchimento(antigo))) ? antigo : m; });
}

export function resumoCustoIA(campos: number, documentos: number) {
  const lotes = Math.ceil(campos / TAMANHO_LOTE);
  return `${documentos} documento(s) · ${lotes} lote(s), até ${lotes * 3} chamadas incluindo correções. Estimativa de referência: cerca de ${lotes * 2} créditos sem correções (10.000 tokens de entrada + 8.000 de saída por lote, tarifas atuais do modelo). O custo real pode ser maior com raciocínio e correções; não é teto nem cotação. Referências limitadas a 8.000 caracteres.`;
}
