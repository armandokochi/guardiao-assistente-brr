import type { AchadoNovo } from "./analise-aneel";
import type { Linha } from "./planilha";
import { normalizarNumero } from "./planilha";
import { paraSerialData } from "./tipos-saida";

/** Catálogo das críticas determinísticas do ROA. Nada aqui executa código livre. */
export const CATALOGO_ROA: { codigo: string; titulo: string; severidade: AchadoNovo["severidade"]; oficial?: string; situacao: "Automática" | "Não verificável"; motivo?: string }[] = [
  { codigo: "C1", titulo: "Conciliação por Sub-ODI com a origem-65 e saldo da obra zerado (incluindo natureza 9)", severidade: "Alta", oficial: "28 e 60", situacao: "Automática" },
  { codigo: "C4", titulo: "Natureza sem mapeamento na tabela de domínio", severidade: "Média", situacao: "Automática" },
  { codigo: "C5", titulo: "Material (NG 1/2) com QTD, NR_TUC, UNIDADE e COD_ITEM preenchidos e COD_ITEM no cadastro", severidade: "Média", oficial: "62", situacao: "Automática" },
  { codigo: "C6", titulo: "NG diferente de 1/2 sem COD_ITEM, NR_TUC e UNIDADE", severidade: "Média", situacao: "Automática" },
  { codigo: "C7", titulo: "NG 3/4 sem CA, ou natureza 62 sem NAT.18x (CA padrão 5 = Montagem aplicado)", severidade: "Média", situacao: "Automática" },
  { codigo: "C8", titulo: "Lançamento com data posterior à natureza 9 da obra", severidade: "Alta", oficial: "61", situacao: "Automática" },
  { codigo: "C9", titulo: "Obra sem saldo de UC/UAR (NG 1)", severidade: "Média", oficial: "63", situacao: "Automática" },
  { codigo: "C10", titulo: "Arquivos DE obrigatórios presentes e com cabeçalho igual ao modelo", severidade: "Alta", situacao: "Automática" },
  { codigo: "C11", titulo: "Saldo negativo por obra e NG (natureza virada)", severidade: "Média", oficial: "64", situacao: "Automática" },
  ...["65", "66", "67", "68", "70", "117", "118"].map((o) => ({ codigo: `OF-${o}`, titulo: `Crítica oficial ${o}`, severidade: "Média" as const, oficial: o, situacao: "Não verificável" as const, motivo: "Depende de tabelas ou regras ainda não disponíveis." })),
];

export type FonteAuxiliar = { arquivo: string; colunas: string[]; linhas: Linha[] };
/** `exato`: o cabeçalho inteiro do modelo; sem ele, só confere as colunas exigidas. */
export type ArquivoEsperado = { arquivo: string; colunas: string[]; exato?: boolean };
export type OpcoesCriticasRoa = {
  origem65?: FonteAuxiliar;
  materiais?: FonteAuxiliar;
  /** Tabela de natureza (primeira coluna-chave = código da natureza). */
  natureza?: { colunasChave: string[]; linhas: { valores: Record<string, unknown> }[] };
  arquivosEsperados?: ArquivoEsperado[];
  arquivosRecebidos?: ArquivoEsperado[];
  colunas65?: { odi?: string; obra?: string; valor?: string; natureza?: string; data?: string; ano?: string; mes?: string; dia?: string };
  movimento?: FonteAuxiliar;
  referenciasMovimento?: { chave?: string; chaveRoa?: string; complemento?: string };
  colunaMaterial?: string;
  /** Coluna da linha do ROA com o complemento (NAT.18x); sem ela a parte da natureza 62 da C7 não roda. */
  colunaComplemento?: string;
};
export type AchadoCritica = Omit<AchadoNovo, "linha"> & { linha: number | null; escopo?: "linha" | "obra" | "arquivo"; identificacao?: string };
export type ResumoObra = { odi?: string; referenciaAssinada?: number; mistoDC?: boolean; presenteRoa?: boolean; presenteOrigem?: boolean; obra: string; roa: number; origem: number; diferenca: number; saldo: number | null; fechada: boolean };
export type ResultadoCriticasRoa = { achados: AchadoCritica[]; obras: ResumoObra[]; registrosSemObra?: number; naoExecutadas: { codigo: string; motivo: string }[] };

const txt = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const vazio = (v: unknown) => txt(v) === "";
/** Normaliza códigos: texto em maiúsculas; números sem zeros à esquerda ("093" = "93"). */
export const codigo = (v: unknown) => { const s = txt(v).toUpperCase(); return /^\d+$/.test(s) ? String(Number(s)) : s; };
const numero = (v: unknown) => normalizarNumero(v) ?? 0;
const r2 = (n: number) => Math.round(n * 100) / 100;
const TOL = 0.005;
const achar = (colunas: string[], pedido: string | undefined, padrao: RegExp) => (pedido ? (colunas.includes(pedido) ? pedido : undefined) : colunas.find((c) => padrao.test(c.trim())));
const valorAchado = (v: unknown) => (v === undefined ? null : typeof v === "object" && v !== null ? String(v) : (v as AchadoNovo["valor_original"]));

export const COL_NATUREZA_ROA = "CodigodaNaturezadosGasto";

/** Executa C1, C4–C11 sobre todas as linhas do ROA. Fontes ausentes deixam a crítica em "não executada", nunca aprovada. */
export function criticasRoa(linhas: Linha[], colunas: string[], op: OpcoesCriticasRoa = {}): ResultadoCriticasRoa {
  const achados: AchadoCritica[] = [];
  const naoExecutadas: ResultadoCriticasRoa["naoExecutadas"] = [];
  const add = (regra: string, linha: number, coluna: string, comentario: string, severidade: AchadoNovo["severidade"], sugerido: AchadoNovo["valor_sugerido"] = null) =>
    achados.push({ regra_codigo: `ROA-${regra}`, regra_texto: CATALOGO_ROA.find((c) => c.codigo === regra)?.titulo, linha, coluna, valor_original: valorAchado(linhas[linha]?.[coluna]), valor_sugerido: sugerido, comentario, severidade, origem: "automatica" });
  const agregado = (regra: string, escopo: "obra" | "arquivo", identificacao: string, comentario: string) => achados.push({ regra_codigo: `ROA-${regra}`, regra_texto: CATALOGO_ROA.find(c => c.codigo === regra)?.titulo, linha: null, coluna: "", valor_original: null, valor_sugerido: null, comentario, severidade: "Alta", origem: "automatica", escopo, identificacao });
  const colObra = colunas.includes("CD_SUBODI") ? "CD_SUBODI" : "CD_ODI";
  const obraDe = (l: Linha) => codigo(l[colObra]) || codigo(l["CD_ODI"]);
  const ng = (l: Linha) => codigo(l["CD_NG"]);
  const nat = (l: Linha) => codigo(l[COL_NATUREZA_ROA]);
  const primeiraDaObra = new Map<string, number>();
  linhas.forEach((l, i) => { const o = obraDe(l); if (o && !primeiraDaObra.has(o)) primeiraDaObra.set(o, i); });

  // C4 — natureza sem mapeamento.
  if (op.natureza && colunas.includes(COL_NATUREZA_ROA)) {
    const chave = op.natureza.colunasChave[0] ?? "";
    const conhecidas = new Set(op.natureza.linhas.map((r) => codigo(r.valores[chave])));
    linhas.forEach((l, i) => { const n = nat(l); if (n && !conhecidas.has(n)) add("C4", i, COL_NATUREZA_ROA, `Natureza ${n} não existe na tabela de domínio de natureza.`, "Média"); });
  } else naoExecutadas.push({ codigo: "C4", motivo: op.natureza ? `Coluna ${COL_NATUREZA_ROA} ausente no quadro.` : "Escolha a tabela de domínio de natureza." });

  // C5, C6, C7 — por linha.
  const colMat = op.materiais ? achar(op.materiais.colunas, op.colunaMaterial, /^(cod|cd)_?(item|mat)/i) ?? op.materiais.colunas[0] : undefined;
  const cadastro = op.materiais && colMat ? new Set(op.materiais.linhas.map((m) => codigo(m[colMat])).filter(Boolean)) : null;
  if (!cadastro) naoExecutadas.push({ codigo: "C5", motivo: "Sem o cadastro de materiais, só a parte de campos obrigatórios foi conferida." });
  const cm = op.referenciasMovimento?.complemento ?? "dsccpm_his_lct";
  const ck = op.referenciasMovimento?.chave ?? "chave_primaria";
  const cr = op.referenciasMovimento?.chaveRoa ?? "TXT_DOC";
  const movimento = op.movimento;
  const porChave = new Map<string, Linha | null>();
  if (movimento?.colunas.includes(cm) && movimento.colunas.includes(ck)) for (const l of movimento.linhas) {
    const k = txt(l[ck]); if (k) porChave.set(k, porChave.has(k) ? null : l);
  }
  const direto = !!op.colunaComplemento && colunas.includes(op.colunaComplemento);
  const temComplemento = direto || (!!movimento?.colunas.includes(cm) && movimento.colunas.includes(ck) && colunas.includes(cr));
  if (!temComplemento) naoExecutadas.push({ codigo: "C7", motivo: "Sem a coluna de complemento, a parte da natureza 62 (NAT.18x) não foi conferida." });
  linhas.forEach((l, i) => {
    const g = ng(l);
    if (g === "1" || g === "2") {
      for (const c of ["QTD", "NR_TUC", "UNIDADE", "COD_ITEM"]) if (colunas.includes(c) && vazio(l[c])) add("C5", i, c, `Material (NG ${g}) sem ${c}.`, "Média");
      if (cadastro && !vazio(l["COD_ITEM"]) && !cadastro.has(codigo(l["COD_ITEM"]))) add("C5", i, "COD_ITEM", `COD_ITEM ${txt(l["COD_ITEM"])} não está no cadastro de materiais.`, "Média");
    } else if (g) {
      for (const c of ["COD_ITEM", "NR_TUC", "UNIDADE"]) if (colunas.includes(c) && !vazio(l[c])) add("C6", i, c, `NG ${g} não é material: ${c} deveria estar vazio.`, "Média", null);
    }
    if ((g === "3" || g === "4") && colunas.includes("CD_CA") && vazio(l["CD_CA"])) add("C7", i, "CD_CA", `NG ${g} sem CA.`, "Média");
    if (temComplemento && nat(l) === "62") {
      const ref = direto ? l : porChave.get(txt(l[cr]));
      if (!ref) naoExecutadas.push({ codigo: "C7", motivo: `Linha ROA ${i + 1}, TXT_DOC ${txt(l[cr]) || "(vazio)"}: associação do complemento ${ref === null ? "ambígua" : "ausente"}; não verificável.` });
      else if (!/^NAT\.18\d$/i.test(txt(ref[direto ? op.colunaComplemento! : cm]))) add("C7", i, colunas.includes("CD_CA") ? "CD_CA" : COL_NATUREZA_ROA, "Natureza 62 sem NAT.18x válido: CA 5 por falta de complemento NAT.18x (Montagem).", "Média");
    }
  });

  // Somas por obra e por obra+NG (C9, C11).
  const somaObra = new Map<string, number>();
  const somaNg = new Map<string, { soma: number; linha: number }>();
  linhas.forEach((l, i) => {
    const o = obraDe(l); if (!o) return;
    const v = numero(l["VL_TOT"]);
    somaObra.set(o, (somaObra.get(o) ?? 0) + v);
    const k = `${o}\u0001${ng(l)}`; const g = somaNg.get(k) ?? { soma: 0, linha: i }; g.soma += v; somaNg.set(k, g);
  });
  for (const [o, i] of primeiraDaObra) {
    const uc = somaNg.get(`${o}\u00011`)?.soma ?? 0;
    if (uc <= TOL) add("C9", i, "CD_NG", `Obra ${o} sem saldo de UC/UAR (NG 1): saldo ${r2(uc).toFixed(2)}.`, "Média");
  }
  for (const [k, g] of somaNg) if (g.soma < -TOL) { const [o, n] = k.split("\u0001"); add("C11", g.linha, "VL_TOT", `Saldo negativo na obra ${o}, NG ${n || "(vazio)"}: ${r2(g.soma).toFixed(2)} (natureza virada).`, "Média"); }

  // C1: absolute NET of the signed reference, never sum of per-row absolutes.
  const obras: ResumoObra[] = [];
  let registrosSemObra = 0;
  const o65 = op.origem65;
  const c65 = o65 && reconhecerColunas65(o65.colunas, op.colunas65);
  const somaC1 = new Map<string, number>();
  for (const l of linhas) { const o = chaveSubobra(l["CD_SUBODI"]); somaC1.set(o, (somaC1.get(o) ?? 0) + numero(l["VL_TOT"])); }
  if (o65 && c65?.odi && c65.valor && c65.obra) {
    const origem = new Map<string, { assinado: number; nat9: number; temNat9: boolean; positivo: boolean; negativo: boolean; fimNat9: number | null; dataInvalida: boolean }>();
    for (const r of o65.linhas) {
      const odi = chaveSubobra(r[c65.odi]), sub = chaveSubobra(r[c65.obra]);
      if (!odi || !sub) { registrosSemObra++; continue; }
      const o = `${odi}-${sub}`, v = numero(r[c65.valor]), n = c65.natureza ? codigo(r[c65.natureza]) : "";
      const g = origem.get(o) ?? { assinado: 0, nat9: 0, temNat9: false, positivo: false, negativo: false, fimNat9: null, dataInvalida: false };
      g.assinado += v; g.positivo ||= v > 0; g.negativo ||= v < 0;
      if (n === "9") {
        g.nat9 += v; g.temNat9 = true;
        const d = dataReferencia65(r, c65);
        if (d === null) g.dataInvalida = true;
        else if (g.fimNat9 === null || d > g.fimNat9) g.fimNat9 = d;
      }
      origem.set(o, g);
    }
    for (const o of [...new Set([...somaC1.keys(), ...origem.keys()])].sort()) {
      const roa = r2(somaC1.get(o) ?? 0), g = origem.get(o), referenciaAssinada = r2(g?.assinado ?? 0);
      const orig = r2(Math.abs(g?.assinado ?? 0)), diferenca = r2(roa - orig);
      const saldo = c65.natureza && g?.temNat9 ? r2(roa + g.assinado) : null;
      const presenteRoa = somaC1.has(o), presenteOrigem = origem.has(o);
      const fechada = presenteRoa && presenteOrigem && Math.abs(diferenca) <= TOL;
      obras.push({ obra: o, odi: odiDaSubobra(o), roa, origem: orig, diferenca, saldo, referenciaAssinada, mistoDC: !!g?.positivo && !!g?.negativo, presenteRoa, presenteOrigem, fechada });
      if (!fechada || (saldo !== null && Math.abs(saldo) > TOL)) agregado("C1", "obra", o || "Sem ODI identificável", `Sub-obra ${o || "(vazia)"}: ROA ${brl(roa)} × absoluto do líquido da origem-65 ${brl(orig)}; diferença ${brl(diferenca)}; referência assinada ${brl(referenciaAssinada)}; saldo com natureza 9 ${saldo === null ? "não verificável" : brl(saldo)}.${!presenteRoa ? " Presente somente na origem-65." : !presenteOrigem ? " Presente somente no ROA." : ""}`);
      if (saldo === null) naoExecutadas.push({ codigo: "C1", motivo: `Sub-obra ${o || "(vazia)"}: saldo com natureza 9 não verificável (natureza 9 ausente ou coluna não reconhecida).` });
    }
    if (c65.natureza && (c65.data || (c65.ano && c65.mes && c65.dia)) && colunas.includes("DT_LCMTO")) {
      linhas.forEach((l, i) => {
        const o = chaveSubobra(l["CD_SUBODI"]), g = origem.get(o), d = paraSerialData(l["DT_LCMTO"]);
        if (!g || g.fimNat9 === null || g.dataInvalida || d === null) naoExecutadas.push({ codigo: "C8", motivo: `Linha ROA ${i + 1}, sub-obra ${o || "(vazia)"}: data de lançamento/encerramento ausente, inválida ou conflitante; não verificável.` });
        else if (d > g.fimNat9) add("C8", i, "DT_LCMTO", `Lançamento posterior ao encerramento (natureza 9) da sub-obra ${o}.`, "Alta");
      });
    } else naoExecutadas.push({ codigo: "C8", motivo: "Coluna de data ou natureza da origem-65 não encontrada." });
  } else {
    naoExecutadas.push({ codigo: "C1", motivo: o65 ? "Colunas ODI (codreg_ano), obra (numobra) e valor (vallct_lct) não encontradas na origem-65." : "Envie a origem-65." });
    naoExecutadas.push({ codigo: "C8", motivo: "Depende da origem-65." });
  }

  // C10 — arquivos DE obrigatórios.
  if (op.arquivosEsperados?.length) {
    const recebidos = new Map((op.arquivosRecebidos ?? []).map((a) => [a.arquivo.trim().toLowerCase(), a]));
    for (const e of op.arquivosEsperados) {
      const r = recebidos.get(e.arquivo.trim().toLowerCase());
      if (!r) { agregado("C10", "arquivo", e.arquivo, `Arquivo DE obrigatório ausente: ${e.arquivo}.`); continue; }
      const norm = (c: string) => c.trim().toUpperCase();
      const faltam = e.colunas.filter((c) => !r.colunas.map(norm).includes(norm(c)));
      const sobram = e.exato ? r.colunas.filter((c) => !e.colunas.map(norm).includes(norm(c))) : [];
      if (faltam.length || sobram.length) agregado("C10", "arquivo", e.arquivo, `Cabeçalho de ${e.arquivo} difere do modelo.${faltam.length ? ` Faltam: ${faltam.join(", ")}.` : ""}${sobram.length ? ` A mais: ${sobram.join(", ")}.` : ""}`);
    }
  } else naoExecutadas.push({ codigo: "C10", motivo: "Informe os arquivos DE recebidos." });

  return { achados, obras, naoExecutadas, registrosSemObra };
}

/** Colunas que a configuração salva usa de cada arquivo DE (pares fonte/coluna e chaves de ligação). */
export function colunasUsadasPorArquivo(arquivos: string[], ...configs: unknown[]): ArquivoEsperado[] {
  const usadas = new Map<string, Set<string>>(arquivos.map((a) => [a, new Set<string>()]));
  const arquivoDe = (fonte: string) => arquivos.find((a) => fonte === a || fonte.startsWith(`${a} › `));
  const derivadas = new Map<string, Map<string, string[]>>();
  const coletar = (v: unknown) => {
    if (Array.isArray(v)) { v.forEach(coletar); return; }
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (typeof o["fonte"] === "string" && typeof o["nome"] === "string" && Array.isArray(o["partes"])) {
      const m = derivadas.get(o["fonte"]) ?? new Map<string, string[]>();
      m.set(o["nome"], o["partes"].flatMap(p => p && typeof p === "object" && typeof p.coluna === "string" ? [p.coluna] : [])); derivadas.set(o["fonte"], m);
    }
    Object.values(o).forEach(coletar);
  };
  configs.forEach(coletar);
  const nativas = (fonte: string, coluna: string, vistas = new Set<string>()): string[] => {
    if (vistas.has(coluna)) return [coluna];
    const deps = derivadas.get(fonte)?.get(coluna);
    return deps ? deps.flatMap(c => nativas(fonte, c, new Set([...vistas, coluna]))) : [coluna];
  };
  const anotar = (fonte: unknown, cols: unknown[]) => { if (typeof fonte !== "string") return; const a = arquivoDe(fonte); if (a) for (const c of cols) if (typeof c === "string" && c) nativas(fonte, c).forEach(n => usadas.get(a)!.add(n)); };
  const visitar = (v: unknown, base?: string) => {
    if (Array.isArray(v)) { v.forEach((x) => visitar(x, base)); return; }
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    const b = typeof o["base"] === "string" ? (o["base"] as string) : base;
    anotar(o["fonte"], [o["coluna"], o["chaveFonte"], ...(Array.isArray(o["chavesFonte"]) ? o["chavesFonte"] : [])]);
    if (b && ("chaveBase" in o || "chavesBase" in o)) anotar(b, [o["chaveBase"], ...(Array.isArray(o["chavesBase"]) ? o["chavesBase"] : [])]);
    for (const x of Object.values(o)) visitar(x, b);
  };
  configs.forEach((c) => visitar(c));
  return arquivos.map((a) => ({ arquivo: a, colunas: [...usadas.get(a)!] }));
}

/** C1 key normalization is deliberately separate from legacy material/nature codes. */
export const chaveSubobra = (v: unknown) => typeof v === "number" && Number.isInteger(v) ? String(v) : txt(v);
export const odiDaSubobra = (v: string) => v.includes("-") && v.split("-")[0] ? v.split("-")[0]! : "Sem ODI identificável";
const brl = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function reconhecerColunas65(colunas: string[], op: OpcoesCriticasRoa["colunas65"] = {}) {
  return {
    odi: achar(colunas, op.odi, /^codreg_ano$/i), obra: achar(colunas, op.obra, /^numobra$/i),
    valor: achar(colunas, op.valor, /^vallct_lct$/i), natureza: achar(colunas, op.natureza, /^codntz_lct(_lct)?$/i),
    data: achar(colunas, op.data, /^(dataecr|(dat|dt)[a-z_]*lct)$/i),
    ano: achar(colunas, op.ano, /^anoctz_lct$/i), mes: achar(colunas, op.mes, /^mesctz_lct$/i), dia: achar(colunas, op.dia, /^diactz_lct$/i),
  };
}
function dataReferencia65(l: Linha, c: ReturnType<typeof reconhecerColunas65>) {
  const direta = c.data ? paraSerialData(l[c.data]) : null;
  let composta: number | null = null;
  if (c.ano && c.mes && c.dia) {
    const a = normalizarNumero(l[c.ano]), m = normalizarNumero(l[c.mes]), d = normalizarNumero(l[c.dia]);
    if (a !== null && m !== null && d !== null && Number.isInteger(a) && Number.isInteger(m) && Number.isInteger(d)) {
      const dt = new Date(Date.UTC(a, m - 1, d));
      if (dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) composta = paraSerialData(dt);
    }
  }
  if (direta !== null && composta !== null && direta !== composta) return null;
  if (c.data && !vazio(l[c.data]) && direta === null) return null;
  return direta ?? composta;
}
export function achadosDeCelula(r: ResultadoCriticasRoa): AchadoNovo[] {
  return r.achados.flatMap(a => a.linha !== null && (!a.escopo || a.escopo === "linha") ? [{ ...a, linha: a.linha }] : []);
}
export function subtotaisOdi(obras: ResumoObra[]) {
  const grupos = new Map<string, ResumoObra[]>();
  for (const o of obras) { const odi = o.odi ?? odiDaSubobra(o.obra); const g = grupos.get(odi) ?? []; g.push(o); grupos.set(odi, g); }
  return [...grupos].map(([odi, subobras]) => ({ odi, subobras, roa: r2(subobras.reduce((s, o) => s + o.roa, 0)), origem: r2(subobras.reduce((s, o) => s + o.origem, 0)), diferenca: r2(subobras.reduce((s, o) => s + o.diferenca, 0)), referenciaAssinada: r2(subobras.reduce((s, o) => s + (o.referenciaAssinada ?? 0), 0)), saldo: subobras.every(o => o.saldo !== null) ? r2(subobras.reduce((s, o) => s + (o.saldo ?? 0), 0)) : null, fechada: subobras.every(o => o.fechada) }));
}
