import { z } from 'zod';
import type { DocumentoResumo } from './documentos';

export const PROCESSOS_DOCUMENTOS = ['formatacao', 'analise', 'assistente'] as const;
export type ProcessoDocumentos = typeof PROCESSOS_DOCUMENTOS[number];
export const ROTULOS_PROCESSOS: Record<ProcessoDocumentos, string> = {
  formatacao: 'Formatação', analise: 'Análise', assistente: 'Assistente',
};
export const itemPadraoSchema = z.object({
  id: z.string().uuid(), versao: z.number().int().nonnegative(),
  processos: z.array(z.enum(PROCESSOS_DOCUMENTOS)).max(3),
});
export const salvarPadroesSchema = z.object({ itens: z.array(itemPadraoSchema).max(1000) })
  .superRefine(({ itens }, ctx) => {
    if (new Set(itens.map(i => i.id)).size !== itens.length)
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Documento repetido.' });
    if (itens.some(i => new Set(i.processos).size !== i.processos.length))
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Marcação repetida.' });
  });
export type ItemPadraoDocumento = z.infer<typeof itemPadraoSchema>;
export function processosDocumento(doc: DocumentoResumo): ProcessoDocumentos[] {
  // DTOs antigos preservam o comportamento anterior; novos documentos recebem [] do Cloud.
  return (doc.padroes_processos ?? ['formatacao', 'analise'])
    .filter((p): p is ProcessoDocumentos => PROCESSOS_DOCUMENTOS.some(v => v === p));
}
export function documentosPadrao(docs: DocumentoResumo[], processo: ProcessoDocumentos): string[] {
  return docs.filter(d => processosDocumento(d).includes(processo)).map(d => d.id);
}
export function itensPadrao(docs: DocumentoResumo[]): ItemPadraoDocumento[] {
  return docs.map(d => ({ id: d.id, versao: d.padroes_versao ?? 0, processos: processosDocumento(d) }));
}
