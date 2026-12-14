import { idFonte, type Fonte } from "./formatacao";
import { consolidarPartes } from "./partes-origem";
import type { AbaFluxo, LoteFluxo } from "./xlsx-fluxo";

export type ArquivoLeitura = {
  nome: string;
  tamanho: number;
  situacao: "Aguardando" | "Lendo" | "Lido" | "Carregado" | "Ignorado" | "Erro" | "Não lido";
  detalhe: string;
};

type Resposta = { fontes?: Fonte[]; erro?: string; lote?: LoteFluxo; progresso?: number; fim?: AbaFluxo[] };
const fmt = (n: number) => n.toLocaleString("pt-BR");

/**
 * Um worker por lote, arquivos lidos em sequência. Um arquivo com erro não interrompe os
 * demais: devolve as fontes lidas e o status de cada arquivo (quem chama decide incluir).
 */
export async function carregarFontes(
  arquivos: File[],
  atualizar: (indice: number, estado: Pick<ArquivoLeitura, "situacao" | "detalhe">) => void,
  signal: AbortSignal,
): Promise<Fonte[]> {
  const criar = () => new Worker(new URL("./formatacao.worker.ts", import.meta.url), { type: "module" });
  let worker = criar();
  const lidas: { indice: number; fontes: Fonte[] }[] = [];
  // Textos curtos repetidos (códigos, D/C, naturezas) passam a ocupar uma única cópia na memória.
  const intern = new Map<string, string>();
  const internar = (v: unknown) => {
    if (typeof v !== "string" || v.length > 32) return v;
    const ja = intern.get(v); if (ja !== undefined) return ja;
    if (intern.size < 500_000) intern.set(v, v);
    return v;
  };
  try {
    for (const [indice, arquivo] of arquivos.entries()) {
      if (signal.aborted) throw new DOMException("Leitura cancelada", "AbortError");
      atualizar(indice, { situacao: "Lendo", detalhe: "" });
      const porAba = new Map<string, Fonte>();
      try {
        const resultado = await new Promise<{ fontes: Fonte[]; abas?: AbaFluxo[] }>((resolve, reject) => {
          const cancelar = () => reject(new DOMException("Leitura cancelada", "AbortError"));
          signal.addEventListener("abort", cancelar, { once: true });
          const limpar = () => signal.removeEventListener("abort", cancelar);
          worker.onmessage = (evento: MessageEvent<Resposta>) => {
            const d = evento.data;
            if (d.lote) {
              const l = d.lote;
              let f = porAba.get(l.aba);
              if (!f) { f = { id: idFonte(arquivo.name, l.aba), arquivo: arquivo.name, aba: l.aba, colunas: l.colunas, linhas: [], linhasExcel: [] }; porAba.set(l.aba, f); }
              for (const linha of l.linhas) { for (const k in linha) linha[k] = internar(linha[k]); f.linhas.push(linha); }
              for (const n of l.linhasExcel) f.linhasExcel!.push(n);
              return;
            }
            if (d.progresso !== undefined) { atualizar(indice, { situacao: "Lendo", detalhe: `${fmt(d.progresso)} registros lidos…` }); return; }
            limpar();
            if (d.erro) reject(new Error(d.erro));
            else if (d.fim) resolve({ fontes: [...porAba.values()], abas: d.fim });
            else if (Array.isArray(d.fontes)) resolve({ fontes: d.fontes });
            else reject(new Error(`Resposta de leitura inválida para o arquivo "${arquivo.name}".`));
          };
          worker.onerror = (evento) => {
            evento.preventDefault();
            limpar();
            reject(new Error(`Não foi possível ler o arquivo "${arquivo.name}": o leitor parou (provável falta de memória). Divida o arquivo em partes menores ou envie como CSV.`));
          };
          worker.postMessage(arquivo);
        });
        const fontes = resultado.fontes.filter((f) => f.linhas.length > 0);
        lidas.push({ indice, fontes });
        const soCabecalho = resultado.abas ? resultado.abas.some((a) => a.temCabecalho) : true;
        atualizar(indice, fontes.length
          ? { situacao: "Lido", detalhe: `${fontes.length} aba(s) · ${fmt(fontes.reduce((t, f) => t + f.linhas.length, 0))} registros` }
          : { situacao: "Ignorado", detalhe: soCabecalho ? "Sem registros: o arquivo tem só o cabeçalho, nenhuma linha de dados." : "Sem registros: o arquivo está vazio." });
      } catch (erro) {
        if (signal.aborted) throw erro;
        atualizar(indice, { situacao: "Erro", detalhe: erro instanceof Error ? erro.message : "Falha de leitura." });
        // Um leitor que parou não é reaproveitado.
        worker.terminate(); worker = criar();
      }
    }
    const { fontes, grupos } = consolidarPartes(lidas.flatMap((l) => l.fontes));
    for (const g of grupos) {
      for (const p of g.partes) {
        const indice = lidas.find((l) => l.fontes.some((f) => f.arquivo === p.arquivo))?.indice;
        if (indice === undefined) continue;
        atualizar(indice, g.problema
          ? { situacao: "Erro", detalhe: `Parte de ${g.arquivo} não incluída: ${g.problema}` }
          : { situacao: "Lido", detalhe: `${fmt(p.registros)} registros · parte de ${g.arquivo} (${g.partes.length} partes; total consolidado ${fmt(g.total)} registros)` });
      }
    }
    return fontes;
  } finally {
    worker.terminate();
  }
}
