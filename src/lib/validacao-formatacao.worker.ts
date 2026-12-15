import type { EntradaValidacao, MensagemValidacao } from "./validacao-formatacao";
import { consolidar } from "./formatacao";
import { verificarChavesLigacoes } from "./auto-vinculo";
import { colunasUsadasPorArquivo, criticasRoa } from "./criticas-roa";

const enviar = (mensagem: MensagemValidacao) => self.postMessage(mensagem);
self.onmessage = (evento: MessageEvent<EntradaValidacao>) => {
  try {
    const e = evento.data;
    enviar({ progresso: "Preparando os dados para validação…" });
    const { rastros: _, ...r } = consolidar(e.fontes, e.juncao, e.mapa, e.destino, { dominios: e.dominios ?? [] });
    const saida = { ...r, chavesLigacao: verificarChavesLigacoes(e.fontes, e.juncao) };
    enviar({ progresso: "Executando críticas sobre todas as linhas…" });
    const resultado = e.roa ? criticasRoa(saida.linhas, e.destino.colunas.map(c => c.codigo), {
      ...e.opcoes,
      ...(e.opcoes.arquivosRecebidos ? { arquivosEsperados: colunasUsadasPorArquivo([...new Set(e.fontes.map(f => f.arquivo))], e.juncao, e.mapa) } : {}),
    }) : null;
    enviar({ concluido: { saida, resultado } });
  } catch (erro) {
    enviar({ erro: erro instanceof Error ? erro.message : "Não foi possível validar os dados. Os arquivos e configurações foram preservados." });
  }
};