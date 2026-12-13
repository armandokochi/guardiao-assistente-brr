import { createServerFn } from '@tanstack/react-start';
import { salvarPadroesSchema } from './documentos-padrao';

export const listarDocumentosPadrao = createServerFn({ method: 'GET' }).handler(async () => {
  const { lerDocumentosPadrao } = await import('./documentos-padrao.server');
  return lerDocumentosPadrao();
});
export const salvarDocumentosPadrao = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => salvarPadroesSchema.parse(d))
  .handler(async ({ data }) => {
    const { gravarDocumentosPadrao } = await import('./documentos-padrao.server');
    return gravarDocumentosPadrao(data);
  });
