import { z } from 'zod';
import type { AbaLayout } from './layout-aneel';
export const habilitacaoSchema = z.object({ layoutId: z.string().uuid(), abas: z.array(z.string().min(1).max(120)).max(200), versao: z.number().int().min(0) });
/** Administrative enablement is live, including existing deliveries; null means all. */
export function abasPermitidas(estrutura: AbaLayout[], habilitadas?: string[] | null, _escopoEntrega?: string[] | null): AbaLayout[] {
  return estrutura.filter(a => habilitadas == null || habilitadas.includes(a.aba));
}
export function validarHabilitacao(estrutura: AbaLayout[], abas: string[]): string[] {
  if (abas.some(aba => !estrutura.some(a => a.aba === aba))) throw new Error('Aba não pertence a este layout.');
  return estrutura.filter(a => abas.includes(a.aba)).map(a => a.aba);
}
