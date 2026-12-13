/** Apresentação do editor DE × PARA: blocos, filtros, rótulos e diferenças. Não altera o modelo de dados. */
import { descreverCalculo } from "./calculos-formatacao";
import { descreverRegra } from "./regras-campo";
import { temPreenchimento, type DominioCarregado, type ItemMapa } from "./formatacao";

export const BLOCOS = ["Identificação", "Classificação", "Material", "Valores", "Fornecedor", "Flags", "Outros"] as const;
export type Bloco = (typeof BLOCOS)[number] | "Campos";

const ehRoa = (codigos: string[]) => ["IDE_RO_ANALITICO", "CD_ODI", "VL_TOT", "DT_LCMTO"].every((c) => codigos.includes(c));

/** Bloco de um campo do ROA (por código); outras abas ficam num bloco único "Campos". */
export function blocoDoCampo(codigo: string, roa: boolean): Bloco {
  if (!roa) return "Campos";
  const c = codigo.toUpperCase();
  if (c.startsWith("FLG_")) return "Flags";
  if (c.startsWith("VL_")) return "Valores";
  if (/^(COD_ITEM|NR_TUC|NR_A\d|UNIDADE|QTD)/.test(c)) return "Material";
  if (/FORN|^TXT_NF|^NR_SERIENF|^TXT_ITEMNF|CNPJ|^NR_NF/.test(c)) return "Fornecedor";
  if (/^(IDE_|CD_ODI|CD_SUBODI|TXT_DOC|DT_|CD_PEDIDO)/.test(c)) return "Identificação";
  if (/^(CD_NG|CD_CA|CD_CLS|NATUREZA)|NATUREZA/.test(c)) return "Classificação";
  return "Outros";
}

export function agruparCampos<T extends { codigo: string }>(colunas: T[]): { bloco: Bloco; colunas: T[] }[] {
  const roa = ehRoa(colunas.map((c) => c.codigo));
  const ordem: Bloco[] = roa ? [...BLOCOS] : ["Campos"];
  return ordem.map((bloco) => ({ bloco, colunas: colunas.filter((c) => blocoDoCampo(c.codigo, roa) === bloco) })).filter((g) => g.colunas.length);
}

export type StatusCampo = "Pendente" | "Proposta IA" | "Proposta do perfil" | "Revisado" | "Configurado" | "Fonte ausente" | "Atenção";
export const FILTROS = ["Todos", "Pendentes", "Revisados", "Premissas", "Com alerta"] as const;
export type FiltroCampo = (typeof FILTROS)[number];

export function statusCampo(m: ItemMapa | undefined, ausentes: number): StatusCampo {
  if (m?.confianca === "media" && !temPreenchimento(m) && !m.propostaIA && !m.revisado && m.justificativa?.startsWith("Vínculo automático:")) return "Atenção";
  if (!m || !temPreenchimento(m)) return "Pendente";
  if (ausentes) return "Fonte ausente";
  if (m.propostaPerfil && !m.revisado) return "Proposta do perfil";
  if (m.propostaIA && !m.revisado) return "Proposta IA";
  return m.revisado ? "Revisado" : "Configurado";
}

/** A regra usa uma tabela de domínio com linhas "Premissa (validar)". */
export function usaPremissa(m: ItemMapa | undefined, dominios: DominioCarregado[]): boolean {
  const ids = (m?.regra?.passos ?? []).flatMap((p) => (p.tipo === "dominio" ? [p.tabelaId] : []));
  return ids.some((id) => dominios.find((d) => d.id === id)?.linhas.some((l) => l.status === "premissa"));
}

export function passaFiltro(f: FiltroCampo, m: ItemMapa | undefined, ausentes: number, dominios: DominioCarregado[]): boolean {
  const s = statusCampo(m, ausentes);
  if (f === "Pendentes") return !m || !temPreenchimento(m);
  if (f === "Revisados") return !!m?.revisado;
  if (f === "Premissas") return usaPremissa(m, dominios);
  if (f === "Com alerta") return s === "Fonte ausente" || s === "Proposta IA" || s === "Proposta do perfil" || s === "Atenção";
  return true;
}

export function buscaCampo(c: { codigo: string; nome: string }, termo: string): boolean {
  const t = termo.trim().toLowerCase();
  return !t || c.codigo.toLowerCase().includes(t) || c.nome.toLowerCase().includes(t);
}

const TIPOS_PASSO: Record<string, string> = { valor: "Direto", constante: "Constante", sequencia: "Sequência", condicional: "Condicional", coalesce: "Primeiro preenchido", regex: "Extração por padrão", dominio: "Tabela de domínio", sinal: "Sinal D/C", data: "Data", limpeza: "Limpeza", existencia: "Existência" };

export function tipoRegra(m: ItemMapa | undefined): string {
  if (m?.regra?.passos.length) { const t = TIPOS_PASSO[m.regra.passos[0]!.tipo] ?? "Regra"; return m.regra.passos.length > 1 ? `${t} +${m.regra.passos.length - 1}` : t; }
  if (m?.calculo) return "Cálculo";
  if (m?.origem) return "Direto";
  return "Pendente";
}

export function descreverItem(m: ItemMapa | undefined): string {
  if (m?.regra) return descreverRegra(m.regra);
  if (m?.calculo) return descreverCalculo(m.calculo);
  if (m?.origem) return `Copia ${m.origem.fonte} · ${m.origem.coluna}`;
  return "Sem regra: o campo fica vazio.";
}

/** Copia a regra de um campo para outro; a revisão e a proposta da IA não são copiadas. */
export function copiarRegra(de: ItemMapa, para: ItemMapa | undefined, codigo: string): ItemMapa {
  const { propostaIA: _p, propostaPerfil: _pp, confianca: _c, revisado: _r, ...fonte } = de;
  const out: ItemMapa = { ...fonte, codigo, justificativa: `Regra copiada de ${de.codigo}. ${para?.justificativa ?? ""}`.trim().slice(0, 1000), revisado: false };
  return out;
}

const estavel = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== undefined).sort(([a], [b]) => a.localeCompare(b))) : x));

export type DiferencaCampo = { codigo: string; mudou: string[]; antes: string; depois: string };

/** Diferenças por campo entre duas versões do mapa (só os campos alterados). */
export function diferencasMapa(antes: ItemMapa[], depois: ItemMapa[], codigos: string[]): DiferencaCampo[] {
  const vazio = (codigo: string): ItemMapa => ({ codigo, origem: null });
  return codigos.flatMap((codigo) => {
    const a = antes.find((m) => m.codigo === codigo) ?? vazio(codigo), d = depois.find((m) => m.codigo === codigo) ?? vazio(codigo);
    const mudou: string[] = [];
    if (estavel([a.origem ?? null, a.calculo ?? null, a.regra ?? null]) !== estavel([d.origem ?? null, d.calculo ?? null, d.regra ?? null])) mudou.push("Regra");
    if ((a.tipoSaida ?? "") !== (d.tipoSaida ?? "")) mudou.push("Tipo de saída");
    if ((a.justificativa ?? "") !== (d.justificativa ?? "")) mudou.push("Justificativa");
    if (!!a.revisado !== !!d.revisado) mudou.push("Revisado");
    return mudou.length ? [{ codigo, mudou, antes: descreverItem(a), depois: descreverItem(d) }] : [];
  });
}
