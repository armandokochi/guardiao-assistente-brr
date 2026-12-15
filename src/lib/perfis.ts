import { z } from "zod";
import { colunaDerivadaSchema, filtroBaseSchema, itemMapaSchema, ligacaoSchema, paresLigacao, type Fonte, type ItemMapa, type Juncao } from "./formatacao";
import { CAMPO_ANEEL, referenciasRegra, remapearRegra, type Regra } from "./regras-campo";
import type { AbaLayout } from "./layout-aneel";
import type { ValidacaoSemValorPerfil, ValidacaoTiposPerfil } from "./perfis-ativacao";
import { indicacaoSemValorRoa } from "./sem-valor-roa";

/** Papel de cada arquivo no perfil. */
export const PAPEIS = ["base", "cadastro", "conciliacao", "existencia", "ignorado"] as const;
export type Papel = (typeof PAPEIS)[number];
export const ROTULOS_PAPEL: Record<Papel, string> = { base: "Base", cadastro: "Cadastro", conciliacao: "Conciliação", existencia: "Existência", ignorado: "Ignorado" };

export const arquivoPerfilSchema = z.object({
  /** Identificador lógico usado nas regras do perfil (no lugar do nome real do arquivo). */
  chave: z.string().min(1).max(80),
  /** Padrão de nome: o nome do arquivo (sem extensão) deve ser este texto, opcionalmente com sufixo de cópia ("-2", " (1)"). */
  padraoNome: z.string().min(1).max(120),
  papel: z.enum(PAPEIS),
  colunas: z.array(z.string().max(300)).max(200),
  obrigatorio: z.boolean(),
  observacao: z.string().max(300).optional(),
});
export type ArquivoPerfil = z.infer<typeof arquivoPerfilSchema>;
export const juncaoPerfilSchema = z.object({ base: z.string().max(80), ligacoes: z.array(ligacaoSchema).max(50), filtros: z.array(filtroBaseSchema).max(10).optional(), derivadas: z.array(colunaDerivadaSchema).max(20).optional() });
export const definicaoPerfilSchema = z.object({
  layoutNome: z.string().max(200),
  aba: z.string().min(1).max(120),
  arquivos: z.array(arquivoPerfilSchema).min(1).max(30),
  juncao: juncaoPerfilSchema,
  campos: z.array(itemMapaSchema).max(400),
  dominios: z.array(z.string().max(120)).max(30),
  sinonimos: z.record(z.string().max(120), z.array(z.string().max(120)).max(20)),
});
export type DefinicaoPerfil = z.infer<typeof definicaoPerfilSchema>;
export type Perfil = { id: string; nome: string; aba: string; layoutNome: string; versao: number; definicao: DefinicaoPerfil; atualizadoPor: string; motivo: string; updatedAt: string };
export const salvarPerfilSchema = z.object({ id: z.string().uuid().optional(), nome: z.string().trim().min(1).max(120), versaoAnterior: z.number().int().min(0), motivo: z.string().trim().min(3, "Informe o motivo da versão.").max(1000), definicao: definicaoPerfilSchema });

/** Resultado de testes de uma definição exata; não é uma aprovação de ativação. */
const valorComparacaoT10Schema = z.union([z.string(), z.number(), z.null(), z.array(z.string())]);
const campoT10Schema = z.object({ campo: z.string(), statusAntes: z.enum(["OK", "PARCIAL", "FALHA"]), statusDepois: z.enum(["OK", "PARCIAL", "FALHA"]), comparacoes: z.array(z.object({ caso: z.string(), antes: valorComparacaoT10Schema, depois: valorComparacaoT10Schema, esperado: valorComparacaoT10Schema, statusAntes: z.enum(["OK", "PARCIAL", "FALHA"]), statusDepois: z.enum(["OK", "PARCIAL", "FALHA"]) })) });
export const validacaoT10Schema = z.object({
  data: z.string(), origemHash: z.string(), t10Hash: z.string(), suite: z.string(), suiteVerde: z.boolean(),
  gabaritos: z.array(z.object({ perfil: z.string(), percentual: z.number(), relido: z.number(), linhas: z.number() })),
  campos: z.array(campoT10Schema), camposContratoLocal: z.array(campoT10Schema).optional(),
  dependencias: z.array(z.string()), remocoes: z.array(z.object({ natureza: z.string(), linhas: z.number(), valor: z.number() })),
});
export type ValidacaoT10 = z.infer<typeof validacaoT10Schema>;
/** T13 evidence is distinct from immutable T10 validation and never authorizes activation. */
export const validacaoT13Schema = validacaoT10Schema.omit({ t10Hash: true }).extend({ tipo: z.literal("T13"), destinoHash: z.string(), celulas: z.array(z.object({ perfil: z.string(), campo: z.string(), texto: z.number(), numero: z.number(), vazio: z.number(), amostras: z.string() })).optional() });
export type ValidacaoT13 = z.infer<typeof validacaoT13Schema>;
export type VersaoPerfil = { versao: number; criadoPor: string; motivo: string; criadoEm: string; definicao: DefinicaoPerfil; estado: string; origemVersao: number | null; validacao: ValidacaoT10 | null; validacaoT13?: ValidacaoT13; validacaoTipos?: ValidacaoTiposPerfil; validacaoSemValor?: ValidacaoSemValorPerfil };
export const criarT10Schema = z.object({ perfilId: z.string().uuid(), versaoAnterior: z.number().int().positive() });
export const selecionarT10Schema = criarT10Schema.extend({ destino: z.number().int().positive(), confirmado: z.literal(true), retorno: z.boolean() });

export function ativacaoT10Permitida(ativa: number, versao: Pick<VersaoPerfil, "estado" | "origemVersao" | "validacao">): boolean {
  return ["rascunho_t10", "aprovada_t10"].includes(versao.estado) && versao.origemVersao === ativa && !!versao.validacao?.suiteVerde && versao.validacao.gabaritos.length >= 2 && versao.validacao.gabaritos.every(g => g.percentual === 100 && g.relido === 100);
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Compara códigos de campo sem espaços e sem caixa ("Codigo da Natureza" = "CodigodaNatureza"). */
export const codigoNorm = (c: string) => semAcento(c).replace(/\s+/g, "");
/** Nome do arquivo combina com o padrão (prefixo separado e números de cópia/partes, sem texto livre). */
export function nomeCombina(arquivo: string, padrao: string): boolean {
  const nome = semAcento(arquivo).replace(/\.[a-z0-9]{2,5}$/, "");
  return new RegExp(`(^|[^a-z0-9])${escapar(semAcento(padrao))}([-_ ]\\(?\\d+\\)?(?:\\s+e\\s+\\(?\\d+\\)?)*|\\s?\\(\\d+\\))?$`).test(nome);
}

export type ArquivoReconhecido = { chave: string; papel: Papel; padraoNome: string; obrigatorio: boolean; fonte: string | null; arquivo: string | null; faltam: string[]; vazio: boolean };
export type Reconhecimento = { arquivos: ArquivoReconhecido[]; reconhecido: boolean; faltas: string[] };

/** Compara as extrações lidas com a assinatura do perfil. Arquivos vazios só contam para papéis ignorados. */
export function reconhecer(d: DefinicaoPerfil, fontes: Pick<Fonte, "id" | "arquivo" | "colunas">[], vazios: string[] = []): Reconhecimento {
  const usadas = new Set<string>(); const faltas: string[] = [];
  const arquivos = d.arquivos.map((a): ArquivoReconhecido => {
    const candidatas = fontes.filter((f) => !usadas.has(f.id) && nomeCombina(f.arquivo, a.padraoNome));
    const f = candidatas.sort((x, y) => a.colunas.filter((c) => !y.colunas.includes(c)).length - a.colunas.filter((c) => !x.colunas.includes(c)).length)[0];
    if (f) { usadas.add(f.id); const faltam = a.colunas.filter((c) => !f.colunas.includes(c)); faltam.forEach((c) => faltas.push(`falta a coluna ${c} no arquivo ${f.arquivo}`)); return { chave: a.chave, papel: a.papel, padraoNome: a.padraoNome, obrigatorio: a.obrigatorio, fonte: f.id, arquivo: f.arquivo, faltam, vazio: false }; }
    const vazio = vazios.find((n) => nomeCombina(n, a.padraoNome)) ?? null;
    if (!vazio && a.obrigatorio) faltas.push(`falta o arquivo ${a.padraoNome} (${ROTULOS_PAPEL[a.papel].toLowerCase()})`);
    if (vazio && a.papel !== "ignorado") faltas.push(`o arquivo ${vazio} está vazio`);
    return { chave: a.chave, papel: a.papel, padraoNome: a.padraoNome, obrigatorio: a.obrigatorio, fonte: null, arquivo: vazio, faltam: [], vazio: !!vazio };
  });
  const base = arquivos.find((a) => a.papel === "base");
  return { arquivos, faltas, reconhecido: !!base?.fonte && arquivos.every((a) => !a.obrigatorio || (a.fonte && !a.faltam.length)) };
}

export type DominioRef = { id: string; nome: string };
export type AplicacaoPerfil = { juncao: Juncao; mapa: ItemMapa[]; configurados: number; total: number; faltas: string[]; base: string };

function trocarDominios(regra: Regra, dominios: DominioRef[], faltas: Set<string>): Regra | null {
  let ok = true;
  const passos = regra.passos.map((p) => {
    if (p.tipo !== "dominio") return p;
    const t = dominios.find((d) => d.nome === p.tabelaNome);
    if (!t) { faltas.add(`falta a tabela de domínio ${p.tabelaNome}`); ok = false; return p; }
    return { ...p, tabelaId: t.id };
  });
  return ok ? { ...regra, passos } : null;
}

/**
 * Aplica o perfil às extrações reconhecidas: base, ligações, filtros e regras.
 * Campos ficam "Proposta do perfil" (nunca revisados); o que não puder ser aplicado fica pendente e listado.
 */
export function aplicarPerfil(nomePerfil: string, d: DefinicaoPerfil, rec: Reconhecimento, fontes: Pick<Fonte, "id" | "arquivo" | "colunas">[], destino: AbaLayout, dominios: DominioRef[]): AplicacaoPerfil {
  const faltas = new Set(rec.faltas);
  const idDe = new Map(rec.arquivos.flatMap((a) => (a.fonte ? [[a.chave, a.fonte] as const] : [])));
  const nomeArquivo = (chave: string) => rec.arquivos.find((a) => a.chave === chave)?.arquivo ?? d.arquivos.find((a) => a.chave === chave)?.padraoNome ?? chave;
  const derivadas = (d.juncao.derivadas ?? []).flatMap((x) => {
    const id = idDe.get(x.fonte); if (!id) return [];
    const cols = fontes.find((f) => f.id === id)?.colunas ?? [];
    const faltam = x.partes.flatMap((p) => ("coluna" in p && !cols.includes(p.coluna) ? [p.coluna] : []));
    if (faltam.length) { faltam.forEach((c) => faltas.add(`falta a coluna ${c} no arquivo ${nomeArquivo(x.fonte)}`)); return []; }
    return [{ ...x, fonte: id }];
  });
  const colunasDe = (id: string) => [...(fontes.find((f) => f.id === id)?.colunas ?? []), ...derivadas.filter((x) => x.fonte === id).map((x) => x.nome)];
  const baseId = idDe.get(d.juncao.base) ?? "";
  const ligacoes = d.juncao.ligacoes.flatMap((l) => {
    const id = idDe.get(l.fonte); if (!id || !baseId) return [];
    const pares = paresLigacao(l); const cb = colunasDe(baseId), cf = colunasDe(id);
    const faltam = pares.flatMap(([b, f]) => [...(cb.includes(b) ? [] : [`falta a coluna ${b} no arquivo ${nomeArquivo(d.juncao.base)}`]), ...(cf.includes(f) ? [] : [`falta a coluna ${f} no arquivo ${nomeArquivo(l.fonte)}`])]);
    if (faltam.length) { faltam.forEach((m) => faltas.add(m)); return []; }
    return [{ ...l, fonte: id }];
  });
  const filtros = (d.juncao.filtros ?? []).filter((f) => { const ok = !!baseId && colunasDe(baseId).includes(f.coluna); if (!ok) faltas.add(`falta a coluna ${f.coluna} no arquivo ${nomeArquivo(d.juncao.base)} (filtro de linhas)`); return ok; });
  const juncao: Juncao = { base: baseId, ligacoes, ...(filtros.length ? { filtros } : {}), ...(derivadas.length ? { derivadas } : {}) };
  let configurados = 0;
  const mapa = destino.colunas.map((c): ItemMapa => {
    const p = d.campos.find((x) => codigoNorm(x.codigo) === codigoNorm(c.codigo));
    if (!p) return { codigo: c.codigo, origem: null, justificativa: `Pendente: o perfil ${nomePerfil} não define este campo.` };
    const faltasCampo: string[] = [];
    const trocar = (r: { fonte: string; coluna: string }) => { const id = idDe.get(r.fonte); if (!id) { faltasCampo.push(`falta o arquivo ${nomeArquivo(r.fonte)}`); return r.fonte; } if (!colunasDe(id).includes(r.coluna)) faltasCampo.push(`falta a coluna ${r.coluna} no arquivo ${nomeArquivo(r.fonte)}`); return id; };
    let regra = p.regra ? remapearRegra(p.regra, trocar) : undefined;
    if (regra) {
      referenciasRegra(regra).filter((r) => r.fonte === CAMPO_ANEEL && !destino.colunas.some((x) => codigoNorm(x.codigo) === codigoNorm(r.coluna))).forEach((r) => faltasCampo.push(`falta o campo ${r.coluna} no layout`));
      regra = trocarDominios(regra, dominios, faltas) ?? undefined;
      if (!regra) faltasCampo.push("tabela de domínio ausente");
    }
    const origem = p.origem ? { fonte: trocar(p.origem), coluna: p.origem.coluna } : null;
    if (faltasCampo.length) { faltasCampo.forEach((m) => faltas.add(`${c.codigo}: ${m}`)); return { codigo: c.codigo, origem: null, justificativa: `Pendente (perfil ${nomePerfil}): ${faltasCampo.join("; ")}.` }; }
    configurados++;
    return { codigo: c.codigo, origem: regra ? null : origem, ...(regra ? { regra } : {}), ...(p.tipoSaida ? { tipoSaida: p.tipoSaida } : {}), ...(p.semValorSaida ? { semValorSaida: p.semValorSaida } : {}), propostaPerfil: true, revisado: false, justificativa: `Proposta do perfil ${nomePerfil}${p.justificativa ? `: ${p.justificativa}` : ""}`.slice(0, 1000) };
  });
  return { juncao, mapa: mapa.map(m => { const semValorPrevia = indicacaoSemValorRoa(nomePerfil, destino.aba, m.codigo); return semValorPrevia ? { ...m, semValorPrevia } : m; }), configurados, total: destino.colunas.length, faltas: [...faltas], base: baseId };
}

const ehCampo = (fonte: string) => fonte === CAMPO_ANEEL;
/** Monta um perfil a partir da configuração atual (fontes trocadas por identificadores lógicos). */
export function perfilDaConfiguracao(layoutNome: string, aba: string, fontes: Pick<Fonte, "id" | "arquivo" | "colunas">[], juncao: Juncao, mapa: ItemMapa[], dominios: DominioRef[], sinonimos: DefinicaoPerfil["sinonimos"] = {}): DefinicaoPerfil {
  const chaveDe = new Map<string, string>();
  const chave = (id: string) => { let k = chaveDe.get(id); if (!k) { const f = fontes.find((x) => x.id === id); const base = semAcento(f?.arquivo ?? id).replace(/\.[a-z0-9]{2,5}$/, "").replace(/\s?\(\d+\)$/, "") || id; k = base; let n = 2; while ([...chaveDe.values()].includes(k)) k = `${base}-${n++}`; chaveDe.set(id, k); } return k; };
  const usadas = new Map<string, Set<string>>(); const existencias = new Set<string>();
  const usar = (id: string, c: string) => { if (ehCampo(id)) return; const s = usadas.get(id) ?? new Set(); s.add(c); usadas.set(id, s); };
  for (const m of mapa) {
    if (m.regra) { referenciasRegra(m.regra).forEach((r) => usar(r.fonte, r.coluna)); m.regra.passos.forEach((p) => { if (p.tipo === "existencia") existencias.add(p.em.fonte); }); }
    else if (m.origem) usar(m.origem.fonte, m.origem.coluna);
  }
  juncao.ligacoes.forEach((l) => paresLigacao(l).forEach(([b, f]) => { usar(juncao.base, b); usar(l.fonte, f); }));
  (juncao.filtros ?? []).forEach((f) => usar(juncao.base, f.coluna));
  (juncao.derivadas ?? []).forEach((d) => d.partes.forEach((p) => { if ("coluna" in p) usar(d.fonte, p.coluna); }));
  const nomesDerivadas = new Set((juncao.derivadas ?? []).map((d) => `${d.fonte}\0${d.nome}`));
  const arquivos = fontes.map((f): ArquivoPerfil => ({ chave: chave(f.id), padraoNome: chave(f.id), papel: f.id === juncao.base ? "base" : existencias.has(f.id) ? "existencia" : usadas.has(f.id) || juncao.ligacoes.some((l) => l.fonte === f.id) ? "cadastro" : "ignorado", colunas: [...(usadas.get(f.id) ?? [])].filter((c) => !nomesDerivadas.has(`${f.id}\0${c}`) && f.colunas.includes(c)), obrigatorio: f.id === juncao.base || usadas.has(f.id) }));
  const troca = (r: { fonte: string }) => chave(r.fonte);
  const campos = mapa.filter((m) => m.regra || m.origem || m.tipoSaida).map((m) => {
    const { propostaIA: _a, propostaPerfil: _b, confianca: _c, revisado: _d, calculo: _e, semValorPrevia: _p, ...resto } = m;
    return { ...resto, origem: m.origem ? { ...m.origem, fonte: chave(m.origem.fonte) } : null, ...(m.regra ? { regra: remapearRegra(m.regra, troca) } : {}) };
  });
  const nomesDominio = [...new Set(mapa.flatMap((m) => m.regra?.passos.flatMap((p) => (p.tipo === "dominio" ? [dominios.find((d) => d.id === p.tabelaId)?.nome ?? p.tabelaNome] : [])) ?? []))];
  return { layoutNome, aba, arquivos, juncao: { base: juncao.base ? chave(juncao.base) : "", ligacoes: juncao.ligacoes.map((l) => ({ ...l, fonte: chave(l.fonte) })), ...(juncao.filtros?.length ? { filtros: juncao.filtros } : {}), ...(juncao.derivadas?.length ? { derivadas: juncao.derivadas.map((x) => ({ ...x, fonte: chave(x.fonte) })) } : {}) }, campos, dominios: nomesDominio, sinonimos };
}

export type DiferencaPerfil = { area: "Arquivo" | "Junção" | "Campo" | "Tabelas" | "Sinônimos"; item: string; antes: string; depois: string };
/** Diferenças entre duas versões de perfil (o que mudou, item a item). */
export function compararPerfis(a: DefinicaoPerfil, b: DefinicaoPerfil): DiferencaPerfil[] {
  const out: DiferencaPerfil[] = []; const j = (v: unknown) => (v === undefined ? "—" : JSON.stringify(v));
  const porChave = <T,>(xs: T[], k: (x: T) => string) => new Map(xs.map((x) => [k(x), x]));
  const cmp = (area: DiferencaPerfil["area"], x: Map<string, unknown>, y: Map<string, unknown>) => { for (const k of new Set([...x.keys(), ...y.keys()])) if (j(x.get(k)) !== j(y.get(k))) out.push({ area, item: k, antes: j(x.get(k)), depois: j(y.get(k)) }); };
  cmp("Arquivo", porChave(a.arquivos, (x) => x.chave), porChave(b.arquivos, (x) => x.chave));
  cmp("Junção", new Map(Object.entries(a.juncao)), new Map(Object.entries(b.juncao)));
  cmp("Campo", porChave(a.campos, (x) => x.codigo), porChave(b.campos, (x) => x.codigo));
  if (j([...a.dominios].sort()) !== j([...b.dominios].sort())) out.push({ area: "Tabelas", item: "Tabelas de domínio", antes: a.dominios.join(", "), depois: b.dominios.join(", ") });
  cmp("Sinônimos", new Map(Object.entries(a.sinonimos)), new Map(Object.entries(b.sinonimos)));
  return out;
}
