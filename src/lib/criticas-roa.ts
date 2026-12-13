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
  colunas65?: { obra?: string; valor?: string; natureza?: string; data?: string };
  colunaMaterial?: string;
  /** Coluna da linha do ROA com o complemento (NAT.18x); sem ela a parte da natureza 62 da C7 não roda. */
  colunaComplemento?: string;
};
export type ResumoObra = { obra: string; roa: number; origem: number; diferenca: number; saldo: number | null; fechada: boolean };
export type ResultadoCriticasRoa = { achados: AchadoNovo[]; obras: ResumoObra[]; naoExecutadas: { codigo: string; motivo: string }[] };

const txt = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const vazio = (v: unknown) => txt(v) === "";
/** Normaliza códigos: texto em maiúsculas; números sem zeros à esquerda ("093" = "93"). */
export const codigo = (v: unknown) => { const s = txt(v).toUpperCase(); return /^\d+$/.test(s) ? String(Number(s)) : s; };
const numero = (v: unknown) => normalizarNumero(v) ?? 0;
const r2 = (n: number) => Math.round(n * 100) / 100;
const TOL = 0.005;
const achar = (colunas: string[], pedido: string | undefined, padrao: RegExp) => (pedido && colunas.includes(pedido) ? pedido : colunas.find((c) => padrao.test(c.trim())));
const valorAchado = (v: unknown) => (v === undefined ? null : typeof v === "object" && v !== null ? String(v) : (v as AchadoNovo["valor_original"]));

export const COL_NATUREZA_ROA = "CodigodaNaturezadosGasto";

/** Executa C1, C4–C11 sobre todas as linhas do ROA. Fontes ausentes deixam a crítica em "não executada", nunca aprovada. */
export function criticasRoa(linhas: Linha[], colunas: string[], op: OpcoesCriticasRoa = {}): ResultadoCriticasRoa {
  const achados: AchadoNovo[] = [];
  const naoExecutadas: ResultadoCriticasRoa["naoExecutadas"] = [];
  const add = (regra: string, linha: number, coluna: string, comentario: string, severidade: AchadoNovo["severidade"], sugerido: AchadoNovo["valor_sugerido"] = null) =>
    achados.push({ regra_codigo: `ROA-${regra}`, regra_texto: CATALOGO_ROA.find((c) => c.codigo === regra)?.titulo, linha, coluna, valor_original: valorAchado(linhas[linha]?.[coluna]), valor_sugerido: sugerido, comentario, severidade, origem: "automatica" });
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
  const temComplemento = !!op.colunaComplemento && colunas.includes(op.colunaComplemento);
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
    if (temComplemento && nat(l) === "62" && !/^NAT\.18\d$/i.test(txt(l[op.colunaComplemento!]))) add("C7", i, colunas.includes("CD_CA") ? "CD_CA" : COL_NATUREZA_ROA, "Informativo: natureza 62 sem complemento NAT.18x; aplicado o CA padrão 5 (Montagem).", "Média");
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

  // C1 e C8 — origem-65.
  const obras: ResumoObra[] = [];
  const o65 = op.origem65;
  const c65 = o65 && {
    obra: achar(o65.colunas, op.colunas65?.obra, /^codreg_ano$/i),
    valor: achar(o65.colunas, op.colunas65?.valor, /^vallct_lct$/i),
    natureza: achar(o65.colunas, op.colunas65?.natureza, /^codntz_lct$/i),
    data: achar(o65.colunas, op.colunas65?.data, /^(dat|dt)[a-z_]*lct/i),
  };
  if (o65 && c65?.obra && c65.valor) {
    const origem = new Map<string, { abs: number; saldo: number; fimNat9: number | null }>();
    for (const r of o65.linhas) {
      const o = codigo(r[c65.obra]); if (!o) continue; // linhas sem obra são ignoradas
      const v = numero(r[c65.valor]); const n = c65.natureza ? codigo(r[c65.natureza]) : "";
      const g = origem.get(o) ?? { abs: 0, saldo: 0, fimNat9: null };
      g.saldo += v;
      if (n !== "9") g.abs += Math.abs(v);
      else if (c65.data) { const d = paraSerialData(r[c65.data]); if (d !== null && (g.fimNat9 === null || d > g.fimNat9)) g.fimNat9 = d; }
      origem.set(o, g);
    }
    const todas = [...new Set([...primeiraDaObra.keys(), ...origem.keys()])].sort();
    for (const o of todas) {
      const roa = r2(somaObra.get(o) ?? 0), g = origem.get(o);
      const orig = r2(g?.abs ?? 0), diferenca = r2(roa - orig), saldo = c65.natureza && g ? r2(g.saldo) : null;
      const fechada = Math.abs(diferenca) <= TOL && (saldo === null || Math.abs(saldo) <= TOL);
      obras.push({ obra: o, roa, origem: orig, diferenca, saldo, fechada });
      if (!fechada) {
        const i = primeiraDaObra.get(o) ?? 0;
        const partes = [Math.abs(diferenca) > TOL ? `ROA ${roa.toFixed(2)} × origem-65 ${orig.toFixed(2)} (diferença ${diferenca.toFixed(2)})` : "", saldo !== null && Math.abs(saldo) > TOL ? `saldo com natureza 9 = ${saldo.toFixed(2)}` : ""].filter(Boolean);
        if (linhas.length) add("C1", i, "VL_TOT", `Obra ${o}${primeiraDaObra.has(o) ? "" : " (só na origem-65)"}: ${partes.join("; ")}.`, "Alta");
      }
    }
    if (!c65.natureza) naoExecutadas.push({ codigo: "C1", motivo: "Coluna de natureza da origem-65 não encontrada: saldo com natureza 9 não conferido." });
    if (c65.natureza && c65.data && colunas.includes("DT_LCMTO")) {
      linhas.forEach((l, i) => {
        const fim = origem.get(obraDe(l))?.fimNat9; const d = paraSerialData(l["DT_LCMTO"]);
        if (fim != null && d !== null && d > fim) add("C8", i, "DT_LCMTO", `Lançamento posterior ao encerramento (natureza 9) da obra ${obraDe(l)}.`, "Alta");
      });
    } else naoExecutadas.push({ codigo: "C8", motivo: "Coluna de data ou natureza da origem-65 não encontrada." });
  } else {
    naoExecutadas.push({ codigo: "C1", motivo: o65 ? "Colunas codreg_ano e vallct_lct não encontradas na origem-65." : "Envie a origem-65." });
    naoExecutadas.push({ codigo: "C8", motivo: "Depende da origem-65." });
  }

  // C10 — arquivos DE obrigatórios.
  if (op.arquivosEsperados?.length) {
    const recebidos = new Map((op.arquivosRecebidos ?? []).map((a) => [a.arquivo.trim().toLowerCase(), a]));
    const col = colunas[0] ?? "IDE_RO_ANALITICO";
    for (const e of op.arquivosEsperados) {
      const r = recebidos.get(e.arquivo.trim().toLowerCase());
      if (!r) { if (linhas.length) add("C10", 0, col, `Arquivo DE obrigatório ausente: ${e.arquivo}.`, "Alta"); continue; }
      const norm = (c: string) => c.trim().toUpperCase();
      const faltam = e.colunas.filter((c) => !r.colunas.map(norm).includes(norm(c)));
      const sobram = e.exato ? r.colunas.filter((c) => !e.colunas.map(norm).includes(norm(c))) : [];
      if ((faltam.length || sobram.length) && linhas.length) add("C10", 0, col, `Cabeçalho de ${e.arquivo} difere do modelo.${faltam.length ? ` Faltam: ${faltam.join(", ")}.` : ""}${sobram.length ? ` A mais: ${sobram.join(", ")}.` : ""}`, "Alta");
    }
  } else naoExecutadas.push({ codigo: "C10", motivo: "Informe os arquivos DE recebidos." });

  return { achados, obras, naoExecutadas };
}

/** Colunas que a configuração salva usa de cada arquivo DE (pares fonte/coluna e chaves de ligação). */
export function colunasUsadasPorArquivo(arquivos: string[], ...configs: unknown[]): ArquivoEsperado[] {
  const usadas = new Map<string, Set<string>>(arquivos.map((a) => [a, new Set<string>()]));
  const arquivoDe = (fonte: string) => arquivos.find((a) => fonte === a || fonte.startsWith(`${a} › `));
  const anotar = (fonte: unknown, cols: unknown[]) => { if (typeof fonte !== "string") return; const a = arquivoDe(fonte); if (a) for (const c of cols) if (typeof c === "string" && c) usadas.get(a)!.add(c); };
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
