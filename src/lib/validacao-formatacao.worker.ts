// Importa só o núcleo e o transporte, nunca o lançador (`validacao-formatacao.ts`), para não criar bundle circular.
import { criarReceptorValidacao, type DoWorker, type ParaWorker } from "./validacao-blocos";

const receber = criarReceptorValidacao((mensagem: DoWorker) => self.postMessage(mensagem));
self.onmessage = (evento: MessageEvent<ParaWorker>) => receber(evento.data);
