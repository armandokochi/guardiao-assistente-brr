/** Decisões da apresentação do passo 3; não muda o motor nem os campos do layout. */
import { temPreenchimento, validarMapa, type Fonte, type ItemMapa, type Juncao } from './formatacao';
import type { AbaLayout } from './layout-aneel';
import type { RelatorioVinculo } from './auto-vinculo';
import { CAMPO_ANEEL, referenciasRegra } from './regras-campo';
export const VAZIO_JUSTIFICADO = 'Vazio justificado: ';
export function vazioJustificado(m: ItemMapa | undefined): boolean {
  return !!m && !temPreenchimento(m) && m.revisado === true && !!m.justificativa?.startsWith(VAZIO_JUSTIFICADO) && m.justificativa.slice(VAZIO_JUSTIFICADO.length).trim().length >= 3;
}
export function resumirConfiguracao(destino: AbaLayout, fontes: Fonte[], juncao: Juncao, mapa: ItemMapa[], relatorio?: RelatorioVinculo) {
  const validos = validarMapa(mapa, fontes, destino, juncao.derivadas);
  const campos = destino.colunas.map(c => {
    const m = mapa.find(x => x.codigo === c.codigo), valido = validos.find(x => x.codigo === c.codigo);
    const referencias = m?.regra ? referenciasRegra(m.regra) : m?.calculo ? m.calculo.operandos.flatMap(o=>'fonte' in o ? [o] : []) : m?.origem ? [m.origem] : [];
    const acessiveis = new Set([juncao.base,...juncao.ligacoes.map(l=>l.fonte),CAMPO_ANEEL]);
    const vinculado = !!valido && temPreenchimento(valido) && referencias.every(r=>acessiveis.has(r.fonte)), vazio = vazioJustificado(m);
    const sugestao = relatorio?.campos.find(x => x.codigo === c.codigo);
    const atencao = !vinculado && !vazio && (sugestao?.situacao === "Atenção" || !!m && temPreenchimento(m));
    return { ...c, item: m, sugestao, vinculado, vazio, atencao, resolvido: vinculado || vazio };
  });
  const faltam = campos.filter(c => !c.resolvido), baseValida = fontes.some(f => f.id === juncao.base && f.linhas.length > 0);
  return { campos, faltam, vinculados: campos.filter(c => c.vinculado).length, vazios: campos.filter(c => c.vazio).length, atencao: faltam.filter(c => c.atencao).length, pendentes: faltam.filter(c => !c.atencao).length, pronto: baseValida && !faltam.length, baseValida };
}
export function sugerirTrocaBase(relatorio: RelatorioVinculo | undefined, base: string) {
  const atual = relatorio?.bases.find(b => b.fonte === base);
  if (!atual) return null;
  const melhor = relatorio?.bases.find(b => b.fonte !== base && b.registros > atual.registros && !!b.chave && (!atual.chave || b.reconhecidos > atual.reconhecidos));
  return melhor ? { atual, melhor } : null;
}
