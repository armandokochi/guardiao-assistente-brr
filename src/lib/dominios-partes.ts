import { z } from "zod";
import { LINHAS_PARTE_DOMINIO, MAX_LINHAS_REFERENCIA, linhaDominioSchema, metaReferenciaSchema, lerPlanilhaDominio, tabelaReferencia, type LinhaDominio, type ReferenciaDominio, type TabelaDominio, type TabelaDominioEntrada } from "./dominios";

export const MAX_BYTES_PARTE_DOMINIO = 2 * 1024 * 1024;
export const parteDominioSchema = z.array(linhaDominioSchema).min(1).max(LINHAS_PARTE_DOMINIO);
export const prefixoDominioSchema = z.string().regex(/^dominios-partes\/[^/]+\/[0-9a-f-]{36}$/);
export const confirmarParteSchema = z.object({ prefixo: prefixoDominioSchema, modelo: z.enum(["origem65", "materiais"]), meta: metaReferenciaSchema, indice: z.number().int().min(0).max(499), hash: z.string().regex(/^[0-9a-f]{64}$/), linhas: z.number().int().positive().max(LINHAS_PARTE_DOMINIO) });
export const assinarParteSchema = z.object({ prefixo: prefixoDominioSchema, indice: z.number().int().min(0).max(499) });
export const caminhoParteDominio = (prefixo: string, indice: number) => `${prefixo}/dados/${indice}.json`;
export async function hashDominio(bytes: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes).buffer);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
}
export async function hashMetaDominio(modelo: string, meta: z.infer<typeof metaReferenciaSchema>) {
  return hashDominio(new TextEncoder().encode(JSON.stringify({ modelo, chaves: meta.colunasChave, resultados: meta.colunasResultado })));
}
export function validarMetaReferencia(modelo: "origem65" | "materiais", meta: z.infer<typeof metaReferenciaSchema>) {
  const chave = modelo === "origem65" ? "REGISTRO_ORIGEM65" : "REGISTRO_MATERIAL";
  const campos = modelo === "origem65" ? ["codreg_ano", "numobra", "vallct_lct", "codntz_lct"] : ["COD_ITEM"];
  if (meta.colunasChave.length !== 1 || meta.colunasChave[0] !== chave || meta.colunasResultado.some(c => !campos.includes(c)) || campos.slice(0, modelo === "origem65" ? 3 : 1).some(c => !meta.colunasResultado.includes(c)) || new Set(meta.colunasResultado).size !== meta.colunasResultado.length) throw new Error("Colunas incompatíveis com o modelo da base comparativa.");
}
export function validarLinhasParte(linhas: LinhaDominio[], indice: number, modelo: "origem65" | "materiais", meta: z.infer<typeof metaReferenciaSchema>) {
  validarMetaReferencia(modelo, meta);
  const chave = meta.colunasChave[0]!;
  const permitidas = [...meta.colunasChave, ...meta.colunasResultado];
  linhas.forEach((l, i) => {
    if (l.valores[chave] !== indice * LINHAS_PARTE_DOMINIO + i + 1 || Object.keys(l.valores).some(c => !permitidas.includes(c)) || permitidas.some(c => !(c in l.valores))) throw new Error("Registros incompletos ou identificadores repetidos na parte da tabela.");
  });
}
export function serializarParteDominio(linhas: LinhaDominio[]) {
  const bytes = new TextEncoder().encode(JSON.stringify(linhas));
  if (bytes.byteLength > MAX_BYTES_PARTE_DOMINIO) throw new Error("Parte da tabela acima de 2 MB. Nenhum registro foi cortado.");
  return bytes;
}
export function conferirVolumeReferencia(total: number) {
  if (!total || total > MAX_LINHAS_REFERENCIA) throw new Error("A base comparativa deve ter de 1 até 1 milhão de registros. Nenhum registro foi cortado.");
}

/** XLSX is parsed in small batches; only comparative columns survive each batch. */
export async function lerArquivoReferencia(bytes: Uint8Array, arquivo: string, modelo: "origem65" | "materiais", fonte: string, aba?: string): Promise<TabelaDominioEntrada> {
  if (!/\.xlsx$/i.test(arquivo)) return tabelaReferencia(modelo, lerPlanilhaDominio(bytes, arquivo, aba), fonte);
  const { lerXlsxFluxo } = await import("./xlsx-fluxo");
  const linhas: LinhaDominio[] = [];
  let tabela: TabelaDominioEntrada | undefined;
  let escolhida = aba;
  const blob = await new Response(Uint8Array.from(bytes).buffer).blob();
  const abas = await lerXlsxFluxo(blob, lote => {
    escolhida ??= lote.aba;
    if (lote.aba !== escolhida) return;
    const t = tabelaReferencia(modelo, lote.linhas, fonte);
    tabela ??= t;
    if (JSON.stringify(t.colunasResultado) !== JSON.stringify(tabela.colunasResultado)) throw new Error("Cabeçalho divergente entre partes da planilha.");
    const chave = t.colunasChave[0]!;
    for (const l of t.linhas) { l.valores[chave] = linhas.length + 1; linhas.push(l); }
    conferirVolumeReferencia(linhas.length);
  }, { tamanhoLote: LINHAS_PARTE_DOMINIO });
  if (!tabela || !linhas.length || (aba ? !abas.some(a => a.aba === aba) : abas[0]?.aba !== escolhida)) throw new Error("A aba escolhida está vazia ou não existe na planilha. Nenhuma tabela foi criada.");
  return { ...tabela, linhas };
}

/** Somente as bases selecionadas são baixadas, com hash e contagem de cada parte. */
export async function carregarPartesDominio(tabela: TabelaDominio, links: { referencia: ReferenciaDominio; urls: string[] }, buscar: typeof fetch = fetch): Promise<TabelaDominio> {
  if (!tabela.referenciaPartes || JSON.stringify(tabela.referenciaPartes) !== JSON.stringify(links.referencia) || links.urls.length !== links.referencia.partes.length) throw new Error("A versão da tabela mudou. Selecione a base novamente.");
  const linhas: LinhaDominio[] = [];
  for (const [i, parte] of links.referencia.partes.entries()) {
    const r = await buscar(links.urls[i]!);
    if (!r.ok) throw new Error(`Não foi possível ler a parte ${i + 1} da tabela. A base não foi usada parcialmente.`);
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.byteLength > MAX_BYTES_PARTE_DOMINIO || await hashDominio(bytes) !== parte.hash) throw new Error(`Parte ${i + 1} da tabela incompleta ou alterada. A base não foi usada parcialmente.`);
    const dados = parteDominioSchema.parse(JSON.parse(new TextDecoder().decode(bytes)));
    if (dados.length !== parte.linhas) throw new Error("Contagem de registros da tabela divergente. A base não foi usada parcialmente.");
    validarLinhasParte(dados, i, links.referencia.modelo, tabela);
    for (const l of dados) linhas.push(l);
  }
  if (linhas.length !== links.referencia.total) throw new Error("Base comparativa incompleta. Nenhuma linha parcial foi usada.");
  return { ...tabela, linhas };
}