import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import {
  chaveComplemento, celulaPreenchida, idDecisaoComplemento, mesclarLinhaComplemento, resumoComplementoVazio, SequenciaGerada, textoChave,
  type DecisaoComplemento, type ResumoComplemento, type ValorCelula,
} from "./formatacao";
import { LINHAS_POR_PARTE } from "./processamento-compacto";

export type LinhaBloco = Record<string, ValorCelula>;

/** Chave da complementação com a frente no fim (igual à conferência completa, que usa chaves + "__frente"). */
export function chaveComFrente(l: LinhaBloco, chaves: string[], frente: string): string | null {
  const k = chaveComplemento(l, chaves.filter((c) => c !== "__frente"));
  if (!k) return null;
  const v = JSON.parse(k) as string[]; v.push(frente.trim().toUpperCase());
  return JSON.stringify(v);
}

/**
 * Impressão digital de 128 bits (SHA-256 truncado) das células preenchidas da linha,
 * fora das colunas geradas (ex.: IDE_RO_ANALITICO) e da frente (já filtrada). Igualdade ⇒ a nova linha não muda a aprovada.
 */
export function impressaoDigital(l: LinhaBloco, gerados: ReadonlySet<string>): string {
  const pares: [string, string][] = [];
  for (const c of Object.keys(l)) { const v = l[c]; if (c !== "__frente" && !gerados.has(c) && celulaPreenchida(v)) pares.push([c, String(v)]); }
  pares.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return bytesToHex(sha256(utf8ToBytes(JSON.stringify(pares))).subarray(0, 16));
}

/** Composição do novo processamento: cada parte aprovada é reaproveitada ou substituída; as novas vêm no fim. */
export type ItemComposicao = { tipo: "reaproveitada"; indice: number } | { tipo: "reescrita"; indice: number } | { tipo: "nova" };
export type ResultadoBlocos = {
  resumo: ResumoComplemento;
  /** Partes aprovadas com alguma célula alterada (decisão ou preenchimento de vazio), reescritas inteiras. */
  reescritas: Map<number, LinhaBloco[]>;
  /** Linhas novas (referências da extração, sem cópia), na ordem; numeradas a partir de maior + 1 ao montar os blocos. null quando bloqueia. */
  novas: LinhaBloco[] | null;
  frente: string;
  maior: Record<string, number>;
  linhasAnteriores: number;
  /** A base aprovada tem linhas de outras frentes: use a conferência completa. */
  outrasFrentes: boolean;
  medidas: { partesLidas: number; partesReabertas: number; iguais: number };
};

/**
 * Conferência da complementação lendo as partes aprovadas uma a uma (50 mil linhas): guarda só chave,
 * impressão digital e parte de cada linha aprovada; reabre a parte inteira só quando há diferença.
 * Mesmas regras de analisarComplemento: conflito real bloqueia ou pede decisão, IDs aprovados preservados,
 * novas a partir do maior + 1, chave vazia ou repetida bloqueia.
 */
export async function conferirEmBlocos(op: {
  totalPartes: number; lerParte: (indice: number) => Promise<LinhaBloco[]>; novas: LinhaBloco[]; chaves: string[]; gerados: string[];
  decisoes?: DecisaoComplemento[]; frente: string; frentePadrao: string;
}): Promise<ResultadoBlocos> {
  const ger = new Set(op.gerados);
  const resumo = resumoComplementoVazio(op.chaves.filter((c) => c !== "__frente"), op.gerados, 0);
  const indice = new Map<string, string>(); // chave → "parte|impressão" (sem objeto por linha)
  const maior: Record<string, number> = Object.fromEntries(op.gerados.map((c) => [c, 0]));
  const seqs = op.gerados.map((c) => new SequenciaGerada(c));
  let linhasAnteriores = 0, outrasFrentes = false;
  const medidas = { partesLidas: 0, partesReabertas: 0, iguais: 0 };
  const dup = (lado: "aprovada" | "nova", k: string) => { resumo.chaveDuplicada[lado]++; if (resumo.chaveDuplicada.exemplos.length < 10) resumo.chaveDuplicada.exemplos.push(textoChave(k)); };
  for (let i = 0; i < op.totalPartes; i++) {
    const linhas = await op.lerParte(i); medidas.partesLidas++;
    for (const l of linhas) {
      linhasAnteriores++;
      if ((l["__frente"] ?? op.frentePadrao) !== op.frente) { outrasFrentes = true; continue; }
      resumo.preservadas++;
      const k = chaveComFrente(l, op.chaves, op.frente);
      if (!k) { resumo.chaveVazia.aprovada++; continue; }
      if (indice.has(k)) { dup("aprovada", k); continue; }
      indice.set(k, `${i}|${impressaoDigital(l, ger)}`);
      op.gerados.forEach((c, j) => { seqs[j]!.adicionar(l[c]); const n = Number(l[c]); if (celulaPreenchida(l[c]) && Number.isFinite(n)) maior[c] = Math.max(maior[c]!, n); });
    }
  }
  const vazio = (): ResultadoBlocos => ({ resumo, reescritas: new Map(), novas: null, frente: op.frente, maior, linhasAnteriores, outrasFrentes, medidas });
  if (outrasFrentes) return vazio();
  const novasIdx = new Map<string, LinhaBloco>();
  const semChave = !op.chaves.filter((c) => c !== "__frente").length;
  if (semChave && op.totalPartes) throw new Error("Selecione a chave Aneel para complementar esta aba sem perder dados aprovados.");
  let seq = 0;
  for (const l of op.novas) {
    if (semChave) { novasIdx.set(String(seq++), l); continue; }
    const k = chaveComFrente(l, op.chaves, op.frente);
    if (!k) { resumo.chaveVazia.nova++; continue; }
    if (novasIdx.has(k)) { dup("nova", k); continue; }
    novasIdx.set(k, l);
  }
  if (resumo.chaveVazia.aprovada || resumo.chaveVazia.nova || resumo.chaveDuplicada.aprovada || resumo.chaveDuplicada.nova) return vazio();
  const tocadas = new Map<number, Map<string, LinhaBloco>>();
  const novas: LinhaBloco[] = [];
  const proximo = { ...maior };
  for (const [k, nova] of novasIdx) {
    const e = indice.get(k);
    if (!e) { for (const c of op.gerados) ++proximo[c]!; novas.push(nova); resumo.adicionadas++; continue; }
    const sep = e.indexOf("|"); const parte = Number(e.slice(0, sep));
    if (impressaoDigital(nova, ger) === e.slice(sep + 1)) { medidas.iguais++; continue; }
    let m = tocadas.get(parte); if (!m) tocadas.set(parte, (m = new Map())); m.set(k, nova);
  }
  indice.clear();
  const porDecisao = new Map((op.decisoes ?? []).map((d) => [idDecisaoComplemento(d), d]));
  const usadas = new Set<string>();
  const reescritas = new Map<number, LinhaBloco[]>();
  for (const i of [...tocadas.keys()].sort((a, b) => a - b)) {
    const linhas = (await op.lerParte(i)).map((l) => ({ ...l })); medidas.partesReabertas++;
    const alvo = tocadas.get(i)!; let mudou = 0;
    for (const l of linhas) { const k = chaveComFrente(l, op.chaves, op.frente); const nova = k ? alvo.get(k) : undefined; if (k && nova) mudou += mesclarLinhaComplemento(l, nova, k, { ger, porDecisao, usadas, resumo }); }
    if (mudou && !resumo.conflitos) reescritas.set(i, linhas);
  }
  resumo.decisoesDesatualizadas = (op.decisoes ?? []).filter((d) => !usadas.has(idDecisaoComplemento(d))).length;
  op.gerados.forEach((c, j) => {
    for (let n = 1; n <= novas.length; n++) seqs[j]!.adicionar(maior[c]! + n);
    resumo.sequencia.push({ coluna: c, inicioNovas: resumo.adicionadas ? maior[c]! + 1 : null, fim: proximo[c] || null });
    resumo.problemasSequencia.push(...seqs[j]!.problemas());
  });
  const bloqueia = resumo.conflitos || resumo.decisoesDesatualizadas;
  return { resumo, reescritas: bloqueia ? new Map() : reescritas, novas: bloqueia ? null : novas, frente: op.frente, maior, linhasAnteriores, outrasFrentes, medidas };
}

/** Ordem final: partes aprovadas (reaproveitadas ou reescritas) e depois as novas em partes de 50 mil, montadas uma a uma. */
export function composicaoBlocos(totalPartes: number, r: Pick<ResultadoBlocos, "reescritas" | "novas" | "maior" | "frente">, porParte = LINHAS_POR_PARTE): { composicao: ItemComposicao[]; blocos: (() => LinhaBloco[])[] } {
  const composicao: ItemComposicao[] = []; const blocos: (() => LinhaBloco[])[] = [];
  for (let i = 0; i < totalPartes; i++) { const re = r.reescritas.get(i); if (re) { composicao.push({ tipo: "reescrita", indice: i }); blocos.push(() => re); } else composicao.push({ tipo: "reaproveitada", indice: i }); }
  const novas = r.novas ?? []; const gerados = Object.keys(r.maior);
  for (let i = 0; i < novas.length; i += porParte) {
    const ini = i;
    composicao.push({ tipo: "nova" });
    blocos.push(() => novas.slice(ini, ini + porParte).map((l, j) => { const n: LinhaBloco = { ...l, __frente: r.frente }; for (const c of gerados) n[c] = r.maior[c]! + ini + j + 1; return n; }));
  }
  return { composicao, blocos };
}

/** Estimativa de memória do navegador para um grupo (calibrada pelas medições): avisa antes de iniciar. */
export function cabeNoNavegador(linhasGrupo: number, linhasAprovadas: number, limiteHeap: number | null): { cabe: boolean; estimadoMB: number; limiteMB: number | null } {
  const estimado = linhasGrupo * 2_600 + linhasAprovadas * 220 + 300 * 1048576;
  const mb = (b: number) => Math.round(b / 1048576);
  return { cabe: !limiteHeap || estimado < limiteHeap * 0.85, estimadoMB: mb(estimado), limiteMB: limiteHeap ? mb(limiteHeap) : null };
}

/**
 * Conferência no servidor de uma parte reescrita (uma de cada vez): mesmas linhas, mesmas chaves e IDs,
 * e cada célula alterada é um vazio preenchido ou uma decisão explícita com os valores vistos.
 */
export function conferirParteReescrita(antigas: LinhaBloco[], novas: LinhaBloco[], chaves: string[], frente: string, frentePadrao: string, gerados: string[], decisoes: DecisaoComplemento[]): { erro: string | null; decididos: DecisaoComplemento[] } {
  if (antigas.length !== novas.length) return { erro: "Uma parte reescrita não tem a mesma quantidade de linhas da aprovada.", decididos: [] };
  const porDecisao = new Map(decisoes.map((d) => [idDecisaoComplemento(d), d]));
  const decididos: DecisaoComplemento[] = [];
  for (let i = 0; i < antigas.length; i++) {
    const a = antigas[i]!, n = novas[i]!;
    const daFrente = (a["__frente"] ?? frentePadrao) === frente;
    const k = daFrente ? chaveComFrente(a, chaves, frente) : null;
    if ((daFrente && k !== chaveComFrente(n, chaves, frente)) || a["__frente"] !== n["__frente"]) return { erro: "Uma parte reescrita mudou a chave ou a frente de uma linha aprovada.", decididos: [] };
    for (const c of gerados) if (String(a[c] ?? "") !== String(n[c] ?? "")) return { erro: `Uma parte reescrita mudou o ${c} de uma linha aprovada.`, decididos: [] };
    for (const c of new Set([...Object.keys(a), ...Object.keys(n)])) {
      const va = a[c] ?? null, vn = n[c] ?? null;
      if (va === vn || (!celulaPreenchida(va) && !celulaPreenchida(vn))) continue;
      if (!celulaPreenchida(va) && celulaPreenchida(vn)) continue;
      if (celulaPreenchida(va) && !celulaPreenchida(vn)) return { erro: `Uma parte reescrita apagou ${c} de uma linha aprovada.`, decididos: [] };
      if (String(va) === String(vn)) continue;
      const d = k && daFrente ? porDecisao.get(idDecisaoComplemento({ chave: textoChave(k), coluna: c })) : undefined;
      if (!d || d.decisao !== "usar_origem" || d.motivo.trim().length < 5 || String(d.aprovado) !== String(va) || String(d.novo) !== String(vn)) return { erro: `Valor aprovado de ${c} alterado sem decisão explícita.`, decididos: [] };
      decididos.push({ chave: d.chave, coluna: c, aprovado: va, novo: vn, decisao: "usar_origem", motivo: d.motivo.trim() });
    }
  }
  return { erro: null, decididos };
}

type CoberturaSomavel = { linhas: number; total: number; preenchidas: number; porColuna: Record<string, number>; linhasCompletas: number; padroesVazios: Record<string, number>; linhasPorColuna?: Record<string, number>; vaziosEsperados?: number; frentesPresentes?: string[]; vaziosChave?: string; colunas: number };
const somaRec = (a: Record<string, number> = {}, b: Record<string, number> = {}, s: number) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) { o[k] = (o[k] ?? 0) + s * v; if (!o[k]) delete o[k]; } return o; };
/** Soma (sinal 1) ou subtrai (sinal -1) a cobertura medida de um bloco; usada para não reler partes reaproveitadas. */
export function somarCobertura<T extends CoberturaSomavel>(a: T, b: CoberturaSomavel, sinal: 1 | -1 = 1): T {
  const padroesVazios = somaRec(a.padroesVazios, b.padroesVazios, sinal);
  const porColuna = somaRec(a.porColuna, b.porColuna, sinal);
  for (const k of Object.keys(a.porColuna)) porColuna[k] ??= 0;
  return {
    ...a, linhas: a.linhas + sinal * b.linhas, total: a.total + sinal * b.total, preenchidas: a.preenchidas + sinal * b.preenchidas,
    porColuna, padroesVazios, linhasCompletas: padroesVazios["[]"] ?? 0, linhasPorColuna: somaRec(a.linhasPorColuna, b.linhasPorColuna, sinal),
    vaziosEsperados: (a.vaziosEsperados ?? 0) + sinal * (b.vaziosEsperados ?? 0),
    frentesPresentes: sinal === 1 ? [...new Set([...(a.frentesPresentes ?? []), ...(b.frentesPresentes ?? [])])] : a.frentesPresentes,
  };
}
