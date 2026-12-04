import { z } from "zod";

export const mensagemConversaSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["user", "assistant"]),
  parts: z.array(z.object({ type: z.literal("text"), text: z.string().min(1) })).min(1),
});
export const conversaSchema = z.object({
  geracao: z.string().uuid(),
  revisao: z.number().int().nonnegative(),
  mensagens: z.array(mensagemConversaSchema),
  documentos: z.array(z.string().uuid()).max(50),
  pendente: z.string().uuid().nullable(),
  erro: z.string().nullable(),
});
export type Conversa = z.infer<typeof conversaSchema>;
export type MensagemConversa = z.infer<typeof mensagemConversaSchema>;
export const versaoConversaSchema = z.object({
  geracao: z.string().uuid(),
  revisao: z.number().int().nonnegative(),
});

export function mensagemTexto(
  id: string,
  role: MensagemConversa["role"],
  text: string,
): MensagemConversa {
  return { id, role, parts: [{ type: "text", text }] };
}

export function conferirVersao(c: Conversa, versao: z.infer<typeof versaoConversaSchema>) {
  if (c.geracao !== versao.geracao || c.revisao !== versao.revisao) {
    throw new Error("A conversa foi atualizada em outra aba. Atualize antes de continuar.");
  }
}

export function iniciarPergunta(
  c: Conversa,
  id: string,
  pergunta: string,
  documentos: string[],
): Conversa {
  if (c.pendente) throw new Error("Já existe uma resposta em andamento. Não reenvie a pergunta.");
  return {
    ...c,
    revisao: c.revisao + 1,
    mensagens: [...c.mensagens, mensagemTexto(id, "user", pergunta)],
    documentos,
    pendente: id,
    erro: null,
  };
}

export function concluirPergunta(c: Conversa, id: string, texto: string): Conversa {
  if (c.pendente !== id) throw new Error("Esta resposta não pertence à conversa atual.");
  return {
    ...c,
    revisao: c.revisao + 1,
    mensagens: [...c.mensagens, mensagemTexto(`${id}-resposta`, "assistant", texto)],
    pendente: null,
    erro: null,
  };
}

export function reiniciarConversa(c: Conversa, geracao: string): Conversa {
  return { ...c, geracao, revisao: c.revisao + 1, mensagens: [], pendente: null, erro: null };
}

export function falharPergunta(c: Conversa): Conversa {
  return {
    ...c,
    revisao: c.revisao + 1,
    pendente: null,
    erro: "Não foi possível concluir a resposta. Sua pergunta foi preservada; não houve reenvio automático.",
  };
}

/** Limita só o contexto enviado à IA, nunca o histórico salvo. */
export function contextoConversa(c: Conversa) {
  return c.mensagens
    .slice(-30)
    .map((m) => ({ role: m.role, content: m.parts.map((p) => p.text).join("\n") }));
}
