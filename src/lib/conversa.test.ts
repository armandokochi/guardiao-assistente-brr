import { describe, expect, it } from "vitest";
import {
  conferirVersao,
  contextoConversa,
  iniciarPergunta,
  concluirPergunta,
  falharPergunta,
  reiniciarConversa,
  mensagemTexto,
  type Conversa,
} from "./conversa";

const id = "bc9bdfec-7dcd-4a33-8319-56c6a54d9eaf";
const doc = "38cd8c77-f6dd-48b6-af96-76866f45d460";
const inicial = (): Conversa => ({
  geracao: id,
  revisao: 0,
  mensagens: [],
  documentos: [doc],
  pendente: null,
  erro: null,
});

describe("conservação da conversa", () => {
  it("preserva a pergunta salva quando a IA falha", () => {
    const c = iniciarPergunta(inicial(), id, "O que diz RN-09?", [doc]);
    const falha = falharPergunta(c);
    expect(falha.mensagens).toEqual([mensagemTexto(id, "user", "O que diz RN-09?")]);
    expect(falha.documentos).toEqual([doc]);
    expect(falha.pendente).toBeNull();
  });
  it("conserva perguntas e respostas ao serializar e recuperar", () => {
    const salva = concluirPergunta(
      iniciarPergunta(inicial(), id, "O que diz RN-09?", [doc]),
      id,
      "Etiquetas em que a MV está credora.",
    );
    const recuperada = JSON.parse(JSON.stringify(salva));
    expect(recuperada.mensagens).toEqual([
      mensagemTexto(id, "user", "O que diz RN-09?"),
      mensagemTexto(`${id}-resposta`, "assistant", "Etiquetas em que a MV está credora."),
    ]);
    expect(recuperada.documentos).toEqual([doc]);
  });
  it("Novo chat apaga somente a conversa e preserva os documentos", () => {
    const c = iniciarPergunta(inicial(), id, "Pergunta", [doc]);
    const nova = reiniciarConversa(c, doc);
    expect(nova.mensagens).toEqual([]);
    expect(nova.documentos).toEqual([doc]);
    expect(nova.pendente).toBeNull();
    expect(nova.geracao).toBe(doc);
  });
  it("não corta o histórico salvo ao limitar contexto da IA", () => {
    const c = {
      ...inicial(),
      mensagens: Array.from({ length: 45 }, (_, i) =>
        mensagemTexto(`${i}`, "user", `Pergunta ${i}`),
      ),
    };
    expect(contextoConversa(c)).toHaveLength(30);
    expect(contextoConversa(c)[0]?.content).toBe("Pergunta 15");
    expect(c.mensagens).toHaveLength(45);
  });
  it("impede envio duplicado enquanto a resposta estiver pendente", () => {
    const c = iniciarPergunta(inicial(), id, "Pergunta", [doc]);
    expect(() => iniciarPergunta(c, doc, "Outra", [])).toThrow("Já existe uma resposta");
    expect(c.mensagens).toHaveLength(1);
  });
  it("recusa versões antigas e respostas de antes do Novo chat", () => {
    const c = iniciarPergunta(inicial(), id, "Pergunta", [doc]);
    expect(() => conferirVersao(c, inicial())).toThrow("outra aba");
    expect(() => concluirPergunta(reiniciarConversa(c, doc), id, "Antiga")).toThrow("não pertence");
  });
});
