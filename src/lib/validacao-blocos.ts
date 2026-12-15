import { consolidar, type Fonte } from "./formatacao";
import type { Linha } from "./planilha";
import { verificarChavesLigacoes } from "./auto-vinculo";
import { colunasUsadasPorArquivo, criticasRoa, type FonteAuxiliar, type OpcoesCriticasRoa } from "./criticas-roa";
import { colunasReferenciadas } from "./lote-partes";

/**
 * Núcleo das críticas do Passo 5, sem Worker: usado pela página (botão explícito) e pelo worker.
 * Os mesmos motores da prévia (`consolidar`, `verificarChavesLigacoes`, `criticasRoa`); nada é aprovado nem salvo.
 */
export type EntradaValidacao = {
  fontes: Parameters<typeof consolidar>[0];
  juncao: Parameters<typeof consolidar>[1];
  mapa: Parameters<typeof consolidar>[2];
  destino: Parameters<typeof consolidar>[3];
  dominios: NonNullable<Parameters<typeof consolidar>[4]>["dominios"];
  roa: boolean;
  opcoes: OpcoesCriticasRoa;
};

export const ETAPA_PREPARAR = "Preparando os dados para validação…";
export const ETAPA_CRITICAR = "Executando críticas sobre todas as linhas…";

export function prepararSaida(e: Pick<EntradaValidacao, "fontes" | "juncao" | "mapa" | "destino" | "dominios">) {
  const { rastros: _, ...r } = consolidar(e.fontes, e.juncao, e.mapa, e.destino, { dominios: e.dominios ?? [] });
  return { ...r, chavesLigacao: verificarChavesLigacoes(e.fontes, e.juncao) };
}
type Saida = ReturnType<typeof prepararSaida>;

/** `arquivos`: nomes dos arquivos das fontes, calculados antes de liberar as linhas. */
export function criticarSaida(e: Omit<EntradaValidacao, "fontes">, arquivos: string[], saida: Saida) {
  return e.roa ? criticasRoa(saida.linhas, e.destino.colunas.map(c => c.codigo), {
    ...e.opcoes,
    ...(e.opcoes.arquivosRecebidos ? { arquivosEsperados: colunasUsadasPorArquivo(arquivos, e.juncao, e.mapa) } : {}),
  }) : null;
}
const arquivosDe = (fontes: { arquivo: string }[]) => [...new Set(fontes.map(f => f.arquivo))];

/** Mesmos motores da prévia e críticas, sem política visual N/A nem gravação. */
export function calcularValidacao(e: EntradaValidacao, progresso: (etapa: string) => void = () => {}) {
  progresso(ETAPA_PREPARAR);
  const saida = prepararSaida(e);
  progresso(ETAPA_CRITICAR);
  return { saida, resultado: criticarSaida(e, arquivosDe(e.fontes), saida) };
}
export type SaidaValidacao = ReturnType<typeof calcularValidacao>;

// ---------- Transporte em blocos ----------

/** Linhas por mensagem entre a página e o segundo plano (ida e volta). */
export const BLOCO_LINHAS = 20_000;
export const MENSAGEM_SEM_MEMORIA = "Faltou memória no navegador para executar as críticas em segundo plano.";

export class ErroValidacao extends Error {
  /** `paginaArriscada`: pela estimativa, executar nesta página também pode esgotar a memória e fechar a aba. */
  constructor(mensagem: string, readonly memoria: boolean, readonly paginaArriscada = false) { super(mensagem); this.name = "ErroValidacao"; }
}
/** Falhas de cópia/alocação do navegador (inclui "Data cannot be cloned, out of memory"). */
export function ehErroMemoria(erro: unknown): boolean {
  if (erro instanceof RangeError) return true;
  const texto = erro instanceof Error || (erro && typeof erro === "object" && "message" in erro) ? String((erro as { message: unknown }).message) : String(erro ?? "");
  return /out of memory|memória|allocation|Invalid (string|array|typed array) length|cannot be cloned/i.test(texto);
}

const AUXILIARES = ["movimento", "origem65", "materiais"] as const;
type Auxiliar = typeof AUXILIARES[number];
type Tabela = Fonte | FonteAuxiliar;
export type MetaTabela = { papel: { fonte: number } | { opcao: Auxiliar }; dados: Record<string, unknown>; total: number; excel: boolean };
export type InicioValidacao = Omit<EntradaValidacao, "fontes" | "opcoes"> & { opcoes: Omit<OpcoesCriticasRoa, Auxiliar>; tabelas: MetaTabela[]; movimentoDaFonte?: number; bloco: number };
export type ParaWorker =
  | { tipo: "inicio"; inicio: InicioValidacao }
  | { tipo: "bloco"; tabela: number; linhas: Linha[]; excel?: number[]; linhasXlsx?: (number | null)[] }
  | { tipo: "fim" }
  | { tipo: "recebido" };
export type DoWorker =
  | { tipo: "recebido" }
  | { tipo: "progresso"; etapa: string }
  | { tipo: "bloco"; parte: "saida" | "resultado"; campo: string; itens: unknown[]; feitos: number; total: number }
  | { tipo: "concluido"; saida: Record<string, unknown>; resultado: Record<string, unknown> | null; totais: { saida: Record<string, number>; resultado: Record<string, number> } }
  | { tipo: "erro"; mensagem: string; memoria: boolean };

/** Colunas que junção, mapa e referências das críticas citam; as demais não viajam para o segundo plano. */
export function colunasDaValidacao(e: Pick<EntradaValidacao, "juncao" | "mapa" | "opcoes">): Set<string> {
  const { referenciasMovimento, colunaComplemento, colunaMaterial, colunas65 } = e.opcoes;
  return colunasReferenciadas(e.juncao, e.mapa, { referenciasMovimento, colunaComplemento, colunaMaterial, colunas65 });
}

export type TabelaEnvio = { meta: MetaTabela; origem: Tabela; colunas: string[] | null };
/**
 * Fontes e movimento seguem só com as colunas usadas; origem-65 e materiais seguem inteiros (as críticas leem
 * seus cabeçalhos). O movimento que é a própria fonte não viaja duas vezes.
 */
export function montarTabelas(e: EntradaValidacao, manter: Set<string>): { tabelas: TabelaEnvio[]; movimentoDaFonte?: number } {
  const tabelas: TabelaEnvio[] = [];
  const adicionar = (t: Tabela, papel: MetaTabela["papel"], podar: boolean) => {
    const { linhas, ...resto } = t; const { linhasExcel, ...dados } = resto as Omit<Fonte, "linhas">;
    const usadas = podar ? t.colunas.filter(c => manter.has(c)) : t.colunas;
    const colunas = podar && usadas.length !== t.colunas.length ? usadas : null;
    tabelas.push({ meta: { papel, dados: { ...dados, colunas: colunas ?? t.colunas }, total: linhas.length, excel: Array.isArray(linhasExcel) }, origem: t, colunas });
  };
  e.fontes.forEach((f, i) => adicionar(f, { fonte: i }, true));
  const indiceMov = e.opcoes.movimento ? e.fontes.findIndex(f => f === e.opcoes.movimento) : -1;
  for (const campo of AUXILIARES) {
    const t = e.opcoes[campo];
    if (!t || (campo === "movimento" && indiceMov >= 0)) continue;
    adicionar(t, { opcao: campo }, campo === "movimento");
  }
  return { tabelas, ...(indiceMov >= 0 ? { movimentoDaFonte: indiceMov } : {}) };
}

const linhaXlsx = (l: Linha) => { const n = (l as Linha & { __rowNum__?: unknown }).__rowNum__; return typeof n === "number" ? n : null; };
/** Um bloco já podado, pronto para a cópia; a linha original da planilha (`__rowNum__`, não enumerável) segue à parte. */
export function blocoDaTabela(t: TabelaEnvio, indice: number, ini: number, tamanho: number): Extract<ParaWorker, { tipo: "bloco" }> {
  const fim = Math.min(ini + tamanho, t.origem.linhas.length);
  const linhas: Linha[] = new Array(fim - ini);
  const xlsx: (number | null)[] = new Array(fim - ini);
  let temXlsx = false;
  for (let k = ini; k < fim; k++) {
    const l = t.origem.linhas[k]!;
    const n = linhaXlsx(l); xlsx[k - ini] = n; if (n !== null) temXlsx = true;
    linhas[k - ini] = t.colunas ? Object.fromEntries(t.colunas.filter(c => c in l).map(c => [c, l[c]])) as Linha : l;
  }
  const excel = (t.origem as Fonte).linhasExcel;
  return { tipo: "bloco", tabela: indice, linhas, ...(excel ? { excel: excel.slice(ini, fim) } : {}), ...(temXlsx ? { linhasXlsx: xlsx } : {}) };
}

/** Reaproveita textos repetidos por coluna (a cópia entre página e worker duplica cada texto). */
export function criarInternador(limitePorColuna = 50_000) {
  const mapas = new Map<string, Map<string, string> | null>();
  return (l: Record<string, unknown>) => {
    for (const k in l) {
      const v = l[k]; if (typeof v !== "string") continue;
      let m = mapas.get(k);
      if (m === null) continue;
      if (!m) { m = new Map(); mapas.set(k, m); }
      const igual = m.get(v);
      if (igual !== undefined) l[k] = igual;
      else if (m.size >= limitePorColuna) mapas.set(k, null);
      else m.set(v, v);
    }
    return l;
  };
}

/** Lado do segundo plano: recebe blocos, calcula com o núcleo único e devolve tudo em blocos, um por vez. */
export function criarReceptorValidacao(enviar: (m: DoWorker) => void) {
  let inicio: InicioValidacao | null = null;
  let tabelas: { dados: Record<string, unknown>; linhas: Linha[]; excel: number[] | null; internar: ReturnType<typeof criarInternador> }[] = [];
  let aguardando: (() => void) | null = null;
  let falhou = false;
  const falhar = (erro: unknown) => {
    if (falhou) return; falhou = true; tabelas = []; inicio = null;
    enviar({ tipo: "erro", memoria: ehErroMemoria(erro), mensagem: ehErroMemoria(erro) ? MENSAGEM_SEM_MEMORIA : erro instanceof Error ? erro.message : "Não foi possível validar os dados. Os arquivos e configurações foram preservados." });
  };
  const recebido = () => new Promise<void>(r => { aguardando = r; });
  async function devolver(parte: "saida" | "resultado", obj: Record<string, unknown>, bloco: number) {
    const resto: Record<string, unknown> = {}, totais: Record<string, number> = {};
    for (const [campo, valor] of Object.entries(obj)) {
      if (!Array.isArray(valor)) { resto[campo] = valor; continue; }
      totais[campo] = valor.length;
      for (let ini = 0; ini < valor.length; ini += bloco) {
        const itens = valor.slice(ini, ini + bloco);
        for (let k = ini; k < ini + itens.length; k++) valor[k] = undefined; // libera o que já foi devolvido
        enviar({ tipo: "bloco", parte, campo, itens, feitos: ini + itens.length, total: valor.length });
        await recebido();
        if (falhou) return null;
      }
    }
    return { resto, totais };
  }
  async function processar() {
    const ini = inicio!; inicio = null;
    const fontes: Fonte[] = [], aux: Partial<Record<Auxiliar, FonteAuxiliar>> = {};
    ini.tabelas.forEach((m, i) => {
      const t = tabelas[i]!;
      const tabela = { ...t.dados, linhas: t.linhas, ...(t.excel ? { linhasExcel: t.excel } : {}) } as Fonte;
      if ("fonte" in m.papel) fontes[m.papel.fonte] = tabela; else aux[m.papel.opcao] = tabela;
    });
    tabelas = [];
    if (ini.movimentoDaFonte !== undefined) aux.movimento = fontes[ini.movimentoDaFonte]!;
    const e: EntradaValidacao = { juncao: ini.juncao, mapa: ini.mapa, destino: ini.destino, dominios: ini.dominios, roa: ini.roa, fontes, opcoes: { ...ini.opcoes, ...aux } };
    enviar({ tipo: "progresso", etapa: ETAPA_PREPARAR });
    const saida = prepararSaida(e);
    const arquivos = arquivosDe(e.fontes);
    e.fontes = []; fontes.length = 0; // a partir daqui só o movimento (se houver) segue em memória
    enviar({ tipo: "progresso", etapa: ETAPA_CRITICAR });
    const resultado = criticarSaida(e, arquivos, saida);
    e.opcoes = {};
    enviar({ tipo: "progresso", etapa: "Devolvendo o resultado em blocos…" });
    const s = await devolver("saida", saida as unknown as Record<string, unknown>, ini.bloco); if (!s) return;
    const r = resultado ? await devolver("resultado", resultado as unknown as Record<string, unknown>, ini.bloco) : null; if (resultado && !r) return;
    enviar({ tipo: "concluido", saida: s.resto, resultado: r ? r.resto : null, totais: { saida: s.totais, resultado: r ? r.totais : {} } });
  }
  return (m: ParaWorker) => {
    if (falhou) return;
    try {
      if (m.tipo === "recebido") { const r = aguardando; aguardando = null; r?.(); return; }
      if (m.tipo === "inicio") {
        inicio = m.inicio;
        tabelas = m.inicio.tabelas.map(t => ({ dados: t.dados, linhas: [], excel: t.excel ? [] : null, internar: criarInternador() }));
      } else if (m.tipo === "bloco") {
        const t = tabelas[m.tabela]; if (!t) throw new Error("Bloco de dados fora da ordem esperada. Execute as críticas novamente.");
        m.linhas.forEach((l, k) => {
          const n = m.linhasXlsx?.[k];
          if (typeof n === "number" && !Object.prototype.hasOwnProperty.call(l, "__rowNum__")) Object.defineProperty(l, "__rowNum__", { value: n, enumerable: false });
          t.linhas.push(t.internar(l) as Linha);
        });
        if (t.excel && m.excel) for (const n of m.excel) t.excel.push(n);
      } else if (m.tipo === "fim") {
        if (!inicio) throw new Error("Dados incompletos para a validação. Execute as críticas novamente.");
        inicio.tabelas.forEach((meta, i) => { if (tabelas[i]!.linhas.length !== meta.total) throw new Error("Os dados chegaram incompletos ao segundo plano. Execute as críticas novamente."); });
        processar().catch(falhar);
        return;
      }
      enviar({ tipo: "recebido" });
    } catch (erro) { falhar(erro); }
  };
}
