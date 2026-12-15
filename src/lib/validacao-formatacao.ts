import { consolidar } from "./formatacao";
import { verificarChavesLigacoes } from "./auto-vinculo";
import { colunasUsadasPorArquivo, criticasRoa, type OpcoesCriticasRoa } from "./criticas-roa";

export type EntradaValidacao = {
  fontes: Parameters<typeof consolidar>[0];
  juncao: Parameters<typeof consolidar>[1];
  mapa: Parameters<typeof consolidar>[2];
  destino: Parameters<typeof consolidar>[3];
  dominios: NonNullable<Parameters<typeof consolidar>[4]>["dominios"];
  roa: boolean;
  opcoes: OpcoesCriticasRoa;
};

/** Mesmos motores da prévia e críticas, sem política visual N/A nem gravação. */
export function calcularValidacao(e: EntradaValidacao, progresso: (etapa: string) => void = () => {}) {
  progresso("Preparando os dados para validação…");
  const { rastros: _, ...r } = consolidar(e.fontes, e.juncao, e.mapa, e.destino, { dominios: e.dominios ?? [] });
  const saida = { ...r, chavesLigacao: verificarChavesLigacoes(e.fontes, e.juncao) };
  progresso("Executando críticas sobre todas as linhas…");
  const resultado = e.roa ? criticasRoa(saida.linhas, e.destino.colunas.map(c => c.codigo), {
    ...e.opcoes,
    ...(e.opcoes.arquivosRecebidos ? { arquivosEsperados: colunasUsadasPorArquivo([...new Set(e.fontes.map(f => f.arquivo))], e.juncao, e.mapa) } : {}),
  }) : null;
  return { saida, resultado };
}

export type SaidaValidacao = ReturnType<typeof calcularValidacao>;
export type MensagemValidacao = { progresso: string } | { concluido: SaidaValidacao } | { erro: string };

/** Um worker por ação explícita; nunca recorre a cálculo pesado na página após falha. */
export function validarEmSegundoPlano(entrada: EntradaValidacao, progresso: (etapa: string) => void, signal: AbortSignal): Promise<SaidaValidacao> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException("Validação cancelada", "AbortError")); return; }
    const worker = new Worker(new URL("./validacao-formatacao.worker.ts", import.meta.url), { type: "module" });
    const terminar = () => { worker.terminate(); signal.removeEventListener("abort", cancelar); };
    const cancelar = () => { terminar(); reject(new DOMException("Validação cancelada", "AbortError")); };
    signal.addEventListener("abort", cancelar, { once: true });
    worker.onmessage = (evento: MessageEvent<MensagemValidacao>) => {
      if (signal.aborted) return;
      if ("progresso" in evento.data) { progresso(evento.data.progresso); return; }
      terminar();
      if ("erro" in evento.data) reject(new Error(evento.data.erro));
      else resolve(evento.data.concluido);
    };
    worker.onerror = () => { terminar(); reject(new Error("Não foi possível executar a validação em segundo plano. Tente executar as críticas novamente.")); };
    try { worker.postMessage(entrada); } catch (erro) { terminar(); reject(erro); }
  });
}