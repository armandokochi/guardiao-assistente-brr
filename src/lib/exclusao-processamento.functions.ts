import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const id = z.object({ id: z.string().uuid() });
const comMotivo = id.extend({ motivo: z.string().max(1000) });
async function equipe() { const { exigirEquipe } = await import("./configuracao-de-para.server"); return exigirEquipe(); }

export const previaExclusaoProcessamento = createServerFn({ method: "POST" }).inputValidator((d: unknown) => id.parse(d)).handler(async ({ data }) => {
  await equipe(); const { previaExclusao } = await import("./exclusao-processamento.server"); return previaExclusao(data.id);
});
export const excluirProcessamento = createServerFn({ method: "POST" }).inputValidator((d: unknown) => comMotivo.parse(d)).handler(async ({ data }) => {
  const u = await equipe(); const { excluir } = await import("./exclusao-processamento.server"); return excluir(data.id, data.motivo, u);
});
export const restaurarProcessamento = createServerFn({ method: "POST" }).inputValidator((d: unknown) => comMotivo.parse(d)).handler(async ({ data }) => {
  const u = await equipe(); const { restaurar } = await import("./exclusao-processamento.server"); return restaurar(data.id, data.motivo, u);
});
export const listarProcessamentosExcluidos = createServerFn({ method: "GET" }).handler(async () => {
  await equipe(); const { listarExcluidos } = await import("./exclusao-processamento.server"); return listarExcluidos();
});
