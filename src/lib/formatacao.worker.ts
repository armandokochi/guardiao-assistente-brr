import { lerFontes } from "./formatacao";

// Runs only in the dedicated browser worker, never in the page or SSR.
self.onmessage = async (evento: MessageEvent<File>) => {
  try {
    self.postMessage({ fontes: await lerFontes(evento.data) });
  } catch (erro) {
    self.postMessage({ erro: erro instanceof Error ? erro.message : "Falha de leitura sem detalhes disponíveis." });
  }
};