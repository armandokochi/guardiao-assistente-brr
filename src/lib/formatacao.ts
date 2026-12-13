import * as XLSX from "xlsx";
import { z } from "zod";
import { normalizarData, normalizarNumero, type Linha } from "./planilha";
import { calculoSchema, executarCalculo, somarRegistros, chaveCalculo, type Calculo } from "./calculos-formatacao";
import type { AbaLayout } from "./layout-aneel";
import { converterSaida, ehMonetario, arredondar2, tipoSaidaSchema, tipoSugerido } from "./tipos-saida";

/** Uma fonte = uma aba de um arquivo de extração. */
export type Fonte = { id: string; arquivo: string; aba: string; colunas: string[]; linhas: Linha[] };

export const origemSchema = z.object({ fonte: z.string().max(400), coluna: z.string().max(300) });
export const itemMapaSchema = z.object({
  codigo: z.string().max(120),
  origem: origemSchema.nullable(),
  justificativa: z.string().max(1000).optional(),
  calculo: calculoSchema.nullable().optional(),
  revisado: z.boolean().optional(),
  /** Tipo de saída escolhido para o campo; sem ele vale a sugestão do layout. */
  tipoSaida: tipoSaidaSchema.optional(),
});
export const ligacaoSchema = z.object({ fonte: z.string().max(400), chaveBase: z.string().max(300), chaveFonte: z.string().max(300) });
/** Filtro estruturado sobre a base (ex.: somente obras encerradas). Opcional: configurações antigas seguem válidas. */
export const filtroBaseSchema = z.object({ coluna: z.string().max(300), operador: z.enum(["igual", "diferente", "preenchido", "vazio"]), valor: z.string().max(300).optional() });
export type FiltroBase = z.infer<typeof filtroBaseSchema>;
export const juncaoSchema = z.object({ base: z.string().max(400), ligacoes: z.array(ligacaoSchema).max(50), agrupamento: z.array(z.string().max(300)).max(10).optional(), filtros: z.array(filtroBaseSchema).max(10).optional() });

/** Aplica os filtros estruturados (E lógico), comparando texto normalizado; nunca avalia código. */
export function filtrarBase(linhas: Linha[], filtros: FiltroBase[] = []): Linha[] {
  if (!filtros.length) return linhas;
  const norm = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim().toUpperCase());
  return linhas.filter((l) => filtros.every((f) => {
    const v = norm(l[f.coluna]);
    if (f.operador === "preenchido") return v !== "";
    if (f.operador === "vazio") return v === "";
    const alvos = (f.valor ?? "").split(";").map(norm).filter(Boolean);
    const igual = alvos.includes(v);
    return f.operador === "igual" ? igual : !igual;
  }));
}
export type ItemMapa = z.infer<typeof itemMapaSchema>;
export type Juncao = z.infer<typeof juncaoSchema>;

/** Complement by an explicit unique destination key; never replace approved values silently. */
export function complementarLinhas(anteriores: Linha[], novas: Linha[], chaves: string[]): Linha[] {
  if (!anteriores.length) return novas;
  if (!chaves.length) throw new Error("Selecione a chave Aneel para complementar esta aba sem perder dados aprovados.");
  const indexar = (linhas: Linha[]) => {
    const idx = new Map<string, Linha>();
    for (const l of linhas) {
      const valores = chaves.map((c) => l[c]);
      if (valores.some((v) => v == null || String(v).trim() === "")) throw new Error("Chave de complementação vazia. Revise as colunas escolhidas.");
      const k = JSON.stringify(valores.map((v) => String(v).trim().toUpperCase()));
      if (idx.has(k)) throw new Error("Chave de complementação duplicada. Escolha uma combinação única de colunas.");
      idx.set(k, { ...l });
    }
    return idx;
  };
  const out = indexar(anteriores);
  for (const [k, nova] of indexar(novas)) {
    const antiga = out.get(k);
    if (!antiga) { out.set(k, nova); continue; }
    for (const [coluna, valor] of Object.entries(nova)) {
      if (valor == null || String(valor).trim() === "") continue;
      const anterior = antiga[coluna];
      if (anterior != null && String(anterior).trim() !== "" && String(anterior) !== String(valor)) throw new Error(`Conflito em ${coluna} na chave ${k}: o valor aprovado foi preservado. Revise a extração antes de complementar.`);
      antiga[coluna] = valor;
    }
  }
  return [...out.values()];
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
    const linhas = XLSX.utils.sheet_to_json<Linha>(wb.Sheets[aba]!, { defval: null });
    const nomes = new Set<string>();
    for (const linha of linhas) for (const nome of Object.keys(linha)) nomes.add(nome);
    const colunas = [...nomes];
    return { id: idFonte(file.name, aba), arquivo: file.name, aba, colunas, linhas };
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

/** Origem direta: preserva o tipo original (texto, número, Date); só remove espaços nas pontas. */
function limpar(v: unknown) {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v.trim() === "" ? null : v.trim();
  return v;
}

/** Every input row participates in keyed indexes; ambiguous direct values stay blank with a warning. */
export function consolidar(fontes: Fonte[], juncao: Juncao, mapa: ItemMapa[], destino: AbaLayout) {
  const porId = new Map(fontes.map((f) => [f.id, f]));
  const base = porId.get(juncao.base);
  if (!base) throw new Error("Escolha a planilha base da junção.");
  const agrupamento = juncao.agrupamento ?? [];
  if (agrupamento.some((c) => !base.colunas.includes(c))) throw new Error("Agrupamento contém coluna ausente na base.");
  if ((juncao.filtros ?? []).some((f) => !base.colunas.includes(f.coluna))) throw new Error("Filtro contém coluna ausente na base.");
  const linhasBase = filtrarBase(base.linhas, juncao.filtros);
  const indices = new Map<string, { lig: Juncao["ligacoes"][number]; idx: Map<string, Linha[]> }>();
  for (const lig of juncao.ligacoes) {
    const f = porId.get(lig.fonte);
    if (!f || f.id === base.id) continue;
    const idx = new Map<string, Linha[]>();
    for (const l of f.linhas) { const k = chave(l[lig.chaveFonte]); if (k) { const grupo = idx.get(k); if (grupo) grupo.push(l); else idx.set(k, [l]); } }
    indices.set(f.id, { lig, idx });
  }
  const grupos = new Map<string, Linha[]>();
  if (agrupamento.length) for (const l of linhasBase) {
    const k = JSON.stringify(agrupamento.map((c) => chave(l[c])));
    const g = grupos.get(k); if (g) g.push(l); else grupos.set(k, [l]);
  }
  const entradas = agrupamento.length ? [...grupos.values()] : linhasBase.map((l) => [l]);
  const porCodigo = new Map(mapa.map((m) => [m.codigo, m]));
  const avisos = new Set<string>();
  const cache = new Map<string, number | string | null>();
  let semLigacao = 0;
  const linhas = entradas.map((grupo) => {
    const lb = grupo[0]!; const out: Linha = {}; let faltou = false;
    const registros = (fonte: string, total = false): Linha[] => {
      if (total) return porId.get(fonte)?.linhas ?? [];
      if (fonte === base.id) return grupo;
      const ix = indices.get(fonte);
      // A grouped base must have a single join key per group.
      const chaves = ix ? new Set(grupo.map((l) => chave(l[ix.lig.chaveBase]))) : new Set<string>();
      if (!ix || chaves.size !== 1) { faltou = true; return []; }
      const r = ix.idx.get(chave(lb[ix.lig.chaveBase])) ?? [];
      if (!r.length) faltou = true;
      return r;
    };
    const direto = (rs: Linha[], coluna: string): Linha[string] => {
      if (!rs.length) return null;
      const valores = rs.map((r) => limpar(r[coluna]));
      if (new Set(valores.map((v) => JSON.stringify(v))).size > 1) { avisos.add(`Valores diferentes em "${coluna}" para a mesma chave/grupo: campo deixado em branco. Use somatório ou revise a ligação.`); return null; }
      return valores[0] ?? null;
    };
    for (const c of destino.colunas) {
      const m = porCodigo.get(c.codigo);
      if (m?.calculo) {
        out[c.codigo] = executarCalculo(m.calculo, (o) => {
          const ix = indices.get(o.fonte);
          const chaveUnica = ix && new Set(grupo.map((l) => chave(l[ix.lig.chaveBase]))).size === 1;
          const cacheKey = o.escopo === "total" ? `${m.calculo!.operacao}:${JSON.stringify(o)}` : o.fonte !== base.id && ix && chaveUnica ? `${m.calculo!.operacao}:${JSON.stringify(o)}:${chave(lb[ix.lig.chaveBase])}` : null;
          if (cacheKey && cache.has(cacheKey)) return cache.get(cacheKey) ?? null;
          const rs = registros(o.fonte, o.escopo === "total").filter((r) => o.filtros.every((f) => chaveCalculo(r[f.coluna]) === chaveCalculo(f.valor)));
          const resultado = o.agregacao === "soma" ? somarRegistros(rs, o.coluna) : m.calculo!.operacao === "composicao" ? (() => { const v = direto(rs, o.coluna); return v == null ? null : normalizarData(v) ?? String(v); })() : normalizarNumero(direto(rs, o.coluna));
          if (cacheKey) cache.set(cacheKey, resultado);
          return resultado;
        });
        if (out[c.codigo] === null) avisos.add(`Cálculo de ${c.codigo} sem dados suficientes, com valor inválido ou divisão por zero: deixado em branco.`);
        else if (typeof out[c.codigo] === "number" && ehMonetario(c.codigo)) out[c.codigo] = arredondar2(out[c.codigo] as number);
      } else if (m?.origem) {
        const tipo = m.tipoSaida ?? tipoSugerido(c);
        const r = converterSaida(direto(registros(m.origem.fonte), m.origem.coluna), tipo, c.codigo);
        if (r.invalido) avisos.add(`Valor de ${c.codigo} incompatível com o tipo de saída "${tipo}": deixado em branco.`);
        out[c.codigo] = r.valor;
      }
      else out[c.codigo] = null;
    }
    if (faltou) semLigacao++;
    return out;
  });
  return { linhas, semLigacao, avisos: [...avisos], filtradas: base.linhas.length - linhasBase.length };
}

/** Remove do mapeamento sugerido origens que não existem nas fontes enviadas. */
export function validarMapa(mapa: ItemMapa[], fontes: Fonte[], destino: AbaLayout): ItemMapa[] {
  const cols = new Map(fontes.map((f) => [f.id, new Set(f.colunas)]));
  const sugerido = new Map(mapa.map((m) => [m.codigo, m]));
  return destino.colunas.map((c) => {
    const m = sugerido.get(c.codigo);
    const ok = m?.origem && cols.get(m.origem.fonte)?.has(m.origem.coluna);
    const calculo = m?.calculo && calculoValido(m.calculo, fontes) ? m.calculo : null;
    const invalidado = !!((m?.origem && !ok) || (m?.calculo && !calculo));
    return { codigo: c.codigo, origem: calculo ? null : ok ? m!.origem : null,
      justificativa: invalidado ? `Pendente: origem ou cálculo não disponível nas extrações atuais. ${m?.justificativa ?? ""}` : m?.justificativa ?? "Pendente: sem informação suficiente para preencher.",
      ...(m?.calculo ? { calculo } : {}), ...(m?.revisado !== undefined ? { revisado: invalidado ? false : m.revisado } : {}) };
  });
}

export function calculoValido(calculo: Calculo, fontes: Pick<Fonte, "id" | "colunas">[]): boolean {
  return calculo.operandos.every((o) => "constante" in o || fontes.some((f) => f.id === o.fonte && f.colunas.includes(o.coluna) && o.filtros.every((x) => f.colunas.includes(x.coluna))));
}
export const temPreenchimento = (m: ItemMapa) => !!(m.origem || m.calculo);

/** Reaproveita um mapeamento aprovado antes, trocando o nome do arquivo pelo atual quando a aba e a coluna existem. */
export function reaproveitarMapa(anterior: ItemMapa[], fontes: Fonte[], destino: AbaLayout): ItemMapa[] {
  const ajustado = anterior.map((m) => {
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
  return { juncao: ajustarJuncao(anterior.juncao, fontes), mapa: reaproveitarMapa(anterior.mapa, fontes, destino) };
}

export function baixarAneel(destino: AbaLayout, linhas: Linha[], nome: string) {
  const aoa: unknown[][] = [[destino.titulo], [], destino.colunas.map((c) => c.nome), destino.colunas.map((c) => c.codigo)];
  for (const l of linhas) aoa.push(destino.colunas.map((c) => l[c.codigo] ?? null));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), destino.aba.slice(0, 31));
  XLSX.writeFile(wb, nome);
}

/** Mantém só ligações válidas para as planilhas carregadas. */
export function ajustarJuncao(j: Juncao, fontes: Fonte[]): Juncao {
  if (!j.base) return { base: "", ligacoes: [], ...(j.agrupamento ? { agrupamento: j.agrupamento } : {}), ...(j.filtros ? { filtros: j.filtros } : {}) };
  const porId = new Map(fontes.map((f) => [f.id, f]));
  const baseId = porId.has(j.base) ? j.base : fontes.find((f) => f.aba === j.base.split(" › ").pop())?.id ?? fontes[0]?.id ?? "";
  const base = porId.get(baseId);
  const ligacoes = j.ligacoes.flatMap((l) => {
    const f = porId.get(l.fonte) ?? fontes.find((x) => x.aba === l.fonte.split(" › ").pop());
    return f && f.id !== baseId && base?.colunas.includes(l.chaveBase) && f.colunas.includes(l.chaveFonte) ? [{ ...l, fonte: f.id }] : [];
  });
  return { base: baseId, ligacoes, ...(j.agrupamento ? { agrupamento: j.agrupamento.filter((c) => base?.colunas.includes(c)) } : {}), ...(j.filtros ? { filtros: j.filtros.filter((f) => base?.colunas.includes(f.coluna)) } : {}) };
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
