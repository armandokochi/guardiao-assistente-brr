import { createServerFn } from "@tanstack/react-start";
import { exibicaoSchema } from "./exibicao-telas";

export const lerExibicaoTelas = createServerFn({ method: "GET" }).handler(async () => {
  const { lerExibicao } = await import("./exibicao-telas.server");
  return lerExibicao();
});

export const salvarExibicaoTelas = createServerFn({ method: "POST" }).inputValidator((d: unknown) => exibicaoSchema.parse(d)).handler(async ({ data }) => {
  const { salvarExibicao } = await import("./exibicao-telas.server");
  return salvarExibicao(data);
});
