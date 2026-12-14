import { lerFontes } from "./formatacao";
import { escolherLeitura, formatarMB, lerXlsxFluxo } from "./xlsx-fluxo";
import { lerDelimitadoFluxo } from "./delimitado-fluxo";

// Runs only in the dedicated browser worker, never in the page or SSR.
// Arquivos grandes são lidos por fluxo e enviados em lotes, para não montar a aba inteira na memória.
self.onmessage = async (evento: MessageEvent<File>) => {
  const arquivo = evento.data;
  let tamanho = 0;
  try {
    const modo = await escolherLeitura(arquivo);
    if (modo.modo === "padrao") { self.postMessage({ fontes: await lerFontes(arquivo) }); return; }
    const progresso = (registros: number) => self.postMessage({ progresso: registros });
    const lote = (l: unknown) => self.postMessage({ lote: l });
    if (modo.modo === "xlsx") {
      tamanho = modo.maiorParte;
      self.postMessage({ fim: await lerXlsxFluxo(arquivo, lote, { aoProgresso: progresso }) });
    } else {
      tamanho = arquivo.size;
      self.postMessage({ fim: await lerDelimitadoFluxo(arquivo, arquivo.name.replace(/\.[^.]+$/, ""), lote, { aoProgresso: progresso }) });
    }
  } catch (erro) {
    const memoria = erro instanceof RangeError || (erro instanceof Error && /allocation|memory|Invalid string length/i.test(erro.message));
    const motivo = memoria
      ? `memória insuficiente para ler o arquivo${tamanho ? ` (${formatarMB(tamanho)} descompactados)` : ""}. Divida o arquivo em partes menores ou envie como CSV.`
      : erro instanceof Error ? erro.message : "Falha de leitura sem detalhes disponíveis.";
    self.postMessage({ erro: motivo.startsWith("Não foi possível") ? motivo : `Não foi possível ler o arquivo "${arquivo.name}": ${motivo}` });
  }
};
