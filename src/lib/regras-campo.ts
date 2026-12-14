import { z } from "zod";
import { paraSerialData, serialExcel, arredondar2 } from "./tipos-saida";
import { buscarLinha, type TabelaDominioEntrada } from "./dominios";

/** Fonte especial: valor já calculado de outro campo Aneel da mesma linha. */
export const CAMPO_ANEEL = "Campo Aneel";

export const refSchema = z.object({ fonte: z.string().min(1).max(400), coluna: z.string().min(1).max(300) });
export type Ref = z.infer<typeof refSchema>;
export const operandoSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("coluna"), fonte: z.string().min(1).max(400), coluna: z.string().min(1).max(300) }),
  z.object({ tipo: z.literal("constante"), valor: z.union([z.string().max(500), z.number().finite(), z.null()]) }),
  z.object({ tipo: z.literal("atual") }),
]);
export type Operando = z.infer<typeof operandoSchema>;
export const OPERADORES_CONDICAO = ["igual", "diferente", "vazio", "preenchido", "contem"] as const;
export const condicaoSchema = z.object({ de: operandoSchema, operador: z.enum(OPERADORES_CONDICAO), valor: z.string().max(500).optional() });
export type Condicao = z.infer<typeof condicaoSchema>;
const LIMPEZAS = ["digitos", "remover", "zeros", "truncar", "maiusculas", "arredondar", "aparar"] as const;


const base = { seVazio: z.boolean().optional(), quando: z.array(condicaoSchema).max(10).optional() };
export const passoSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("valor"), de: operandoSchema, ...base }),
  z.object({ tipo: z.literal("constante"), valor: z.union([z.string().max(500), z.number().finite(), z.null()]), ...base }),
  z.object({ tipo: z.literal("sequencia"), inicio: z.number().int().min(0).max(1e9).optional(), ...base }),
  z.object({ tipo: z.literal("condicional"), casos: z.array(z.object({ condicoes: z.array(condicaoSchema).min(1).max(10), resultado: operandoSchema })).min(1).max(20), senao: operandoSchema, ...base }),
  z.object({ tipo: z.literal("coalesce"), opcoes: z.array(operandoSchema).min(1).max(10), ...base }),
  z.object({ tipo: z.literal("regex"), de: operandoSchema.optional(), padrao: z.string().min(1).max(200), grupo: z.number().int().min(0).max(9).optional(), ignorarCaixa: z.boolean().optional(), ...base }),
  z.object({ tipo: z.literal("dominio"), tabelaId: z.string().max(80), tabelaNome: z.string().max(120), colunaResultado: z.string().max(120), chaves: z.array(operandoSchema).min(1).max(6), padrao: z.union([z.string().max(500), z.number(), z.null()]).optional(), rastrearPremissa: z.boolean().optional(), ...base }),
  z.object({ tipo: z.literal("sinal"), indicador: operandoSchema, positivos: z.string().max(100), negativos: z.string().max(100), ...base }),
  z.object({ tipo: z.literal("data"), ano: operandoSchema, mes: operandoSchema, dia: operandoSchema, ...base }),
  z.object({ tipo: z.literal("limpeza"), operacao: z.enum(LIMPEZAS), parametro: z.union([z.string().max(50), z.number().int().min(0).max(500)]).optional(), ...base }),
  z.object({ tipo: z.literal("existencia"), em: refSchema, chave: operandoSchema, ...base }),
]);
export type Passo = z.infer<typeof passoSchema>;
export const regraSchema = z.object({
  passos: z.array(passoSchema).min(1).max(20),
  aplicarSe: z.array(condicaoSchema).max(10).optional(),
  senao: z.union([z.string().max(500), z.number().finite(), z.null()]).optional(),
});
export type Regra = z.infer<typeof regraSchema>;

export const ROTULOS_PASSO: Record<Passo["tipo"], string> = { valor: "Valor de coluna", constante: "Constante", sequencia: "Sequência 1..n", condicional: "Condicional", coalesce: "Primeiro não vazio", regex: "Extração por expressão", dominio: "Tabela de domínio", sinal: "Sinal por indicador", data: "Data (ano, mês, dia)", limpeza: "Limpeza", existencia: "Existência em outra fonte" };
export const ROTULOS_LIMPEZA: Record<(typeof LIMPEZAS)[number], string> = { digitos: "Só dígitos", remover: "Remover caracteres", zeros: "Zeros à esquerda", truncar: "Truncar posições", maiusculas: "Maiúsculas", arredondar: "Arredondar casas", aparar: "Remover espaços" };
export const ROTULOS_OPERADOR: Record<Condicao["operador"], string> = { igual: "=", diferente: "<>", vazio: "vazio", preenchido: "não vazio", contem: "contém" };

const vazio = (v: unknown) => v === null || v === undefined || String(v).trim() === "";
const norm = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim().toUpperCase());
function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const s = v.replace(/R\$|\s/g, "");
  if (!/^-?[\d.,]+$/.test(s)) return null;
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) ? n : null;
}

/** Recusa padrões com quantificadores aninhados ou referências que causam lentidão extrema. */
export function padraoSeguro(padrao: string): RegExp | null {
  if (padrao.length > 200 || /\\[1-9]|\(\?<?[=!]/.test(padrao) || /\([^)]*[+*}][^)]*\)\s*[+*{]/.test(padrao)) return null;
  try { return new RegExp(padrao); } catch { return null; }
}

export type DiagnosticoRegra = { tipo: "constante"; passo: Extract<Passo, { tipo: "constante" }>; anterior: unknown } | { tipo: "regex"; valor: unknown } | { tipo: "sinal"; indicador: unknown } | { tipo: "fim"; valor: unknown };
export type ContextoRegra = { valor: (ref: Ref) => unknown; indice: number; existe: (em: Ref, chave: unknown) => boolean; dominio?: (id: string) => TabelaDominioEntrada | undefined; semMapeamento?: (tabela: string, chaves: unknown[]) => void; ocorrenciaDominio?: (tipo: "premissa" | "semNg", tabela: string, chaves: unknown[], fonte: string) => void; diagnostico?: (e: DiagnosticoRegra) => boolean };

export function avaliarCondicao(c: Condicao, ctx: ContextoRegra, atual: unknown): boolean {
  const v = operando(c.de, ctx, atual);
  if (c.operador === "vazio") return vazio(v);
  if (c.operador === "preenchido") return !vazio(v);
  const alvos = (c.valor ?? "").split(";").map(norm);
  if (c.operador === "contem") return alvos.filter(Boolean).some((a) => norm(v).includes(a));
  const igual = alvos.includes(norm(v)) || (num(v) !== null && alvos.some((a) => a !== "" && num(a) === num(v)));
  return c.operador === "igual" ? igual : !igual;
}
function operando(o: Operando, ctx: ContextoRegra, atual: unknown): unknown {
  if (o.tipo === "constante") return o.valor;
  if (o.tipo === "atual") return atual;
  return ctx.valor({ fonte: o.fonte, coluna: o.coluna });
}

export function limpar(op: Extract<Passo, { tipo: "limpeza" }>, v: unknown): unknown {
  if (vazio(v)) return null;
  const s = String(v);
  switch (op.operacao) {
    case "digitos": return s.replace(/\D/g, "") || null;
    case "remover": { const chars = String(op.parametro ?? ""); return chars ? [...s].filter((c) => !chars.includes(c)).join("") : s; }
    case "zeros": return s.trim().padStart(Number(op.parametro ?? 2), "0");
    case "truncar": return s.slice(0, Number(op.parametro ?? s.length));
    case "maiusculas": return s.toUpperCase();
    case "aparar": return s.trim();
    case "arredondar": { const n = num(v); if (n === null) return null; const f = 10 ** Number(op.parametro ?? 2); return Math.round((n + Number.EPSILON) * f) / f; }
  }
}

/** Executa passos fixos em ordem; nunca avalia código. Retorna valor e rastro legível. */
export function executarRegra(regra: Regra, ctx: ContextoRegra, avisar: (m: string) => void): { valor: unknown; rastro: string[] } {
  const rastro: string[] = [];
  if (regra.aplicarSe?.length && !regra.aplicarSe.every((c) => avaliarCondicao(c, ctx, null))) {
    rastro.push("Condição de aplicação não atendida");
    return { valor: regra.senao ?? null, rastro };
  }
  let v: unknown = null;
  for (const p of regra.passos) {
    if (p.seVazio && !vazio(v)) continue;
    if (p.quando?.length && !p.quando.every((c) => avaliarCondicao(c, ctx, v))) continue;
    rastro.push(ROTULOS_PASSO[p.tipo]);
    switch (p.tipo) {
      case "valor": v = operando(p.de, ctx, v); break;
      case "constante": ctx.diagnostico?.({ tipo: "constante", passo: p, anterior: v }); v = p.valor; break;
      case "sequencia": v = (p.inicio ?? 1) + ctx.indice; break;
      case "condicional": { const caso = p.casos.find((c) => c.condicoes.every((x) => avaliarCondicao(x, ctx, v))); v = operando(caso ? caso.resultado : p.senao, ctx, v); break; }
      case "coalesce": v = p.opcoes.map((o) => operando(o, ctx, v)).find((x) => !vazio(x)) ?? null; break;
      case "regex": {
        const re = padraoSeguro(p.padrao);
        if (!re) { avisar(`Expressão "${p.padrao}" recusada por segurança.`); v = null; break; }
        const alvo = p.de ? operando(p.de, ctx, v) : v;
        const m = vazio(alvo) ? null : (p.ignorarCaixa ? new RegExp(re.source, "i") : re).exec(String(alvo).slice(0, 2000));
        v = m ? m[p.grupo ?? 1] ?? null : null; ctx.diagnostico?.({ tipo: "regex", valor: v }); break;
      }
      case "dominio": {
        const tabela = ctx.dominio?.(p.tabelaId);
        if (!tabela) { avisar(`Tabela de domínio "${p.tabelaNome}" não encontrada: campo deixado em branco.`); v = null; break; }
        const chaves = p.chaves.map((c) => operando(c, ctx, v));
        const linha = buscarLinha(tabela, chaves);
        if (!linha) {
          ctx.semMapeamento?.(tabela.nome, chaves);
          v = p.padrao ?? null;
          if (p.padrao !== undefined && p.padrao !== null) avisar(`Tabela "${p.tabelaNome}" sem correspondência: usado o padrão ${p.padrao}.`);
        } else {
          v = linha.valores[p.colunaResultado] ?? null;
          if (p.rastrearPremissa) {
            if (linha.status === "premissa") {
              const evidencia = `Premissa (validar): tabela "${tabela.nome}", chaves ${JSON.stringify(chaves)}, linha ${ctx.indice + 1}${linha.fonte ? `; fonte: ${linha.fonte}` : ""}.`;
              rastro.push(evidencia);
              ctx.ocorrenciaDominio?.("premissa", tabela.nome, chaves, linha.fonte ?? "");
            }
            // Natureza 11 tem NG definido pelo passo UC/COM, não pela tabela.
            if (tabela.nome === "Natureza x NG/CA" && vazio(linha.valores["CD_NG"]) && vazio(linha.valores["CD_CA"]) && ["9", "53", "55", "56", "84", "96"].includes(norm(linha.valores["CODNTZ_LCT"]))) {
              v = null;
              rastro.push(`natureza sem NG na tabela de domínio; linha ${ctx.indice + 1}.`);
              ctx.ocorrenciaDominio?.("semNg", tabela.nome, chaves, linha.fonte ?? "");
            }
          }
        }
        break;
      }
      case "sinal": {
        const n = num(v); const encontrado = operando(p.indicador, ctx, v); const ind = norm(encontrado);
        const pos = p.positivos.split(";").map(norm), neg = p.negativos.split(";").map(norm);
        v = n === null ? null : pos.includes(ind) ? n : neg.includes(ind) ? -n : null;
        if (n !== null && v === null && !ctx.diagnostico?.({ tipo: "sinal", indicador: encontrado })) avisar(`Indicador "${ind}" sem sinal definido.`);
        break;
      }
      case "data": {
        const a = num(operando(p.ano, ctx, v)), m = num(operando(p.mes, ctx, v)), d = num(operando(p.dia, ctx, v));
        v = a !== null && m !== null && d !== null ? serialExcel(a, m, d) : null; break;
      }
      case "limpeza": v = limpar(p, v); break;
      case "existencia": v = ctx.existe(p.em, operando(p.chave, ctx, v)) ? 1 : 0; break;
    }
  }
  ctx.diagnostico?.({ tipo: "fim", valor: v });
  return { valor: typeof v === "string" && v === "" ? null : v, rastro };
}

/** Todas as referências de coluna usadas pela regra (para validação contra as extrações). */
export function referenciasRegra(regra: Regra): Ref[] {
  const refs: Ref[] = [];
  const op = (o?: Operando) => { if (o?.tipo === "coluna") refs.push({ fonte: o.fonte, coluna: o.coluna }); };
  const cond = (c: Condicao) => op(c.de);
  regra.aplicarSe?.forEach(cond);
  for (const p of regra.passos) {
    p.quando?.forEach(cond);
    if (p.tipo === "valor") op(p.de);
    if (p.tipo === "condicional") { p.casos.forEach((c) => { c.condicoes.forEach(cond); op(c.resultado); }); op(p.senao); }
    if (p.tipo === "coalesce") p.opcoes.forEach(op);
    if (p.tipo === "regex") op(p.de);
    if (p.tipo === "dominio") p.chaves.forEach(op);
    if (p.tipo === "sinal") op(p.indicador);
    if (p.tipo === "data") { op(p.ano); op(p.mes); op(p.dia); }
    if (p.tipo === "existencia") { refs.push(p.em); op(p.chave); }
  }
  return refs;
}

/** Troca fontes por nome de arquivo atual (mesma aba e coluna), como no reaproveitamento das origens. */
export function remapearRegra(regra: Regra, trocar: (r: Ref) => string): Regra {
  const op = (o: Operando): Operando => (o.tipo === "coluna" && o.fonte !== CAMPO_ANEEL ? { ...o, fonte: trocar(o) } : o);
  const cond = (c: Condicao): Condicao => ({ ...c, de: op(c.de) });
  const passos = regra.passos.map((p0): Passo => {
    const p = (p0.quando ? { ...p0, quando: p0.quando.map(cond) } : p0) as Passo;
    switch (p.tipo) {
      case "valor": return { ...p, de: op(p.de) };
      case "condicional": return { ...p, casos: p.casos.map((c) => ({ condicoes: c.condicoes.map(cond), resultado: op(c.resultado) })), senao: op(p.senao) };
      case "coalesce": return { ...p, opcoes: p.opcoes.map(op) };
      case "regex": return p.de ? { ...p, de: op(p.de) } : p;
      case "dominio": return { ...p, chaves: p.chaves.map(op) };
      case "sinal": return { ...p, indicador: op(p.indicador) };
      case "data": return { ...p, ano: op(p.ano), mes: op(p.mes), dia: op(p.dia) };
      case "existencia": return { ...p, em: { ...p.em, fonte: trocar(p.em) }, chave: op(p.chave) };
      default: return p;
    }
  });
  return { ...regra, passos, ...(regra.aplicarSe ? { aplicarSe: regra.aplicarSe.map(cond) } : {}) };
}

const descOp = (o: Operando) => o.tipo === "constante" ? (o.valor === null ? "vazio" : JSON.stringify(o.valor)) : o.tipo === "atual" ? "valor atual" : `${o.fonte === CAMPO_ANEEL ? "campo" : o.fonte} › ${o.coluna}`;
const descCond = (c: Condicao) => `${descOp(c.de)} ${ROTULOS_OPERADOR[c.operador]}${c.operador === "vazio" || c.operador === "preenchido" ? "" : ` ${c.valor ?? ""}`}`;
export function descreverRegra(valor: Regra): string {
  const r = regraSchema.safeParse(valor);
  if (!r.success) return "Regra inválida: revise os passos.";
  const passos = r.data.passos.map((p) => {
    const pre = (p.quando?.length ? `quando ${p.quando.map(descCond).join(" e ")}: ` : "") + (p.seVazio ? "se vazio: " : "");
    switch (p.tipo) {
      case "valor": return pre + descOp(p.de);
      case "constante": return pre + `constante ${p.valor === null ? "vazio" : JSON.stringify(p.valor)}`;
      case "sequencia": return pre + `sequência a partir de ${p.inicio ?? 1}`;
      case "condicional": return pre + p.casos.map((c) => `se ${c.condicoes.map(descCond).join(" e ")} então ${descOp(c.resultado)}`).join("; ") + `; senão ${descOp(p.senao)}`;
      case "coalesce": return pre + `primeiro não vazio(${p.opcoes.map(descOp).join(", ")})`;
      case "regex": return pre + `extrair /${p.padrao}/ grupo ${p.grupo ?? 1}${p.de ? ` de ${descOp(p.de)}` : ""}`;
      case "dominio": return pre + `tabela "${p.tabelaNome}" por ${p.chaves.map(descOp).join(" + ")} → ${p.colunaResultado}; chave simples ou composta, "*" é curinga e a linha mais exata tem prioridade${p.padrao !== undefined && p.padrao !== null ? ` (padrão explícito ${p.padrao})` : "; sem correspondência: vazio"}${p.rastrearPremissa ? "; rastrear Premissa (validar) das linhas encontradas" : ""}`;
      case "sinal": return pre + `sinal por ${descOp(p.indicador)} (+: ${p.positivos}; −: ${p.negativos})`;
      case "data": return pre + `data(${descOp(p.ano)}, ${descOp(p.mes)}, ${descOp(p.dia)})`;
      case "limpeza": return pre + `${ROTULOS_LIMPEZA[p.operacao]}${p.parametro !== undefined ? ` ${p.parametro}` : ""}`;
      case "existencia": return pre + `existe ${descOp(p.chave)} em ${p.em.fonte} › ${p.em.coluna} (1/0)`;
    }
  }).join(" → ");
  return r.data.aplicarSe?.length ? `Somente se ${r.data.aplicarSe.map(descCond).join(" e ")}: ${passos}; senão ${r.data.senao === undefined || r.data.senao === null ? "vazio" : r.data.senao}` : passos;
}

export { paraSerialData, arredondar2 };
