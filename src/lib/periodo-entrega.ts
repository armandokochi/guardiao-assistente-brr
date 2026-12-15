/** Período da entrega Aneel: datas ISO (aaaa-mm-dd); o campo antigo `referencia` (aaaa-mm) é mantido. */
export const TIPOS_LAUDO = ["Mensal", "Anual", "Prévio", "Final"] as const;
export type TipoLaudo = (typeof TIPOS_LAUDO)[number];
export type Periodo = { inicio: string; fim: string };
export type EntregaPeriodo = { id?: string; distribuidora: string; referencia: string; tipo_laudo: string; periodo_inicio?: string | null; periodo_fim?: string | null };

export const usaAnoInteiro = (t: string) => t === "Anual" || t === "Final";

export function periodoMes(ref: string): Periodo {
  const [a, m] = ref.split("-").map(Number);
  const ult = new Date(Date.UTC(a!, m!, 0)).getUTCDate();
  return { inicio: `${ref}-01`, fim: `${ref}-${String(ult).padStart(2, "0")}` };
}
export const periodoAno = (ano: number): Periodo => ({ inicio: `${ano}-01-01`, fim: `${ano}-12-31` });

/** Período sugerido ao escolher o tipo; Prévio não tem padrão. */
export function periodoPadrao(tipo: string, ref: string, ano: number): Periodo {
  if (tipo === "Mensal") return periodoMes(ref);
  if (usaAnoInteiro(tipo)) return periodoAno(ano);
  return { inicio: "", fim: "" };
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const valida = (d: string) => DATA.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
export function validarPeriodo(p: Periodo): string | null {
  if (!p.inicio || !p.fim) return "Informe a data início e a data fim.";
  if (!valida(p.inicio) || !valida(p.fim)) return "Data inválida.";
  if (p.fim < p.inicio) return "A data fim deve ser igual ou posterior à data início.";
  return null;
}

/** Mês de referência gravado no campo antigo: o mês da data fim. */
export const referenciaDoPeriodo = (p: Periodo) => p.fim.slice(0, 7);

/** Período efetivo; entregas antigas sem datas derivam do mês de referência. */
export function periodoDe(e: EntregaPeriodo): Periodo | null {
  if (e.periodo_inicio && e.periodo_fim) return { inicio: e.periodo_inicio, fim: e.periodo_fim };
  if (!/^\d{4}-\d{2}$/.test(e.referencia)) return null;
  if (usaAnoInteiro(e.tipo_laudo)) return periodoAno(Number(e.referencia.slice(0, 4)));
  if (e.tipo_laudo === "Mensal") return periodoMes(e.referencia);
  return null;
}

const br = (d: string) => d.split("-").reverse().join("/");
/** "12/2026 · Mensal", "01/01/2026 a 31/12/2026 · Anual". */
export function rotuloPeriodo(e: EntregaPeriodo): string {
  const p = periodoDe(e);
  if (e.tipo_laudo === "Mensal" || !p) return `${e.referencia.split("-").reverse().join("/")} · ${e.tipo_laudo}`;
  return `${br(p.inicio)} a ${br(p.fim)} · ${e.tipo_laudo}`;
}

const mesmoPeriodo = (a: Periodo, b: Periodo) => a.inicio === b.inicio && a.fim === b.fim;
const sobrepoe = (a: Periodo, b: Periodo) => a.inicio <= b.fim && b.inicio <= a.fim;

/** Conflitos de uma nova entrega com as existentes (mesma distribuidora e tipo). */
export function conflitosPeriodo(nova: { distribuidora: string; tipo_laudo: string } & Periodo, existentes: EntregaPeriodo[]) {
  const mesmas = existentes.filter((e) => e.distribuidora === nova.distribuidora && e.tipo_laudo === nova.tipo_laudo);
  const comPeriodo = mesmas.map((e) => ({ e, p: periodoDe(e) })).filter((x): x is { e: EntregaPeriodo; p: Periodo } => !!x.p);
  return {
    duplicada: comPeriodo.filter((x) => mesmoPeriodo(x.p, nova)).map((x) => x.e),
    sobrepostas: comPeriodo.filter((x) => !mesmoPeriodo(x.p, nova) && sobrepoe(x.p, nova)).map((x) => x.e),
  };
}

/** Ids de entregas existentes duplicadas (mesma distribuidora, tipo e período), só para sinalizar. */
export function idsDuplicados(es: (EntregaPeriodo & { id: string })[]): Set<string> {
  const grupos = new Map<string, string[]>();
  for (const e of es) { const p = periodoDe(e); const k = `${e.distribuidora}\u001f${e.tipo_laudo}\u001f${p ? `${p.inicio}|${p.fim}` : e.referencia}`; grupos.set(k, [...(grupos.get(k) ?? []), e.id]); }
  return new Set([...grupos.values()].filter((g) => g.length > 1).flat());
}
