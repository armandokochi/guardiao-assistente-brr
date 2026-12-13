import type { Fonte } from "./formatacao";

export type ArquivoLeitura = {
  nome: string;
  tamanho: number;
  situacao: "Aguardando" | "Lendo" | "Lido" | "Carregado" | "Ignorado" | "Erro" | "Não lido";
  detalhe: string;
};

/** One worker per batch; sequential parsing avoids simultaneous workbook allocations. */
export async function carregarFontes(
  arquivos: File[],
  atualizar: (indice: number, estado: Pick<ArquivoLeitura, "situacao" | "detalhe">) => void,
  signal: AbortSignal,
): Promise<Fonte[]> {
  const worker = new Worker(new URL("./formatacao.worker.ts", import.meta.url), { type: "module" });
  const fontes: Fonte[] = [];
  try {
    for (const [indice, arquivo] of arquivos.entries()) {
      if (signal.aborted) throw new DOMException("Leitura cancelada", "AbortError");
      atualizar(indice, { situacao: "Lendo", detalhe: "" });
      try {
        const resultado = await new Promise<Fonte[]>((resolve, reject) => {
          const cancelar = () => reject(new DOMException("Leitura cancelada", "AbortError"));
          signal.addEventListener("abort", cancelar, { once: true });
          const limpar = () => signal.removeEventListener("abort", cancelar);
          worker.onmessage = (evento: MessageEvent<{ fontes?: Fonte[]; erro?: string }>) => {
            limpar();
            if (evento.data.erro) reject(new Error(evento.data.erro));
            else if (Array.isArray(evento.data.fontes)) resolve(evento.data.fontes);
            else reject(new Error(`Resposta de leitura inválida para o arquivo "${arquivo.name}".`));
          };
          worker.onerror = (evento) => {
            evento.preventDefault();
            limpar();
            reject(new Error(`Não foi possível ler o arquivo "${arquivo.name}": falha no leitor de arquivos. Tente novamente.`));
          };
          worker.postMessage(arquivo);
        });
        fontes.push(...resultado);
        atualizar(indice, {
          situacao: resultado.length ? "Lido" : "Ignorado",
          detalhe: resultado.length
            ? `${resultado.length} aba(s) · ${resultado.reduce((total, f) => total + f.linhas.length, 0).toLocaleString("pt-BR")} registros`
            : "Sem registros de dados (vazio ou só com cabeçalho) · não usado no ROA.",
        });
      } catch (erro) {
        if (!signal.aborted) atualizar(indice, { situacao: "Erro", detalhe: erro instanceof Error ? erro.message : "Falha de leitura." });
        throw erro;
      }
    }
    return fontes;
  } finally {
    worker.terminate();
  }
}