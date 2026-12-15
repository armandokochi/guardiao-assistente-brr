import * as XLSX from "xlsx";
import { z } from "zod";
import { normalizarData, normalizarNumero, type Linha } from "./planilha";
import { calculoSchema, executarCalculo, somarRegistros, chaveCalculo, type Calculo } from "./calculos-formatacao";
import type { AbaLayout } from "./layout-aneel";
import { converterSaida, ehMonetario, arredondar2, tipoSaidaSchema, tipoSugerido } from "./tipos-saida";
import { nomesCabecalho } from "./sinonimos-vinculo";
import { CAMPO_ANEEL, executarRegra, referenciasRegra, regraSchema, remapearRegra } from "./regras-campo";
import type { TabelaDominioEntrada } from "./dominios";
import { campoDoPerfilROA, criarAvisosROA, type ReferenciaAvisoROA } from "./avisos-roa";
import { converterCodigoROA, temContratoSaidaROA, valorEscritaROA } from "./tipos-saida-roa";
import { valorSemDadoPrevia, valorExportacaoRoa, type PoliticaSemValor, type IndicacaoSemValor } from "./sem-valor-roa";

/** Uma fonte = uma aba de um arquivo de extração. */
export type Fonte = { id: string; arquivo: string; aba: string; colunas: string[]; linhas: Linha[]; linhasExcel?: number[]; /** Arquivos enviados em partes e consolidados nesta origem. */ partes?: { arquivo: string; registros: number }[]; /** Cabeçalho completo do arquivo quando a memória guarda só as colunas usadas (lote em partes). */ colunasOriginais?: string[] };

export const origemSchema = z.object({ fonte: z.string().max(400), coluna: z.string().max(300) });
export const itemMapaSchema = z.object({
  codigo: z.string().max(120),
  origem: origemSchema.nullable(),
  justificativa: z.string().max(1000).optional(),
  calculo: calculoSchema.nullable().optional(),
  revisado: z.boolean().optional(),
  /** Tipo de saída escolhido para o campo; sem ele vale a sugestão do layout. */
  tipoSaida: tipoSaidaSchema.optional(),
  /** Regra estruturada em passos (opcional; tem prioridade sobre origem e cálculo). */
  regra: regraSchema.optional(),
  /** Proposta da IA ainda não aceita e sua confiança (opcionais; só informativos). */
  propostaIA: z.boolean().optional(),
  confianca: z.enum(["alta", "media", "baixa"]).optional(),
  /** Aplicado por um perfil de configuração e ainda não confirmado pelo usuário (opcional). */
  propostaPerfil: z.boolean().optional(),
  /** Approved absence policy, used only after calculations, in preview/export. */
  semValorSaida: z.enum(["N/A", "Vazio"]).optional(),
});
/** chaveBase/chaveFonte seguem obrigatórias (compatibilidade); chavesBase/chavesFonte opcionais definem uma chave composta, em ordem. */
export const ligacaoSchema = z.object({ fonte: z.string().max(400), chaveBase: z.string().max(300), chaveFonte: z.string().max(300), chavesBase: z.array(z.string().max(300)).max(8).optional(), chavesFonte: z.array(z.string().max(300)).max(8).optional() });
/** Parte de uma coluna chave derivada: texto fixo ou coluna completada com zeros à esquerda. */
export const parteDerivadaSchema = z.union([z.object({ texto: z.string().max(40) }), z.object({ coluna: z.string().max(300), digitos: z.number().int().min(1).max(30).optional() })]);
export const colunaDerivadaSchema = z.object({ fonte: z.string().max(400), nome: z.string().min(1).max(120), partes: z.array(parteDerivadaSchema).min(1).max(20) });
export type ColunaDerivada = z.infer<typeof colunaDerivadaSchema>;
/** Pares de colunas da ligação, em ordem. */
export function paresLigacao(l: z.infer<typeof ligacaoSchema>): [string, string][] {
  const b = l.chavesBase?.length ? l.chavesBase : [l.chaveBase];
  const f = l.chavesFonte?.length ? l.chavesFonte : [l.chaveFonte];
  return b.length === f.length ? b.map((c, i) => [c, f[i]!]) : [];
}
/** Monta o valor da coluna derivada; qualquer parte vazia deixa a chave vazia (nunca inventa). */
export function montarDerivada(l: Linha, d: ColunaDerivada): string | null {
  let out = "";
  for (const p of d.partes) {
    if ("texto" in p) { out += p.texto; continue; }
    const v = l[p.coluna];
    if (v === null || v === undefined || String(v).trim() === "") return null;
    let t = v instanceof Date ? normalizarData(v) ?? String(v) : String(v).trim();
    if (typeof v === "number" && Number.isInteger(v)) t = String(v);
    if (p.digitos) { if (t.length > p.digitos) return null; t = t.padStart(p.digitos, "0"); }
    out += t;
  }
  return out;
}
/** Acrescenta as colunas derivadas às fontes (cópias; os arquivos não mudam). */
export function aplicarDerivadas(fontes: Fonte[], derivadas: ColunaDerivada[] = []): Fonte[] {
  if (!derivadas.length) return fontes;
  return fontes.map((f) => {
    const ds = derivadas.filter((d) => d.fonte === f.id && d.partes.every((p) => "texto" in p || f.colunas.includes(p.coluna)));
    if (!ds.length) return f;
    return { ...f, colunas: [...f.colunas, ...ds.map((d) => d.nome).filter((n) => !f.colunas.includes(n))], linhas: f.linhas.map((l) => { const n = { ...l }; for (const d of ds) n[d.nome] = montarDerivada(l, d); return n; }) };
  });
}
export type ResumoLigacao = { fonte: string; colunasBase: string[]; colunasFonte: string[]; casadas: number; naoCasadas: number };
/** Filtro estruturado sobre a base (ex.: somente obras encerradas). Opcional: configurações antigas seguem válidas. */
export const filtroBaseSchema = z.object({ coluna: z.string().max(300), operador: z.enum(["igual", "diferente", "preenchido", "vazio", "contem"]), valor: z.string().max(300).optional(), acao: z.enum(["manter", "excluir"]).optional() });
export type FiltroBase = z.infer<typeof filtroBaseSchema>;
export const juncaoSchema = z.object({ base: z.string().max(400), ligacoes: z.array(ligacaoSchema).max(50), agrupamento: z.array(z.string().max(300)).max(10).optional(), filtros: z.array(filtroBaseSchema).max(10).optional(), derivadas: z.array(colunaDerivadaSchema).max(20).optional() });

/** Uma condição de filtro sobre a linha (texto normalizado; vários valores separados por ";"). */
export function atendeFiltro(l: Linha, f: FiltroBase): boolean {
  const norm = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim().toUpperCase());
  const v = norm(l[f.coluna]);
  if (f.operador === "preenchido") return v !== "";
  if (f.operador === "vazio") return v === "";
  const alvos = (f.valor ?? "").split(";").map(norm).filter(Boolean);
  if (f.operador === "contem") return alvos.some((a) => v.includes(a));
  const igual = alvos.includes(v);
  return f.operador === "igual" ? igual : !igual;
}
/** "manter" exige a condição; "excluir" remove as linhas que a atendem. Nunca avalia código. */
export function filtrarBase(linhas: Linha[], filtros: FiltroBase[] = []): Linha[] {
  return filtrarBaseComContagem(linhas, filtros).linhas;
}
export function filtrarBaseComContagem(linhas: Linha[], filtros: FiltroBase[] = []) {
  const excluidasPorFiltro = filtros.map(() => 0);
  if (!filtros.length) return { linhas, excluidasPorFiltro };
  const out = linhas.filter((l) => {
    const i = filtros.findIndex((f) => (f.acao === "excluir" ? atendeFiltro(l, f) : !atendeFiltro(l, f)));
    if (i >= 0) { excluidasPorFiltro[i]!++; return false; }
    return true;
  });
  return { linhas: out, excluidasPorFiltro };
}
// Session-only presentation metadata: deliberately excluded from the persisted schema.
export type ItemMapa = z.infer<typeof itemMapaSchema> & { semValorPrevia?: IndicacaoSemValor };
export function valorCampoPrevia(aba: string, item: ItemMapa | undefined, valor: unknown): unknown {
  return valorSemDadoPrevia(aba, valor, item?.semValorSaida ?? item?.semValorPrevia);
}
export type Juncao = z.infer<typeof juncaoSchema>;

export type ValorCelula = string | number | boolean | null;
export type ConflitoComplemento = { chave: string; coluna: string; aprovado: ValorCelula; novo: ValorCelula };
/** Decisão explícita do usuário para um conflito: usar o valor da nova extração (origem). */
export type DecisaoComplemento = ConflitoComplemento & { decisao: "usar_origem"; motivo: string };
export const LIMITE_CONFLITOS = 500;
export type ResumoComplemento = {
  colunasChave: string[]; gerados: string[]; preservadas: number; adicionadas: number; conflitos: number;
  porColuna: Record<string, number>; amostra: ConflitoComplemento[];
  /** Todos os conflitos pendentes (até LIMITE_CONFLITOS; acima disso o salvamento é bloqueado). */
  pendentes: ConflitoComplemento[]; excedeLimite: boolean;
  decididos: DecisaoComplemento[]; decisoesDesatualizadas: number;
  chaveDuplicada: { aprovada: number; nova: number; exemplos: string[] }; chaveVazia: { aprovada: number; nova: number };
  sequencia: { coluna: string; inicioNovas: number | null; fim: number | null }[]; problemasSequencia: string[];
};
export const textoChave = (k: string) => (JSON.parse(k) as string[]).filter((v) => v !== "").join(" · ");
const preenchido = (v: unknown) => v != null && String(v).trim() !== "";
export const celulaPreenchida = preenchido;
export const celula = (v: unknown): ValorCelula => (v == null ? null : typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? v : String(v));

/** Colunas cuja regra é só uma numeração sequencial: valor gerado, nunca critério de conflito. */
export function camposGerados(mapa: { codigo: string; regra?: { passos: { tipo: string }[] } | null | undefined }[]): string[] {
  return mapa.filter((m) => m.regra?.passos.length && m.regra.passos.every((p) => p.tipo === "sequencia")).map((m) => m.codigo);
}

/** Confere se a coluna gerada forma 1..n sem vazios, repetidos ou lacunas. */
export function validarSequencia(linhas: Linha[], coluna: string): string[] {
  const seq = new SequenciaGerada(coluna);
  for (const l of linhas) seq.adicionar(l[coluna]);
  return seq.problemas();
}

/** Conferência incremental de 1..n (mesmas mensagens de validarSequencia), sem guardar as linhas. */
export class SequenciaGerada {
  private vistos = new Uint8Array(1024); private total = 0; private vazios = 0; private invalidos = 0; private repetidos: number[] = []; private nRepetidos = 0;
  constructor(readonly coluna: string) {}
  adicionar(v: unknown) {
    this.total++;
    if (!preenchido(v)) { this.vazios++; return; }
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1) { this.invalidos++; return; }
    if (n >= this.vistos.length) { if (n > 50_000_000) { this.invalidos++; return; } const maior = new Uint8Array(Math.max(n + 1, this.vistos.length * 2)); maior.set(this.vistos); this.vistos = maior; }
    if (this.vistos[n]) { this.nRepetidos++; if (this.repetidos.length < 1000) this.repetidos.push(n); } else this.vistos[n] = 1;
  }
  problemas(): string[] {
    const { coluna, vazios, invalidos } = this; const total = this.total;
    const vistos = { has: (n: number) => n < this.vistos.length && this.vistos[n] === 1 };
    const repetidos = { length: this.nRepetidos };
    const linhas = { length: total };
    const problemas: string[] = [];
    if (vazios) problemas.push(`${coluna}: ${vazios} linha(s) sem número.`);
    if (invalidos) problemas.push(`${coluna}: ${invalidos} valor(es) não são inteiros positivos.`);
    if (repetidos.length) problemas.push(`${coluna}: ${repetidos.length} número(s) repetido(s), ex.: ${[...new Set(this.repetidos)].slice(0, 10).join(", ")}.`);
    const faltantes: number[] = [];
    for (let i = 1; i <= linhas.length && faltantes.length < 11; i++) if (!vistos.has(i)) faltantes.push(i);
    if (!vazios && !invalidos && !repetidos.length && faltantes.length) problemas.push(`${coluna}: números faltantes na sequência 1..${linhas.length}, ex.: ${faltantes.slice(0, 10).join(", ")}.`);
    return problemas;
  }
}

export const idDecisaoComplemento = (c: { chave: string; coluna: string }) => JSON.stringify([c.chave, c.coluna]);
/** Chave normalizada da complementação (mesma regra da conferência completa); null quando algum campo está vazio. */
export function chaveComplemento(l: Linha, chaves: string[]): string | null {
  const valores = chaves.map((c) => l[c]);
  if (valores.some((v) => !preenchido(v))) return null;
  return JSON.stringify(valores.map((v) => String(v).trim().toUpperCase()));
}
export function resumoComplementoVazio(chaves: string[], gerados: string[], preservadas: number): ResumoComplemento {
  return { colunasChave: chaves.filter((c) => !c.startsWith("__")), gerados, preservadas, adicionadas: 0, conflitos: 0, porColuna: {}, amostra: [], pendentes: [], excedeLimite: false, decididos: [], decisoesDesatualizadas: 0, chaveDuplicada: { aprovada: 0, nova: 0, exemplos: [] }, chaveVazia: { aprovada: 0, nova: 0 }, sequencia: [], problemasSequencia: [] };
}
export type ContextoMescla = { ger: Set<string>; porDecisao: Map<string, DecisaoComplemento>; usadas: Set<string>; resumo: ResumoComplemento };
/** Compara uma linha aprovada com a nova da mesma chave, célula a célula; devolve quantas células mudaram. */
export function mesclarLinhaComplemento(antiga: Linha, nova: Linha, k: string, { ger, porDecisao, usadas, resumo }: ContextoMescla): number {
  let mudou = 0;
  for (const [coluna, valor] of Object.entries(nova)) {
    if (ger.has(coluna) || !preenchido(valor)) continue;
    const anterior = antiga[coluna];
    if (preenchido(anterior) && String(anterior) !== String(valor)) {
      const conflito = { chave: textoChave(k), coluna, aprovado: celula(anterior), novo: celula(valor) };
      const d = porDecisao.get(idDecisaoComplemento(conflito));
      if (d && d.decisao === "usar_origem" && d.motivo.trim().length >= 5 && String(d.aprovado) === String(conflito.aprovado) && String(d.novo) === String(conflito.novo)) {
        usadas.add(idDecisaoComplemento(d)); resumo.decididos.push({ ...conflito, decisao: d.decisao, motivo: d.motivo.trim() }); antiga[coluna] = valor; mudou++; continue;
      }
      if (resumo.pendentes.length < LIMITE_CONFLITOS) resumo.pendentes.push(conflito); else resumo.excedeLimite = true;
      resumo.conflitos++; resumo.porColuna[coluna] = (resumo.porColuna[coluna] ?? 0) + 1;
      if (resumo.amostra.length < 10) resumo.amostra.push({ chave: textoChave(k), coluna, aprovado: celula(anterior), novo: celula(valor) });
      continue;
    }
    if (antiga[coluna] !== valor) mudou++;
    antiga[coluna] = valor;
  }
  return mudou;
}

/**
 * Analisa a complementação sem lançar erro: chave, conflitos reais (colunas geradas fora da comparação)
 * e numeração. Linhas aprovadas mantêm o número aprovado; novas continuam a partir do maior aprovado + 1.
 */
export function analisarComplemento(anteriores: Linha[], novas: Linha[], chaves: string[], gerados: string[] = [], decisoes: DecisaoComplemento[] = []): { linhas: Linha[] | null; resumo: ResumoComplemento } {
  const porDecisao = new Map(decisoes.map((d) => [idDecisaoComplemento(d), d]));
  const usadas = new Set<string>();
  const ger = new Set(gerados);
  const resumo: ResumoComplemento = { colunasChave: chaves.filter((c) => !c.startsWith("__")), gerados, preservadas: anteriores.length, adicionadas: 0, conflitos: 0, porColuna: {}, amostra: [], pendentes: [], excedeLimite: false, decididos: [], decisoesDesatualizadas: 0, chaveDuplicada: { aprovada: 0, nova: 0, exemplos: [] }, chaveVazia: { aprovada: 0, nova: 0 }, sequencia: [], problemasSequencia: [] };
  const indexar = (linhas: Linha[], lado: "aprovada" | "nova") => {
    const idx = new Map<string, Linha>();
    for (const l of linhas) {
      const valores = chaves.map((c) => l[c]);
      if (valores.some((v) => !preenchido(v))) { resumo.chaveVazia[lado]++; continue; }
      const k = JSON.stringify(valores.map((v) => String(v).trim().toUpperCase()));
      if (idx.has(k)) { resumo.chaveDuplicada[lado]++; if (resumo.chaveDuplicada.exemplos.length < 10) resumo.chaveDuplicada.exemplos.push(textoChave(k)); continue; }
      idx.set(k, { ...l });
    }
    return idx;
  };
  const out = indexar(anteriores, "aprovada");
  const novasIdx = indexar(novas, "nova");
  if (resumo.chaveVazia.aprovada || resumo.chaveVazia.nova || resumo.chaveDuplicada.aprovada || resumo.chaveDuplicada.nova) return { linhas: null, resumo };
  const maior = Object.fromEntries(gerados.map((c) => [c, anteriores.reduce((m, l) => { const n = Number(l[c]); return preenchido(l[c]) && Number.isFinite(n) ? Math.max(m, n) : m; }, 0)]));
  const proximo = { ...maior };
  for (const [k, nova] of novasIdx) {
    const antiga = out.get(k);
    if (!antiga) {
      for (const c of gerados) nova[c] = ++proximo[c]!;
      out.set(k, nova); resumo.adicionadas++; continue;
    }
    mesclarLinhaComplemento(antiga, nova, k, { ger, porDecisao, usadas, resumo });
  }
  resumo.decisoesDesatualizadas = decisoes.filter((d) => !usadas.has(idDecisaoComplemento(d))).length;
  const linhas = [...out.values()];
  for (const c of gerados) {
    resumo.sequencia.push({ coluna: c, inicioNovas: resumo.adicionadas ? maior[c]! + 1 : null, fim: proximo[c] || null });
    resumo.problemasSequencia.push(...validarSequencia(linhas, c));
  }
  return { linhas: resumo.conflitos || resumo.decisoesDesatualizadas ? null : linhas, resumo };
}

const fmt = (v: unknown) => (preenchido(v) ? String(v) : "vazio");
/** Mensagem completa dos bloqueios de uma complementação; vazia quando pode salvar. */
export function mensagemBloqueioComplemento(r: ResumoComplemento): string {
  const chave = r.colunasChave.join(" + ") || "chave fixa";
  if (r.chaveVazia.aprovada || r.chaveVazia.nova) return `Chave de complementação vazia (${chave}): ${r.chaveVazia.aprovada} linha(s) aprovada(s) e ${r.chaveVazia.nova} da nova extração. Revise as colunas escolhidas.`;
  if (r.chaveDuplicada.aprovada || r.chaveDuplicada.nova) return `Chave de complementação duplicada (${chave}): ${r.chaveDuplicada.aprovada} repetição(ões) na base aprovada e ${r.chaveDuplicada.nova} na nova extração, ex.: ${r.chaveDuplicada.exemplos.join("; ")}. Escolha uma combinação única de colunas.`;
  if (r.excedeLimite) return `Há ${r.conflitos} conflitos reais na chave ${chave}, acima do limite de ${LIMITE_CONFLITOS} para decisão na tela. Nenhum valor foi salvo; revise a extração antes de complementar.`;
  if (r.decisoesDesatualizadas) return `${r.decisoesDesatualizadas} decisão(ões) não corresponde(m) mais aos valores atuais. Refaça a conferência antes de salvar.`;
  if (r.conflitos) return `Conflito em ${r.conflitos} valor(es) na chave ${chave} (${Object.entries(r.porColuna).map(([c, n]) => `${c}: ${n}`).join(", ")}). Exemplos: ${r.amostra.map((a) => `[${a.chave}] ${a.coluna}: aprovado ${fmt(a.aprovado)} × novo ${fmt(a.novo)}`).join("; ")}. O valor aprovado foi preservado. Revise a extração antes de complementar.`;
  if (r.problemasSequencia.length) return `Numeração inválida no resultado: ${r.problemasSequencia.join(" ")}`;
  return "";
}

/** Complement by an explicit unique destination key; never replace approved values silently. */
export function complementarLinhas(anteriores: Linha[], novas: Linha[], chaves: string[], gerados: string[] = []): Linha[] {
  if (!anteriores.length) return novas;
  if (!chaves.length) throw new Error("Selecione a chave Aneel para complementar esta aba sem perder dados aprovados.");
  const { linhas, resumo } = analisarComplemento(anteriores, novas, chaves, gerados);
  const msg = mensagemBloqueioComplemento(resumo);
  if (msg || !linhas) throw new Error(msg || "Complementação bloqueada.");
  return linhas;
}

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
    const ws = wb.Sheets[aba];
    // A biblioteca devolve a aba ausente quando a leitura falha; isso é erro, nunca "sem registros".
    if (!ws || typeof ws !== "object") throw new Error(`a aba "${aba}" não pôde ser lida (provável limite de leitura do navegador). Envie o arquivo novamente; se persistir, salve-o como CSV.`);
    const regiao = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
    const cabecalho: unknown[] = Array.from({ length: regiao.e.c - regiao.s.c + 1 }, (_, i) => ws[XLSX.utils.encode_cell({ r: regiao.s.r, c: regiao.s.c + i })]?.v);
    const nomesOriginais = (cabecalho ?? []).filter(v => v != null && String(v).trim());
    const duplicado = new Set(nomesOriginais.map(String)).size < nomesOriginais.length;
    // Somente cabeçalhos realmente duplicados recebem nomes explícitos; valores e tipos não mudam.
    const linhas = duplicado
      ? XLSX.utils.sheet_to_json<Linha>(ws, { defval: null, header: nomesCabecalho(cabecalho ?? []), range: XLSX.utils.decode_range(ws['!ref'] ?? 'A1').s.r + 1 })
      : XLSX.utils.sheet_to_json<Linha>(ws, { defval: null });
    const nomes = new Set<string>();
    for (const linha of linhas) for (const nome of Object.keys(linha)) nomes.add(nome);
    const colunas = [...nomes];
    const linhasExcel = linhas.map(l => (l as Linha & { __rowNum__?: number }).__rowNum__);
    return { id: idFonte(file.name, aba), arquivo: file.name, aba, colunas, linhas, ...(linhasExcel.every(n => typeof n === "number") ? { linhasExcel: linhasExcel.map(n => n! + 1) } : {}) };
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
/** Chave composta em ordem; vazia se qualquer coluna estiver vazia. */
const chaveComposta = (cols: string[]) => (l: Linha) => { const ks = cols.map((c) => chave(l[c])); return ks.some((k) => !k) ? "" : ks.join("\u0001"); };

/** Origem direta: preserva o tipo original (texto, número, Date); só remove espaços nas pontas. */
function limpar(v: unknown) {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v.trim() === "" ? null : v.trim();
  return v;
}

/** Every input row participates in keyed indexes; ambiguous direct values stay blank with a warning. */
export type DominioCarregado = TabelaDominioEntrada & { id: string };
export type SemMapeamento = { tabela: string; chaves: string[]; linhas: number; valor: number };
export type RastroCampo = { origem: unknown; valor: unknown; regra: string };
export type OpcoesConsolidar = { dominios?: DominioCarregado[]; rastrear?: number };
export function consolidar(fontesOriginais: Fonte[], juncao: Juncao, mapa: ItemMapa[], destino: AbaLayout, opcoes: OpcoesConsolidar = {}) {
  const fontes = aplicarDerivadas(fontesOriginais, juncao.derivadas);
  const porId = new Map(fontes.map((f) => [f.id, f]));
  const base = porId.get(juncao.base);
  if (!base) throw new Error("Escolha a planilha base da junção.");
  const agrupamento = juncao.agrupamento ?? [];
  if (agrupamento.some((c) => !base.colunas.includes(c))) throw new Error("Agrupamento contém coluna ausente na base.");
  if ((juncao.filtros ?? []).some((f) => !base.colunas.includes(f.coluna))) throw new Error("Filtro contém coluna ausente na base.");
  const { linhas: linhasBase, excluidasPorFiltro } = filtrarBaseComContagem(base.linhas, juncao.filtros);
  const dominios = new Map((opcoes.dominios ?? []).map((d) => [d.id, d]));
  const existencias = new Map<string, Set<string>>();
  const existe = (em: { fonte: string; coluna: string }, k: unknown) => {
    const id = `${em.fonte}|${em.coluna}`;
    let set = existencias.get(id);
    if (!set) { set = new Set((porId.get(em.fonte)?.linhas ?? []).map((l) => chave(l[em.coluna])).filter(Boolean)); existencias.set(id, set); }
    return !!chave(k) && set.has(chave(k));
  };
  const semMap = new Map<string, SemMapeamento>();
  const ocorrenciasT10 = new Map<string, { tipo: "premissa" | "semNg"; tabela: string; chaves: string[]; campo: string; fonte: string; linhas: number; valor: number; primeiraLinha: number }>();
  const rastros: Record<string, RastroCampo>[] = [];
  const indices = new Map<string, { lig: Juncao["ligacoes"][number]; kb: (l: Linha) => string; idx: Map<string, Linha[]> }>();
  const resumoLigacoes: ResumoLigacao[] = [];
  for (const lig of juncao.ligacoes) {
    const f = porId.get(lig.fonte);
    const pares = paresLigacao(lig);
    if (!f || f.id === base.id || !pares.length) continue;
    const kf = chaveComposta(pares.map((p) => p[1])); const kb = chaveComposta(pares.map((p) => p[0]));
    const idx = new Map<string, Linha[]>();
    for (const l of f.linhas) { const k = kf(l); if (k) { const grupo = idx.get(k); if (grupo) grupo.push(l); else idx.set(k, [l]); } }
    indices.set(f.id, { lig, kb, idx });
    const casadas = linhasBase.filter((l) => idx.has(kb(l))).length;
    resumoLigacoes.push({ fonte: f.id, colunasBase: pares.map((p) => p[0]), colunasFonte: pares.map((p) => p[1]), casadas, naoCasadas: linhasBase.length - casadas });
  }
  const grupos = new Map<string, Linha[]>();
  if (agrupamento.length) for (const l of linhasBase) {
    const k = JSON.stringify(agrupamento.map((c) => chave(l[c])));
    const g = grupos.get(k); if (g) g.push(l); else grupos.set(k, [l]);
  }
  const entradas = agrupamento.length ? [...grupos.values()] : linhasBase.map((l) => [l]);
  const porCodigo = new Map(mapa.map((m) => [m.codigo, m]));
  const avisos = new Set<string>();
  const avisosROA = criarAvisosROA();
  const camposROA = new Set(mapa.filter(m => campoDoPerfilROA(destino.aba, mapa, m.codigo)).map(m => m.codigo));
  const referencias = new Map<Linha, number[]>();
  if (camposROA.size) base.linhas.forEach((l, i) => { const xs = referencias.get(l); if (xs) xs.push(i); else referencias.set(l, [i]); });
  const usadas = new Map<Linha, number>();
  const baseOriginal = fontesOriginais.find(f => f.id === base.id);
  const cache = new Map<string, number | string | null>();
  let semLigacao = 0;
  const linhas = entradas.map((grupo, idx) => {
    const lb = grupo[0]!; const out: Linha = {}; let faltou = false;
    const refs: ReferenciaAvisoROA[] = camposROA.size ? grupo.map(l => {
      const n = usadas.get(l) ?? 0; usadas.set(l, n + 1);
      const i = referencias.get(l)?.[n];
      const original = baseOriginal?.linhas[i ?? -1];
      const excel = original ? (original as Linha & { __rowNum__?: number }).__rowNum__ : undefined;
      const linhaExcel = baseOriginal?.linhasExcel?.[i ?? -1] ?? (typeof excel === "number" ? excel + 1 : undefined);
      return { registro: (i ?? 0) + 1, arquivo: base.arquivo, aba: base.aba, ...(linhaExcel !== undefined ? { linhaExcel } : {}) };
    }) : [];
    const dc = new Map<string, unknown>();
    let fallback = false, natReconhecida = false, materialVazio = false, regexMaterialVazio = false;
    const registros = (fonte: string, total = false): Linha[] => {
      if (total) return porId.get(fonte)?.linhas ?? [];
      if (fonte === base.id) return grupo;
      const ix = indices.get(fonte);
      // A grouped base must have a single join key per group.
      const chaves = ix ? new Set(grupo.map((l) => ix.kb(l))) : new Set<string>();
      if (!ix || chaves.size !== 1) { faltou = true; return []; }
      const r = ix.idx.get(ix.kb(lb)) ?? [];
      if (!r.length) faltou = true;
      return r;
    };
    const direto = (rs: Linha[], coluna: string): Linha[string] => {
      if (!rs.length) return null;
      const valores = rs.map((r) => limpar(r[coluna]));
      if (new Set(valores.map((v) => JSON.stringify(v))).size > 1) { avisos.add(`Valores diferentes em "${coluna}" para a mesma chave/grupo: campo deixado em branco. Use somatório ou revise a ligação.`); return null; }
      return valores[0] ?? null;
    };
    const rastro: Record<string, RastroCampo> = {};
    const faltasDominio: { tabela: string; chaves: string[] }[] = [];
    const ocorrenciasLinha: { tipo: "premissa" | "semNg"; tabela: string; chaves: string[]; campo: string; fonte: string }[] = [];
    const calculando = new Set<string>();
    const colunaPorCodigo = new Map(destino.colunas.map((c) => [c.codigo, c]));
    const converterCampo = (c: AbaLayout["colunas"][number], valor: unknown, tipo: ItemMapa["tipoSaida"]) => {
      if (!temContratoSaidaROA(destino.aba, c.codigo)) return converterSaida(valor, tipo, c.codigo);
      const r = converterCodigoROA(destino.aba, c.codigo, valor);
      if (r.alerta) avisos.add(`Registro nº ${(referencias.get(lb)?.[0] ?? base.linhas.indexOf(lb)) + 1} da base: ${r.alerta}`);
      return { valor: r.valor as Linha[string], invalido: false };
    };
    const calcular = (c: AbaLayout["colunas"][number]): unknown => {
      if (c.codigo in out) return out[c.codigo];
      if (calculando.has(c.codigo)) { avisos.add(`Regra de ${c.codigo} depende dela mesma: campo deixado em branco.`); return null; }
      calculando.add(c.codigo);
      const m = porCodigo.get(c.codigo);
      if (m?.regra) {
        let origem: unknown;
        const r = executarRegra(m.regra, {
          indice: idx,
          valor: (ref) => {
            const v = ref.fonte === CAMPO_ANEEL ? (colunaPorCodigo.has(ref.coluna) ? calcular(colunaPorCodigo.get(ref.coluna)!) : null) : direto(registros(ref.fonte), ref.coluna);
            if (origem === undefined && ref.fonte !== CAMPO_ANEEL) origem = v;
            return v;
          },
          existe,
          dominio: (id) => dominios.get(id),
          semMapeamento: (tabela, chaves) => faltasDominio.push({ tabela, chaves: chaves.map((k) => (k === null || k === undefined ? "" : String(k))) }),
          ocorrenciaDominio: (tipo, tabela, chaves, fonte) => ocorrenciasLinha.push({ tipo, tabela, chaves: chaves.map((k) => k == null ? "" : String(k)), campo: tipo === "semNg" ? "CD_NG / CD_CA" : c.codigo, fonte }),
          ...(camposROA.has(c.codigo) ? { diagnostico: (e: import("./regras-campo").DiagnosticoRegra) => {
            if (c.codigo === "CD_CA") {
              if (e.tipo === "regex" && e.valor != null) natReconhecida = true;
              if (e.tipo === "constante" && e.passo.valor === 5 && e.passo.seVazio && e.passo.quando?.some(q => q.de.tipo === "coluna" && q.de.coluna === "codntz_lct_lct" && q.operador === "igual" && q.valor === "62")) fallback = true;
            }
            if (c.codigo === "COD_ITEM" && e.tipo === "regex" && (e.valor == null || String(e.valor).trim() === "")) regexMaterialVazio = true;
            if (c.codigo === "COD_ITEM" && e.tipo === "fim" && regexMaterialVazio && (e.valor == null || String(e.valor).trim() === "")) materialVazio = true;
            if ((c.codigo === "QTD" || c.codigo === "VL_TOT") && e.tipo === "sinal") { dc.set(c.codigo, e.indicador); return true; }
            return false;
          } } : {}),
        }, (msg) => avisos.add(`${c.codigo}: ${msg}`));
        const tipo = m.tipoSaida ?? tipoSugerido(c);
        const conv = converterCampo(c, r.valor, tipo);
        if (conv.invalido) avisos.add(`Valor de ${c.codigo} incompatível com o tipo de saída "${tipo}": deixado em branco.`);
        out[c.codigo] = conv.valor;
        if (idx < (opcoes.rastrear ?? 0)) rastro[c.codigo] = { origem: origem ?? null, valor: conv.valor, regra: r.rastro.join(" → ") };
      } else {
        if (m?.calculo) {
          out[c.codigo] = executarCalculo(m.calculo, (o) => {
            const ix = indices.get(o.fonte);
            const chaveUnica = ix && new Set(grupo.map((l) => ix.kb(l))).size === 1;
            const cacheKey = o.escopo === "total" ? `${m.calculo!.operacao}:${JSON.stringify(o)}` : o.fonte !== base.id && ix && chaveUnica ? `${m.calculo!.operacao}:${JSON.stringify(o)}:${ix.kb(lb)}` : null;
            if (cacheKey && cache.has(cacheKey)) return cache.get(cacheKey) ?? null;
            const rs = registros(o.fonte, o.escopo === "total").filter((r) => o.filtros.every((f) => chaveCalculo(r[f.coluna]) === chaveCalculo(f.valor)));
            const resultado = o.agregacao === "soma" ? somarRegistros(rs, o.coluna) : m.calculo!.operacao === "composicao" ? (() => { const v = direto(rs, o.coluna); return v == null ? null : normalizarData(v) ?? String(v); })() : normalizarNumero(direto(rs, o.coluna));
            if (cacheKey) cache.set(cacheKey, resultado);
            return resultado;
          });
          if (out[c.codigo] === null) avisos.add(`Cálculo de ${c.codigo} sem dados suficientes, com valor inválido ou divisão por zero: deixado em branco.`);
          else if (typeof out[c.codigo] === "number" && ehMonetario(c.codigo)) out[c.codigo] = arredondar2(out[c.codigo] as number);
          if (temContratoSaidaROA(destino.aba, c.codigo)) out[c.codigo] = converterCampo(c, out[c.codigo], m.tipoSaida).valor;
        } else if (m?.origem) {
          const tipo = m.tipoSaida ?? tipoSugerido(c);
          const r = converterCampo(c, direto(registros(m.origem.fonte), m.origem.coluna), tipo);
          if (r.invalido) avisos.add(`Valor de ${c.codigo} incompatível com o tipo de saída "${tipo}": deixado em branco.`);
          out[c.codigo] = r.valor;
        }
        else out[c.codigo] = null;
        if (idx < (opcoes.rastrear ?? 0)) rastro[c.codigo] = { origem: m?.origem ? direto(registros(m.origem.fonte), m.origem.coluna) : null, valor: out[c.codigo], regra: m?.calculo ? "Cálculo" : m?.origem ? "Origem direta" : "Pendente" };
      }
      calculando.delete(c.codigo);
      return out[c.codigo];
    };
    for (const c of destino.colunas) calcular(c);
    for (const referencia of refs) {
      const comum = { referencia, documento: out["TXT_DOC"], valor: grupo.length > 1 ? null : out["VL_TOT"], agrupado: grupo.length > 1 };
      if (fallback) avisosROA.adicionar({ ...comum, categoria: "C6", campos: ["CD_CA"], natureza: 62, complementoReconhecido: natReconhecida });
      if (materialVazio && ["1", "2"].includes(String(out["CD_NG"]))) avisosROA.adicionar({ ...comum, categoria: "C12", campos: ["COD_ITEM"] });
      if (dc.size) avisosROA.adicionar({ ...comum, categoria: "DC", campos: [...dc.keys()], indicador: dc.values().next().value });
    }
    for (const f of new Map(ocorrenciasLinha.map((f) => [JSON.stringify(f), f])).values()) {
      const k = JSON.stringify(f);
      const atual = ocorrenciasT10.get(k) ?? { ...f, linhas: 0, valor: 0, primeiraLinha: idx + 1 };
      atual.linhas++;
      atual.valor = arredondar2(atual.valor + destino.colunas.filter((c) => ehMonetario(c.codigo)).reduce((t, c) => t + (typeof out[c.codigo] === "number" ? out[c.codigo] as number : 0), 0));
      ocorrenciasT10.set(k, atual);
    }
    if (faltasDominio.length) {
      const valor = destino.colunas.filter((c) => ehMonetario(c.codigo)).reduce((t, c) => t + (typeof out[c.codigo] === "number" ? (out[c.codigo] as number) : 0), 0);
      for (const f of new Map(faltasDominio.map((f) => [JSON.stringify(f), f])).values()) {
        const k = JSON.stringify(f); const atual = semMap.get(k) ?? { ...f, linhas: 0, valor: 0 };
        atual.linhas++; atual.valor = arredondar2(atual.valor + valor); semMap.set(k, atual);
      }
    }
    if (idx < (opcoes.rastrear ?? 0)) rastros.push(rastro);
    if (faltou) semLigacao++;
    return out;
  });
  for (const f of ocorrenciasT10.values()) avisos.add(`${f.campo}: ${f.tipo === "premissa" ? "Premissa (validar) da linha da tabela" : "natureza sem NG na tabela de domínio"} "${f.tabela}"; chaves ${JSON.stringify(f.chaves)}; ${f.linhas} linha(s); valor afetado ${f.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}; primeira linha ${f.primeiraLinha}${f.fonte ? `; fonte: ${f.fonte}` : ""}.`);
  return { linhas, semLigacao, avisos: [...avisos, ...avisosROA.textos()], filtradas: base.linhas.length - linhasBase.length, excluidasPorFiltro, semMapeamento: [...semMap.values()].sort((x, y) => y.linhas - x.linhas), rastros, resumoLigacoes };
}

/** Remove do mapeamento sugerido origens que não existem nas fontes enviadas. */
export function validarMapa(mapa: ItemMapa[], fontesOriginais: Fonte[], destino: AbaLayout, derivadas?: ColunaDerivada[]): ItemMapa[] {
  const fontes = aplicarDerivadas(fontesOriginais, derivadas);
  const cols = new Map(fontes.map((f) => [f.id, new Set(f.colunas)]));
  const sugerido = new Map(mapa.map((m) => [m.codigo, m]));
  return destino.colunas.map((c) => {
    const m = sugerido.get(c.codigo);
    const ok = m?.origem && cols.get(m.origem.fonte)?.has(m.origem.coluna);
    const calculo = m?.calculo && calculoValido(m.calculo, fontes) ? m.calculo : null;
    const regra = m?.regra && regraValida(m.regra, fontes, destino) ? m.regra : null;
    const invalidado = !!((m?.origem && !ok) || (m?.calculo && !calculo) || (m?.regra && !regra));
    return { codigo: c.codigo, origem: calculo || regra ? null : ok ? m!.origem : null,
      justificativa: invalidado ? `Pendente: origem, cálculo ou regra não disponível nas extrações atuais. ${m?.justificativa ?? ""}` : m?.justificativa ?? "Pendente: sem informação suficiente para preencher.",
      ...(m?.calculo ? { calculo } : {}), ...(regra ? { regra } : {}), ...(m?.tipoSaida ? { tipoSaida: m.tipoSaida } : {}), ...(m?.semValorSaida ? { semValorSaida: m.semValorSaida } : {}), ...(m?.propostaIA && !invalidado && (ok || calculo || regra) ? { propostaIA: true, ...(m.confianca ? { confianca: m.confianca } : {}) } : {}), ...(m?.revisado !== undefined ? { revisado: invalidado ? false : m.revisado } : {}) };
  });
}

export function calculoValido(calculo: Calculo, fontes: Pick<Fonte, "id" | "colunas">[]): boolean {
  return calculo.operandos.every((o) => "constante" in o || fontes.some((f) => f.id === o.fonte && f.colunas.includes(o.coluna) && o.filtros.every((x) => f.colunas.includes(x.coluna))));
}
/** Colunas ausentes invalidam a regra (o campo fica pendente, com aviso). */
export function regraValida(regra: z.infer<typeof regraSchema>, fontes: Pick<Fonte, "id" | "colunas">[], destino: AbaLayout): boolean {
  return referenciasRegra(regra).every((r) => r.fonte === CAMPO_ANEEL ? destino.colunas.some((c) => c.codigo === r.coluna) : fontes.some((f) => f.id === r.fonte && f.colunas.includes(r.coluna)));
}
export const temPreenchimento = (m: ItemMapa) => !!(m.origem || m.calculo || m.regra);

/** Reaproveita um mapeamento aprovado antes, trocando o nome do arquivo pelo atual quando a aba e a coluna existem. */
export function reaproveitarMapa(anterior: ItemMapa[], fontesOriginais: Fonte[], destino: AbaLayout, derivadas?: ColunaDerivada[]): ItemMapa[] {
  const fontes = aplicarDerivadas(fontesOriginais, derivadas);
  const trocar = (r: { fonte: string; coluna: string }) => {
    const aba = r.fonte.split(" › ").pop();
    return (fontes.find((x) => x.id === r.fonte) ?? fontes.find((x) => x.aba === aba && x.colunas.includes(r.coluna)))?.id ?? r.fonte;
  };
  const ajustado = anterior.map((m) => {
    if (m.regra) return { ...m, regra: remapearRegra(m.regra, trocar) };
    if (m.calculo) {
      const operandos = m.calculo.operandos.map((o) => {
        if ("constante" in o) return o;
        const aba = o.fonte.split(" › ").pop();
        const f = fontes.find((x) => x.id === o.fonte) ?? fontes.find((x) => x.aba === aba && x.colunas.includes(o.coluna));
        return { ...o, fonte: f?.id ?? o.fonte };
      });
      return { ...m, calculo: { ...m.calculo, operandos } };
    }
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
  const juncao = ajustarJuncao(anterior.juncao, fontes);
  return { juncao, mapa: reaproveitarMapa(anterior.mapa, fontes, destino, juncao.derivadas) };
}

export function baixarAneel(destino: AbaLayout, linhas: Linha[], nome: string, politica?: PoliticaSemValor) {
  const aoa: unknown[][] = [[destino.titulo], [], destino.colunas.map((c) => c.nome), destino.colunas.map((c) => c.codigo)];
  for (const [i, l] of linhas.entries()) aoa.push(destino.colunas.map((c, j) => {
    const original = l[c.codigo] ?? null;
    const v = valorExportacaoRoa(destino.aba, c.codigo, original, politica);
    return (original == null || original === "") && v === "N/A" ? v : valorEscritaROA(destino.aba, c.codigo, v, XLSX.utils.encode_cell({ r: i + 4, c: j }));
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), destino.aba.slice(0, 31));
  XLSX.writeFile(wb, nome);
}

/** Mantém só ligações válidas para as planilhas carregadas. */
export function ajustarJuncao(j: Juncao, fontes: Fonte[]): Juncao {
  const extra = j.derivadas ? { derivadas: j.derivadas } : {};
  if (!j.base) return { base: "", ligacoes: [], ...(j.agrupamento ? { agrupamento: j.agrupamento } : {}), ...(j.filtros ? { filtros: j.filtros } : {}), ...extra };
  const achar = (id: string) => fontes.find((x) => x.id === id) ?? fontes.find((x) => x.aba === id.split(" › ").pop());
  const derivadas = j.derivadas?.flatMap((d) => { const f = achar(d.fonte); return f ? [{ ...d, fonte: f.id }] : []; });
  const comDerivadas = aplicarDerivadas(fontes, derivadas);
  const porId = new Map(comDerivadas.map((f) => [f.id, f]));
  const baseId = porId.has(j.base) ? j.base : fontes.find((f) => f.aba === j.base.split(" › ").pop())?.id ?? fontes[0]?.id ?? "";
  const base = porId.get(baseId);
  const ligacoes = j.ligacoes.flatMap((l) => {
    const f0 = achar(l.fonte); const f = f0 && porId.get(f0.id);
    const pares = paresLigacao(l);
    return f && f.id !== baseId && pares.length && pares.every(([b, c]) => base?.colunas.includes(b) && f.colunas.includes(c)) ? [{ ...l, fonte: f.id }] : [];
  });
  return { base: baseId, ligacoes, ...(derivadas ? { derivadas } : {}), ...(j.agrupamento ? { agrupamento: j.agrupamento.filter((c) => base?.colunas.includes(c)) } : {}), ...(j.filtros ? { filtros: j.filtros.filter((f) => base?.colunas.includes(f.coluna)) } : {}) };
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

/** Bounded key profiling on the browser; samples are not proof of full-file uniqueness. */
export function resumirFontes(fontes: Fonte[]) {
  return fontes.map((f) => ({ id: f.id, colunas: f.colunas.slice(0, 400), registros: f.linhas.length,
    amostra: f.linhas.slice(0, 3).map((l) => JSON.parse(JSON.stringify(l)) as Record<string, unknown>),
    chaves: f.colunas.filter((c) => /(^id|cod|cd_|odi|odd|ods|obra|etiqueta|empresa)/i.test(c)).slice(0, 15).map((coluna) => {
      const valores = f.linhas.slice(0, 2000).map((l) => chave(l[coluna])).filter(Boolean);
      return { coluna, amostrados: Math.min(f.linhas.length, 2000), preenchidos: valores.length, distintos: new Set(valores).size };
    }) }));
}

/** Aviso imediato quando a chave escolhida não é única (ou está vazia) na nova extração. */
export function verificarChaveUnica(linhas: Linha[], chaves: string[]): string {
  const vistos = new Set<string>(); const repetidas: string[] = []; let vazias = 0;
  for (const l of linhas) {
    const valores = chaves.map((c) => l[c]);
    if (valores.some((v) => !preenchido(v))) { vazias++; continue; }
    const k = valores.map((v) => String(v).trim().toUpperCase()).join(" · ");
    if (vistos.has(k)) repetidas.push(k); else vistos.add(k);
  }
  const partes: string[] = [];
  if (vazias) partes.push(`${vazias} linha(s) com a chave vazia`);
  if (repetidas.length) partes.push(`${repetidas.length} repetição(ões), ex.: ${[...new Set(repetidas)].slice(0, 10).join("; ")}`);
  return partes.length ? `A chave ${chaves.join(" + ")} não é única na nova extração: ${partes.join(" e ")}. Escolha uma combinação única antes de aprovar.` : "";
}

/** Conflitos que o usuário pode resolver um a um na conferência (sem outros bloqueios). */
export function conflitosDecidiveis(r: ResumoComplemento): boolean {
  return r.conflitos > 0 && !r.excedeLimite && !r.decisoesDesatualizadas && !r.chaveDuplicada.aprovada && !r.chaveDuplicada.nova && !r.chaveVazia.aprovada && !r.chaveVazia.nova;
}
