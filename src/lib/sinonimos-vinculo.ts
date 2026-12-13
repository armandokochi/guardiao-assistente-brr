/** Sinônimos explícitos por aba; nomes aproximados nunca viram regras de negócio. */
export const SINONIMOS_ROA: Record<string, string[]> = {
  CD_ODI: ['codcps'], CD_CLS_CUSTO: ['codarea_lct'], TXT_DOC: ['chave_primaria'],
  NR_TI: ['numtip_ist'], NR_TUC: ['tuc'], TXT_NOM_FORN: ['nomecdr'],
  CNPJ_FORN: ['doccdr'], DESCRICAO: ['dschis_lct'], COD_UAR: ['uar'],
};
export function normalizarNome(nome: string): string {
  return nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/__\d+$/, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}
/** Retira apenas marcadores técnicos conhecidos, não palavras de negócio. */
export function normalizarIdentificador(nome: string): string {
  const n = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/__\d+$/, '').toLowerCase();
  return normalizarNome(n.replace(/^(?:cd|cod|codigo|nr|numero|txt|vl|valor)[_\s]+/, '').replace(/[_\s]+(?:lct|mat|ctb)$/, ''));
}
export function tokensNome(nome: string): string[] {
  const partes = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/__\d+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/);
  return partes.filter(p => p && !['cd','cod','codigo','nr','numero','txt','de','da','do','dos','das','lct','mat','ctb'].includes(p));
}
export function sinonimosCampo(aba: string, codigo: string): string[] {
  if (normalizarNome(aba) !== 'roa') return [];
  return Object.entries(SINONIMOS_ROA).find(([c]) => normalizarNome(c) === normalizarNome(codigo))?.[1] ?? [];
}
/** Nomes únicos, sem colidir com cabeçalhos que já trazem um sufixo oficial. */
export function nomesCabecalho(cabecalhos: unknown[]): string[] {
  const originais = cabecalhos.map((v, i) => v == null || String(v).trim() === '' ? `__EMPTY${i || ''}` : String(v));
  const reservados = new Set(originais), usados = new Set<string>();
  return originais.map(nome => {
    let unico = nome, n = 2;
    while (usados.has(unico)) { unico = `${nome}__${n++}`; while (reservados.has(unico)) unico = `${nome}__${n++}`; }
    usados.add(unico); return unico;
  });
}
