import { createServerFn } from '@tanstack/react-start';
import { habilitacaoSchema } from './configuracao-administrativa';
export const salvarAbasHabilitadas = createServerFn({ method: 'POST' }).inputValidator((d: unknown) => habilitacaoSchema.parse(d)).handler(async ({ data }) => {
  const { salvarHabilitacao } = await import('./configuracao-administrativa.server');
  return salvarHabilitacao(data);
});
