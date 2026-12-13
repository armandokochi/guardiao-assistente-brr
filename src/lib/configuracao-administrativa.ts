import { z } from 'zod';
import type { AbaLayout } from './layout-aneel';
export const habilitacaoSchema = z.object({ layoutId: z.string().uuid(), abas: z.array(z.string().min(1).max(120)).max(200), versao: z.number().int().min(0) });
/** A delivery's snapshot wins over subsequent administrative changes. */
export function abasPermitidas(estrutura: AbaLayout[], habilitadas?: string[] | null, escopoEntrega?: string[] | null): AbaLayout[] {
  const escopo = escopoEntrega ?? habilitadas;
  return estrutura.filter(a => escopo == null || escopo.includes(a.aba));
}
export function validarHabilitacao(estrutura: AbaLayout[], abas: string[]): string[] {
  if (abas.some(aba => !estrutura.some(a => a.aba === aba))) throw new Error('Aba não pertence a este layout.');
  return estrutura.filter(a => abas.includes(a.aba)).map(a => a.aba);
}
