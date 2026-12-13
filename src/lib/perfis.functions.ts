import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { salvarPerfilSchema } from "./perfis";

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
