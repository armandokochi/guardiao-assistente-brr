import { z } from "zod";

export const eventoPerfilSchema = z.object({
  id: z.string().uuid(), versao_ativada: z.number().int(), versao_anterior: z.number().int(),
  tipo: z.enum(["ativacao", "retorno"]), autor: z.string(), created_at: z.string(), motivo: z.string(), hash_definicao: z.string(),
});
export type EventoPerfil = z.infer<typeof eventoPerfilSchema>;
const base = z.object({ perfilId: z.string().uuid(), versaoAnterior: z.number().int().positive(), confirmado: z.literal(true), motivo: z.string().trim().min(3).max(1000) });
export const selecionarRegistradaSchema = z.discriminatedUnion("acao", [
  base.extend({ acao: z.literal("ativar"), destino: z.number().int().positive() }),
  base.extend({ acao: z.literal("retornar"), eventoId: z.string().uuid() }),
]);
export const validacaoTiposPerfilSchema = z.object({
  tipo: z.literal("tipos_saida"), suiteVerde: z.boolean(), destinoHash: z.string(),
  gabaritos: z.array(z.object({ versao: z.number(), antes: z.number(), relido: z.number(), linhas: z.number() })),
  celulasV4: z.array(z.tuple([z.string(), z.string(), z.number(), z.number(), z.number(), z.number(), z.number()])),
});
export type ValidacaoTiposPerfil = z.infer<typeof validacaoTiposPerfilSchema>;
/** Only the latest activation of the current version authorizes registered rollback. */
export function destinoRetornoRegistrado(vigente: number, evento: EventoPerfil | undefined): number | null {
  return evento?.tipo === "ativacao" && evento.versao_ativada === vigente ? evento.versao_anterior : null;
}
export const validacaoSemValorPerfilSchema = validacaoTiposPerfilSchema.omit({ tipo: true }).extend({ tipo: z.literal("sem_valor_roa"), ausenciasVerificadas: z.literal(25), origemHash: z.string() });
export type ValidacaoSemValorPerfil = z.infer<typeof validacaoSemValorPerfilSchema>;
