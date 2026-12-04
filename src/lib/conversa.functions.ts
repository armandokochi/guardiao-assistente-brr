import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { conferirVersao, reiniciarConversa, versaoConversaSchema } from "./conversa";

export const obterConversa = createServerFn({ method: "GET" }).handler(async () => {
  const { acessoConversa, lerConversa } = await import("./conversa.server");
  const { db, userId } = await acessoConversa();
  return lerConversa(db, userId);
});

export const salvarDocumentosConversa = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    versaoConversaSchema.extend({ documentos: z.array(z.string().uuid()).max(50) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { acessoConversa, lerConversa, gravarConversa } = await import("./conversa.server");
    const { db, userId } = await acessoConversa();
    const c = await lerConversa(db, userId);
    conferirVersao(c, data);
    if (c.pendente) throw new Error("Aguarde a resposta antes de trocar os documentos.");
    return gravarConversa(db, userId, c, {
      ...c,
      documentos: data.documentos,
      revisao: c.revisao + 1,
    });
  });

export const novoChat = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => versaoConversaSchema.parse(d))
  .handler(async ({ data }) => {
    const { acessoConversa, lerConversa, gravarConversa } = await import("./conversa.server");
    const { db, userId } = await acessoConversa();
    const c = await lerConversa(db, userId);
    conferirVersao(c, data);
    return gravarConversa(db, userId, c, reiniciarConversa(c, crypto.randomUUID()));
  });
