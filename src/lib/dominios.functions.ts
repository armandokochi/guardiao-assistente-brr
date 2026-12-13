import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { importarSchema, salvarTabelaSchema, sugerirSchema } from "./dominios";

export const listarTabelasDominio = createServerFn({ method: "GET" }).handler(async () => {
  const { lerTabelasDominio } = await import("./dominios.server");
  return lerTabelasDominio();
});
export const listarVersoesDominio = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ tabelaId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => { const { lerVersoesDominio } = await import("./dominios.server"); return lerVersoesDominio(data.tabelaId); });
export const salvarTabelaDominio = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => salvarTabelaSchema.parse(d))
  .handler(async ({ data }) => { const { gravarTabelaDominio } = await import("./dominios.server"); return gravarTabelaDominio(data); });
export const importarTabelaDominio = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => importarSchema.parse(d))
  .handler(async ({ data }) => { const { importarDeDocumento } = await import("./dominios.server"); return importarDeDocumento(data); });
export const sugerirLinhasDominio = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => sugerirSchema.parse(d))
  .handler(async ({ data }) => { const { sugerirLinhasIA } = await import("./dominios.server"); return sugerirLinhasIA(data); });
