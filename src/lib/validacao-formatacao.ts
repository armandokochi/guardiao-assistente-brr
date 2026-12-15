import {
  BLOCO_LINHAS, ErroValidacao, MENSAGEM_SEM_MEMORIA, blocoDaTabela, colunasDaValidacao, criarInternador, ehErroMemoria, montarTabelas,
  type DoWorker, type EntradaValidacao, type ParaWorker, type SaidaValidacao,
} from "./validacao-blocos";

export { calcularValidacao, ErroValidacao, MENSAGEM_SEM_MEMORIA, type EntradaValidacao, type SaidaValidacao } from "./validacao-blocos";

type WorkerLike = Pick<Worker, "postMessage" | "terminate"> & {
  onmessage: ((e: MessageEvent<DoWorker>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  onmessageerror: ((e: MessageEvent) => void) | null;
};
export type ConfigSegundoPlano = {
  bloco?: number;
  criarWorker?: () => WorkerLike;
  /** Uso e limite de memória da página (Chrome); `null` quando o navegador não informa. */
  memoria?: () => { usado: number; limite: number } | null;
};

const MB = 1048576;
const fmt = (n: number) => n.toLocaleString("pt-BR");
/**
 * Estimativa calibrada no Chromium com 3.253.840 linhas simuladas (4 grupos de 813.460, 34 colunas usadas): a cópia
 * no segundo plano e o resultado dividem a mesma memória da aba (~4 GB) e, sem folga, a aba fecha em vez de avisar.
 * `cabeNaPagina` estima o cálculo direto na página (sem a cópia, mas com o resultado ainda sem textos compartilhados).
 */
export function memoriaParaValidar(celulasCopia: number, linhasCopia: number, celulasSaida: number, linhasSaida: number, usado: number | null, limite: number | null) {
  const necessario = celulasCopia * 30 + linhasCopia * 60 + celulasSaida * 30 + linhasSaida * 60 + 150 * MB;
  const naPagina = celulasSaida * 50 + linhasSaida * 100 + 150 * MB;
  const mb = (b: number) => Math.round(b / MB);
  const sem = !usado || !limite;
  return { cabe: sem || usado + necessario < limite * 0.9, cabeNaPagina: sem || usado + naPagina < limite * 0.9, necessarioMB: mb(necessario), usadoMB: usado ? mb(usado) : null, limiteMB: limite ? mb(limite) : null };
}
const memoriaDaPagina = () => {
  const m = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
  return m ? { usado: m.usedJSHeapSize, limite: m.jsHeapSizeLimit } : null;
};

/**
 * Um worker por ação explícita. Envia só as colunas usadas em blocos (um por vez, com confirmação), recebe o resultado
 * também em blocos e confere as contagens. Falta de memória vira `ErroValidacao` com `memoria: true`; nunca recalcula
 * na página por conta própria.
 */
export function validarEmSegundoPlano(entrada: EntradaValidacao, progresso: (etapa: string) => void, signal: AbortSignal, config: ConfigSegundoPlano = {}): Promise<SaidaValidacao> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException("Validação cancelada", "AbortError")); return; }
    const bloco = Math.max(1, config.bloco ?? BLOCO_LINHAS);
    const { tabelas, movimentoDaFonte } = montarTabelas(entrada, colunasDaValidacao(entrada));
    const totalLinhas = tabelas.reduce((t, x) => t + x.meta.total, 0);
    const linhasBase = entrada.fontes.find(f => f.id === entrada.juncao.base)?.linhas.length ?? 0;
    const mem = (config.memoria ?? memoriaDaPagina)();
    const estimativa = memoriaParaValidar(tabelas.reduce((t, x) => t + x.meta.total * (x.meta.dados["colunas"] as string[]).length, 0), totalLinhas, linhasBase * entrada.destino.colunas.length, linhasBase, mem?.usado ?? null, mem?.limite ?? null);
    if (!estimativa.cabe) {
      reject(new ErroValidacao(`${MENSAGEM_SEM_MEMORIA} A página já usa ${fmt(estimativa.usadoMB ?? 0)} MB de ${fmt(estimativa.limiteMB ?? 0)} MB e o segundo plano precisaria de cerca de ${fmt(estimativa.necessarioMB)} MB a mais, na mesma memória da aba.`, true, !estimativa.cabeNaPagina));
      return;
    }
    const worker = (config.criarWorker ?? (() => new Worker(new URL("./validacao-formatacao.worker.ts", import.meta.url), { type: "module" }) as unknown as WorkerLike))();
    let terminou = false;
    let aguardando: (() => void) | null = null;
    const acumulado: Record<"saida" | "resultado", Record<string, unknown[]>> = { saida: {}, resultado: {} };
    const internar = criarInternador();
    const encerrar = () => { terminou = true; worker.terminate(); signal.removeEventListener("abort", cancelar); const r = aguardando; aguardando = null; r?.(); };
    const falhar = (erro: unknown) => { if (terminou) return; encerrar(); reject(erro); };
    const cancelar = () => falhar(new DOMException("Validação cancelada", "AbortError"));
    signal.addEventListener("abort", cancelar, { once: true });
    const postar = (m: ParaWorker) => {
      try { worker.postMessage(m); } catch (erro) { throw ehErroMemoria(erro) ? new ErroValidacao(MENSAGEM_SEM_MEMORIA, true) : erro; }
    };
    const esperar = () => new Promise<void>(r => { aguardando = r; });
    const montar = (resto: Record<string, unknown>, arrays: Record<string, unknown[]>, totais: Record<string, number>) => {
      const out: Record<string, unknown> = { ...resto };
      for (const [campo, total] of Object.entries(totais)) {
        const lista = arrays[campo] ?? [];
        if (lista.length !== total) throw new ErroValidacao("O resultado chegou incompleto do segundo plano. Nada foi salvo; execute as críticas novamente.", false);
        out[campo] = lista;
      }
      return out;
    };
    worker.onmessage = (evento) => {
      if (terminou) return;
      const m = evento.data;
      try {
        if (m.tipo === "recebido") { const r = aguardando; aguardando = null; r?.(); return; }
        if (m.tipo === "progresso") { progresso(m.etapa); return; }
        if (m.tipo === "erro") { falhar(new ErroValidacao(m.mensagem, m.memoria)); return; }
        if (m.tipo === "bloco") {
          const lista = (acumulado[m.parte][m.campo] ??= []);
          const linhas = m.parte === "saida" && m.campo === "linhas";
          for (const item of m.itens) lista.push(linhas && item && typeof item === "object" ? internar(item as Record<string, unknown>) : item);
          if (linhas) progresso(`Recebendo o resultado: ${fmt(m.feitos)} de ${fmt(m.total)} linhas…`);
          postar({ tipo: "recebido" });
          return;
        }
        const saida = montar(m.saida, acumulado.saida, m.totais.saida) as SaidaValidacao["saida"];
        const resultado = m.resultado ? montar(m.resultado, acumulado.resultado, m.totais.resultado) as NonNullable<SaidaValidacao["resultado"]> : null;
        encerrar();
        resolve({ saida, resultado });
      } catch (erro) { falhar(erro); }
    };
    worker.onerror = (evento) => {
      evento.preventDefault?.();
      falhar(ehErroMemoria(evento.message ?? "") ? new ErroValidacao(MENSAGEM_SEM_MEMORIA, true) : new ErroValidacao("Não foi possível executar a validação em segundo plano. Tente executar as críticas novamente.", false));
    };
    worker.onmessageerror = () => falhar(new ErroValidacao(MENSAGEM_SEM_MEMORIA, true));
    (async () => {
      const { juncao, mapa, destino, dominios, roa } = entrada;
      const { movimento: _m, origem65: _o, materiais: _mat, ...opcoes } = entrada.opcoes;
      postar({ tipo: "inicio", inicio: { juncao, mapa, destino, dominios, roa, opcoes, bloco, tabelas: tabelas.map(t => t.meta), ...(movimentoDaFonte !== undefined ? { movimentoDaFonte } : {}) } });
      await esperar();
      let enviadas = 0;
      for (const [i, t] of tabelas.entries()) {
        for (let ini = 0; ini < t.meta.total; ini += bloco) {
          if (terminou) return;
          const b = blocoDaTabela(t, i, ini, bloco);
          postar(b);
          enviadas += b.linhas.length;
          progresso(`Enviando ao segundo plano só as colunas usadas: ${fmt(enviadas)} de ${fmt(totalLinhas)} linhas…`);
          await esperar();
        }
      }
      if (!terminou) postar({ tipo: "fim" });
    })().catch(falhar);
  });
}
