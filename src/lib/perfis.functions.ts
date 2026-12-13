import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { criarT10Schema, salvarPerfilSchema, selecionarT10Schema } from "./perfis";

export const listarPerfis = createServerFn({ method: "GET" }).handler(async () => {
  const { lerPerfis } = await import("./perfis.server");
  return lerPerfis();
});
export const listarVersoesPerfil = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ perfilId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => { const { lerVersoesPerfil } = await import("./perfis.server"); return lerVersoesPerfil(data.perfilId); });
export const salvarPerfil = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => salvarPerfilSchema.parse(d))
  .handler(async ({ data }) => { const { gravarPerfil } = await import("./perfis.server"); return gravarPerfil(data); });

export const criarVersaoT10 = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => criarT10Schema.parse(d))
  .handler(async ({ data }) => { const { criarRascunhoT10 } = await import("./perfis.server"); return criarRascunhoT10(data); });
export const selecionarVersaoPerfilT10 = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => selecionarT10Schema.parse(d))
  .handler(async ({ data }) => { const { selecionarVersaoT10 } = await import("./perfis.server"); return selecionarVersaoT10(data); });
