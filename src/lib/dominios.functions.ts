import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { importarSchema, salvarTabelaSchema, sugerirSchema, salvarReferenciaSchema } from "./dominios";
import { assinarParteSchema, confirmarParteSchema } from "./dominios-partes";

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

export const prepararLeituraTabelaDominio = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ documentoId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => { const { prepararLeituraReferencia } = await import("./dominios.server"); return prepararLeituraReferencia(data.documentoId); });
export const iniciarEnvioTabelaDominio = createServerFn({ method: "POST" })
  .handler(async () => { const { iniciarEnvioReferencia } = await import("./dominios-partes.server"); return iniciarEnvioReferencia(); });
export const assinarParteTabelaDominio = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => assinarParteSchema.parse(d))
  .handler(async ({ data }) => { const { assinarParteReferencia } = await import("./dominios-partes.server"); return assinarParteReferencia(data); });
export const confirmarParteTabelaDominio = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => confirmarParteSchema.parse(d))
  .handler(async ({ data }) => { const { confirmarParteReferencia } = await import("./dominios-partes.server"); return confirmarParteReferencia(data); });
export const salvarReferenciaTabelaDominio = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => salvarReferenciaSchema.parse(d))
  .handler(async ({ data }) => { const { salvarReferenciaDominio } = await import("./dominios-partes.server"); return salvarReferenciaDominio(data); });
export const obterPartesTabelaDominio = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), versao: z.number().int().positive() }).parse(d))
  .handler(async ({ data }) => { const { linksReferenciaDominio } = await import("./dominios-partes.server"); return linksReferenciaDominio(data.id, data.versao); });
