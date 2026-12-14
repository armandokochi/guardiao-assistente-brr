import * as XLSX from 'xlsx';
import type { ValidacaoT10, ValidacaoT13 } from './perfis';
import { CONTRATO_TIPOS_ROA, type RelatorioTiposROA } from './auditoria-tipos-roa';

export type Suporte = 'Sim' | 'Parcial' | 'Não';
export type StatusConformidade = 'OK' | 'PARCIAL' | 'FALHA';
export const CAMADAS = ['schema', 'editor', 'execucao', 'descricao', 'ia', 'perfil'] as const;
export type Camada = typeof CAMADAS[number];
export const ROTULOS_CAMADA: Record<Camada, string> = {schema:'Schema',editor:'Editor',execucao:'Execução',descricao:'Descrição',ia:'Prompt/contrato da IA',perfil:'Perfil'};
export type TipoAuditado = { id: string; nome: string; camadas: Record<Camada, Suporte>; vinculo: Suporte; evidencias: Record<Camada, string>; limite: string; contratoTestado: boolean };
export type ComparacaoAuditada = { caso: string; esperado: unknown; obtido: unknown; status: StatusConformidade; nota: string };
export type CampoAuditado = { numero: number; campo: string; tipos: string[]; editor: Suporte; ia: Suporte; perfil: Suporte; vinculo: Suporte; status: StatusConformidade; comparacoes: ComparacaoAuditada[]; descricao: string; causa: string; ajustar: string };
export type Lacuna = { id: string; titulo: string; campos: string[]; impacto: 'afeta o gabarito do ROA' | 'não afeta'; evidencia: string; sugestao: string; situacao: string };
export type EvolucaoConformidade = { dataAntes: string; versaoAntes: string; escopo: string[]; resumoAntes: {ok:number;parcial:number;falha:number}; resumoDepois: {ok:number;parcial:number;falha:number}; comparacoes: {campo:string;caso:string;antes:unknown;depois:unknown;esperado:unknown;statusAntes:string;statusDepois:StatusConformidade;motivo:string}[] };
export type RelatorioConformidade = { data: string; versao: string; comando: string; fontes: Record<string,string>; metodologia: string[]; tipos: TipoAuditado[]; campos: CampoAuditado[]; filtro: ComparacaoAuditada; bordas: {nome:string;status:StatusConformidade;evidencia:string}[]; lacunas: Lacuna[]; p11: {reconhecido:boolean;configurados:number;base:string;camposAutomaticos:string[];faltas:string[]}; gabarito: {percentual:number;linhas:number;soma:number;negativos:number;flags:number;ignorados:string[]}; ia: {rotulo:string;suportados:number;total:number;realExecutado:boolean;contexto:string}; bruto: string; suite: string; evolucao?: EvolucaoConformidade };

/** Compara evidências sem mudar esperados; distingue correção de complemento fornecido pela área. */
export function compararAuditorias(antes: RelatorioConformidade, depois: RelatorioConformidade, escopo: string[]): EvolucaoConformidade {
  const comparacoes = depois.campos.flatMap(c => c.comparacoes.flatMap(x => {
    const anterior = antes.campos.find(a => a.campo === c.campo)?.comparacoes.find(a => a.caso === x.caso);
    if (anterior && JSON.stringify([anterior.obtido, anterior.esperado, anterior.status]) === JSON.stringify([x.obtido, x.esperado, x.status])) return [];
    const complemento = !anterior || JSON.stringify(anterior.esperado) !== JSON.stringify(x.esperado);
    return [{ campo:c.campo, caso:x.caso, antes:anterior?.obtido ?? null, depois:x.obtido, esperado:x.esperado, statusAntes:anterior?.status ?? 'Não auditado', statusDepois:x.status, motivo:complemento ? 'Complemento/caso aprovado por Luis; não é correção do motor.' : escopo.includes(c.campo) ? 'Ajuste aprovado do tipo de saída.' : 'Entrada complementada pela área; regra preservada.' }];
  }));
  return {dataAntes:antes.data,versaoAntes:antes.versao,escopo,resumoAntes:resumoConformidade(antes),resumoDepois:resumoConformidade(depois),comparacoes};
}

/** Matriz solicitada; metadados de auditoria, nunca uma configuração de processamento. */
export const MATRIZ_CAMPOS: {campo:string;tipos:string[]}[] = [
 ['IDE_RO_ANALITICO','T3'],['CD_ODI','T1'],['CD_SUBODI','T4'],['CD_CLS_CUSTO','T1'],['COD_ITEM','T8 T9 T13'],['CD_NG','T10 T7'],['CD_CA','T10 T9 T7'],['FLG_PLPT','T2'],['QTD','T6 T13'],['UNIDADE','T10 T7 T13'],['VL_TOT','T6'],['DT_LCMTO','T5'],['CD_PEDIDO','T2'],['TXT_DOC','T1'],['NR_TI','T1'],['NR_TUC','T1 T13'],['NR_A1','T1 T11 T13'],['NR_A2','T1 T11 T13'],['NR_A3','T1 T11 T13'],['NR_A4','T1 T11 T13'],['NR_A5','T1 T11 T13'],['NR_A6','T1 T11 T13'],['TXT_NOM_FORN','T1 T11'],['TXT_NF','T11'],['TXT_ITEMNF','T2'],['NR_SERIENF','T1'],['CNPJ_FORN','T11'],['FLG_DOA_OE','T2'],['FLG_INCOR_OE','T12'],['DESCRICAO','T1 T11'],['Cod_UAR','T1 T13'],['Codigo da Natureza dos Gasto','T1'],
].map(([campo,tipos])=>({campo:campo!,tipos:tipos!.split(' ')}));

/** Auditoria mais estrita que o comparador geral: texto exato e data numérica real. */
export function conferirValor(campo: string, obtido: unknown, esperado: unknown): boolean {
  if (esperado === null) return obtido === null || obtido === undefined || obtido === '';
  if (campo === 'DT_LCMTO') {
    if (typeof obtido !== 'number' || !Number.isFinite(obtido)) return false;
    return new Date(Date.UTC(1899,11,30)+Math.round(obtido)*86400000).toISOString().slice(0,10) === esperado;
  }
  if (typeof esperado === 'number') return typeof obtido === 'number' && Number.isFinite(obtido) && Math.abs(obtido-esperado) <= (/^VL_/.test(campo) ? .01 + Number.EPSILON : 0);
  return typeof obtido === 'string' && obtido === esperado;
}
export function statusCampo(comparacoes: ComparacaoAuditada[]): StatusConformidade {
  return comparacoes.some(c=>c.status==='FALHA') ? 'FALHA' : !comparacoes.length || comparacoes.some(c=>c.status==='PARCIAL') ? 'PARCIAL' : 'OK';
}
export function ordenarLacunas(xs: Lacuna[]): Lacuna[] { return [...xs].sort((a,b)=>b.campos.length-a.campos.length || a.id.localeCompare(b.id)); }
export function resumoConformidade(r: RelatorioConformidade) {
  return {ok:r.campos.filter(c=>c.status==='OK').length,parcial:r.campos.filter(c=>c.status==='PARCIAL').length,falha:r.campos.filter(c=>c.status==='FALHA').length};
}
export function mostrarValor(v: unknown): string { return v == null || v === '' ? 'vazio' : typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v); }
const esc = (s: string) => s.replace(/\|/g,'\\|').replace(/\n/g,'<br>');
export function relatorioMarkdown(r: RelatorioConformidade): string {
  const s=resumoConformidade(r);
  return [`# Conformidade do ROA — P12.1`, `Data: ${r.data} · Código auditado: ${r.versao}`, `Comando: \`${r.comando}\``, `32 campos: ${s.ok} OK / ${s.parcial} PARCIAL / ${s.falha} FALHA. Filtro: ${r.filtro.status}.`, ...r.metodologia,
    ...(r.evolucao ? ['\n## Antes e depois — primeira correção aprovada', `Retrato original preservado: ${r.evolucao.dataAntes} · ${r.evolucao.versaoAntes}.`, `Escopo da correção: ${r.evolucao.escopo.join(', ')} — somente tipos de saída.`, `Antes: ${JSON.stringify(r.evolucao.resumoAntes)}. Depois: ${JSON.stringify(r.evolucao.resumoDepois)}. Os novos casos e complementos de Luis estão separados das correções.`, '|Campo|Caso|Antes|Depois|Esperado|Status antes → depois|Motivo|', '|---|---|---|---|---|---|---|', ...r.evolucao.comparacoes.map(x=>`|${x.campo}|${x.caso}|${esc(mostrarValor(x.antes))}|${esc(mostrarValor(x.depois))}|${esc(mostrarValor(x.esperado))}|${x.statusAntes} → ${x.statusDepois}|${esc(x.motivo)}|`)] : []),
    `\n## Tipos T1–T14`, `|Tipo|${CAMADAS.map(c=>ROTULOS_CAMADA[c]).join('|')}|Vínculo automático|Limite|`, '|---|---|---|---|---|---|---|---|---|',
    ...r.tipos.map(t=>`|${t.id} ${t.nome}|${CAMADAS.map(c=>t.camadas[c]).join('|')}|${t.vinculo}|${esc(t.limite)}|`),
    ...r.tipos.map(t=>`\n${t.id}: ${CAMADAS.map(c=>`${ROTULOS_CAMADA[c]}: ${t.evidencias[c]}`).join('; ')}`),
    '\n## Campos e valores', '|#|Campo|Tipos|Editor|IA (suporte)|Perfil|Vínculo|Status|Obtido × esperado|Causa / arquivo a revisar|','|---|---|---|---|---|---|---|---|---|---|',
    ...r.campos.map(c=>`|${c.numero}|${c.campo}|${c.tipos.join(', ')}|${c.editor}|${c.ia}|${c.perfil}|${c.vinculo}|${c.status}|${esc(c.comparacoes.map(x=>`${x.caso}: ${mostrarValor(x.obtido)} × ${mostrarValor(x.esperado)} (${x.status}${x.nota?`; ${x.nota}`:''})`).join('\n'))}|${esc(c.causa+' / '+c.ajustar)}|`),
    `Filtro: ${JSON.stringify(r.filtro)}`, '\n## Perfil e vínculo automático', JSON.stringify(r.p11), '\n## Bordas', ...r.bordas.map(b=>`- ${b.status} — ${b.nome}: ${b.evidencia}`),
    '\n## IA simulada', `${r.ia.rotulo}: ${r.ia.suportados}/${r.ia.total} contratos aceitos. Não é acerto de modelo. IA real: não executada (opção desligada, até 6 chamadas apenas após autorização).`, r.ia.contexto,
    '\n## Gabarito oficial', JSON.stringify(r.gabarito), 'Comparador existente ignora IDE_RO_ANALITICO; a sequência é conferida separadamente nos casos C1–C12. Divergências dos casos não mudam o gabarito.',
    r.evolucao ? '\n## Lacunas por impacto — demais correções não executadas' : '\n## Lacunas por impacto — nenhuma correção aplicada', ...ordenarLacunas(r.lacunas).map(l=>`\n### ${l.id} — ${l.titulo}\n${l.campos.length} campo(s): ${l.campos.join(', ')} · ${l.impacto}\n${l.evidencia}\nPróxima ação: ${l.sugestao}\nSituação: ${l.situacao}`),
    '\n## Impressões digitais dos arquivos auditados', ...Object.entries(r.fontes).map(([p,h])=>`- ${p}: ${h}`), '\n## Evidência bruta da auditoria', '```text', r.bruto, '```', '\n## Suíte completa', '```text',r.suite,'```',
  ].join('\n');
}
export function relatorioExcel(r: RelatorioConformidade): Uint8Array {
  const wb=XLSX.utils.book_new();
  const aba=(nome:string,linhas:unknown[][])=>XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(linhas),nome);
  aba('Resumo',[['Conformidade do ROA — P12.1'],['Data',r.data],['Versão',r.versao],['Comando',r.comando],['Campos',JSON.stringify(resumoConformidade(r))],['Filtro',r.filtro.status],['IA',r.ia.rotulo],['Contratos aceitos',`${r.ia.suportados}/${r.ia.total}`],['IA real','Não executada'],['Gabarito',r.gabarito.percentual],['Ignorados no comparador',r.gabarito.ignorados.join(', ')],...r.metodologia.map(m=>[m])]);
  if (r.evolucao) aba('Antes e depois', [['Correção aprovada',r.evolucao.escopo.join(', ')],['Versão anterior',r.evolucao.versaoAntes],['Antes',JSON.stringify(r.evolucao.resumoAntes)],['Depois',JSON.stringify(r.evolucao.resumoDepois)],['Campo','Caso','Antes','Depois','Esperado','Status antes','Status depois','Motivo'],...r.evolucao.comparacoes.map(x=>[x.campo,x.caso,mostrarValor(x.antes),mostrarValor(x.depois),mostrarValor(x.esperado),x.statusAntes,x.statusDepois,x.motivo])]);
  aba('Tipos',[['Tipo','Nome',...CAMADAS.map(c=>ROTULOS_CAMADA[c]),'Vínculo','Limite'],...r.tipos.map(t=>[t.id,t.nome,...CAMADAS.map(c=>t.camadas[c]),t.vinculo,t.limite])]);
  aba('Campos',[['#','Campo','Tipos','Editor','IA suporte','Perfil','Vínculo','Status','Descrição','Causa','Arquivo/função'],...r.campos.map(c=>[c.numero,c.campo,c.tipos.join(', '),c.editor,c.ia,c.perfil,c.vinculo,c.status,c.descricao,c.causa,c.ajustar])]);
  aba('Valores',[['Campo','Caso','Obtido','Esperado','Status','Nota'],...r.campos.flatMap(c=>c.comparacoes.map(x=>[c.campo,x.caso,mostrarValor(x.obtido),mostrarValor(x.esperado),x.status,x.nota])),['Filtro',r.filtro.caso,mostrarValor(r.filtro.obtido),mostrarValor(r.filtro.esperado),r.filtro.status,r.filtro.nota]]);
  aba('Lacunas',[['ID','Lacuna','Campos afetados','Quantidade','Impacto no gabarito','Evidência','Sugestão não aplicada','Situação'],...ordenarLacunas(r.lacunas).map(l=>[l.id,l.titulo,l.campos.join(', '),l.campos.length,l.impacto,l.evidencia,l.sugestao,l.situacao])]);
  aba('Bordas',[['Caso','Status','Evidência'],...r.bordas.map(b=>[b.nome,b.status,b.evidencia])]);
  aba('Evidências',[['Camada / arquivo','Evidência / SHA-256'],...r.tipos.flatMap(t=>CAMADAS.map(c=>[`${t.id} ${c}`,t.evidencias[c]])),...Object.entries(r.fontes),['Perfil',JSON.stringify(r.p11)],['Contexto IA',r.ia.contexto],['Saída bruta',r.bruto.slice(0,32000)],['Suíte',r.suite.slice(0,32000)]]);
  return new Uint8Array(XLSX.write(wb,{type:'array',bookType:'xlsx'}) as ArrayBuffer);
}

/** Relatório isolado de T10: preserva os retratos anteriores e os esperados literais. */
export function relatorioT10Markdown(r: ValidacaoT10): string {
  const tabela = (campos: ValidacaoT10['campos']) => ['|Campo|Caso|Antes|Depois|Esperado|Status antes → depois|','|---|---|---|---|---|---|',...campos.flatMap(c=>c.comparacoes.map(x=>`|${c.campo}|${x.caso}|${esc(mostrarValor(x.antes))}|${esc(mostrarValor(x.depois))}|${esc(mostrarValor(x.esperado))}|${x.statusAntes} → ${x.statusDepois}|`))];
  const placar = (campos: ValidacaoT10['campos'], lado: 'statusAntes'|'statusDepois') => ['OK','PARCIAL','FALHA'].map(s=>`${campos.filter(c=>c[lado]===s).length} ${s}`).join(' / ');
  return ['# ROA — correção isolada T10 (não ativa)',`Data: ${r.data}`,'Somente campos 6 CD_NG, 7 CD_CA e 10 UNIDADE. Versão de origem preservada. Nenhuma ativação ou reprocessamento realizado.',
    '## Versão vigente no Lovable Cloud → rascunho T10',`Antes: ${placar(r.campos,'statusAntes')}. Depois: ${placar(r.campos,'statusDepois')}. Esperados CD_NG/CD_CA corrigidos por Luis para TEXTO; comparação estrita inclusive no tipo. O perfil Cloud permanece intacto e suas saídas textuais não são divergências.`,...tabela(r.campos),
    '## Contrato local preservado — esperado oficial textual',`Antes: ${placar(r.camposContratoLocal??[],'statusAntes')}. Depois: ${placar(r.camposContratoLocal??[],'statusDepois')}. Semente local corrigida exclusivamente em CD_NG/CD_CA para texto; valores e tipos comparados estritamente. Não houve substituição nem migração do perfil Cloud.`,...tabela(r.camposContratoLocal??[]),
    '## T10 nas seis camadas','Schema, editor, execução, descrição, prompt/contrato e perfil: suporte verificado com chave simples/composta, curinga, prioridade exata, ausência e premissa encontrada. IA simulada é verificação de suporte no prompt/contrato, não acerto do modelo. IA real não executada.',
    '## Gabarito após exportação e releitura',...r.gabaritos.map(g=>`- ${g.perfil}: ${g.percentual}%; relido ${g.relido}%; ${g.linhas} linhas. Comparação por TXT_DOC, ignora IDE.`),
    '## Remoções controladas (nenhuma tabela salva foi alterada)',...r.remocoes.map(x=>`- Natureza ${x.natureza}: ${x.linhas} linhas sem mapeamento, valor afetado ${x.valor.toLocaleString('pt-BR',{minimumFractionDigits:2})}; códigos vazios e linha preservada.`),
    '## Dependências — não implementadas',...r.dependencias.map(x=>`- ${x}`),'## Suíte',r.suite,`Suíte verde: ${r.suiteVerde?'Sim':'Ainda não verificada'}`,'## Definições verificadas',`Origem SHA-256: ${r.origemHash}`,`T10 SHA-256: ${r.t10Hash}`].join('\n');
}

export function relatorioT10Excel(r: ValidacaoT10): Uint8Array {
  const wb=XLSX.utils.book_new();
  const aba=(nome:string,linhas:unknown[][])=>XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(linhas),nome);
  const valores=(cs:ValidacaoT10['campos'])=>[['Campo','Caso','Antes','Depois','Esperado','Status antes','Status depois'],...cs.flatMap(c=>c.comparacoes.map(x=>[c.campo,x.caso,mostrarValor(x.antes),mostrarValor(x.depois),mostrarValor(x.esperado),x.statusAntes,x.statusDepois]))];
  aba('Resumo',[['ROA — T10 não ativa'],['Data',r.data],['Escopo','CD_NG, CD_CA e UNIDADE'],['Suíte',r.suite],['Origem SHA-256',r.origemHash],['T10 SHA-256',r.t10Hash],['IA','Suporte no prompt/contrato; não acerto. Real não executada.'],...r.campos.map(c=>[c.campo,c.statusAntes,c.statusDepois])]);
  aba('Cloud antes e depois',valores(r.campos));aba('Contrato local',valores(r.camposContratoLocal??[]));
  aba('Gabarito',[['Versão explicitamente selecionada','Percentual','Após exportação e releitura','Linhas'],...r.gabaritos.map(g=>[g.perfil,g.percentual,g.relido,g.linhas])]);
  aba('Sem mapeamento',[['Natureza removida em memória','Linhas','Valor afetado'],...r.remocoes.map(x=>[x.natureza,x.linhas,x.valor])]);
  aba('Dependências',[['Não implementar nesta etapa'],...r.dependencias.map(x=>[x])]);
  return new Uint8Array(XLSX.write(wb,{type:'array',bookType:'xlsx'}) as ArrayBuffer);
}


/** Isolated T13 audit: strict type failures remain visible; no activation claim. */
export function relatorioT13Markdown(r: ValidacaoT13): string {
  const placar = (lado: 'statusAntes' | 'statusDepois') => ['OK','PARCIAL','FALHA'].map(s => `${r.campos.filter(c => c[lado] === s).length} ${s}`).join(' / ');
  return ['# ROA — T13 · v3 não ativa', `Data: ${r.data}`, 'Origem v2 vigente; destino v3 não ativo. Nenhum perfil anterior substituído. Sem ativação, IA ou reprocessamento.',
    `Placar estrito dos 11 campos: ${placar('statusAntes')} → ${placar('statusDepois')}.`,
    'A condição T13 foi verificada separadamente: fora de NG 1/2 os campos materiais ficam nulos; Cod_UAR só NG 1; QTD é zero só em NG 3/4/5/6 e nula para NG vazio. Tipos herdados divergentes não foram corrigidos nem tratados como OK.',
    `Suíte: ${r.suite}`, `SHA-256 origem: ${r.origemHash}`, `SHA-256 destino: ${r.destinoHash}`,
    '\n## Antes e depois por campo e caso', '|Campo|Caso|Antes|Depois|Esperado|Status antes|Status depois|', '|---|---|---|---|---|---|---|',
    ...r.campos.flatMap(c => c.comparacoes.map(x => `|${c.campo}|${esc(x.caso)}|${esc(mostrarValor(x.antes))}|${esc(mostrarValor(x.depois))}|${esc(mostrarValor(x.esperado))}|${x.statusAntes}|${x.statusDepois}|`)),
    '\n## Gabarito e exportação/releitura', ...r.gabaritos.map(g => `- ${g.perfil}: ${g.percentual}% / releitura ${g.relido}% / ${g.linhas} linhas.`),
    '\n## Tipos reais de células exportadas', '|Versão|Campo|Texto|Número|Vazio|Amostras|', '|---|---|---|---|---|---|',
    ...(r.celulas ?? []).map(c => `|${c.perfil}|${c.campo}|${c.texto}|${c.numero}|${c.vazio}|${esc(c.amostras)}|`),
    '\n## Dependências — não corrigidas', ...r.dependencias.map(d => `- ${d}`),
  ].join('\n');
}
export function relatorioT13Excel(r: ValidacaoT13): Uint8Array {
  const wb = XLSX.utils.book_new();
  const aba = (nome: string, linhas: unknown[][]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(linhas), nome);
  aba('Resumo', [['T13 — v3 não ativa'], ['Origem','v2 vigente'], ['Destino','v3 não ativa'], ['Data',r.data], ['Suíte',r.suite], ['Origem SHA-256',r.origemHash], ['Destino SHA-256',r.destinoHash], ['Campo','Antes','Depois'], ...r.campos.map(c => [c.campo,c.statusAntes,c.statusDepois])]);
  aba('Antes e depois', [['Campo','Caso','Antes','Depois','Esperado','Status antes','Status depois'], ...r.campos.flatMap(c => c.comparacoes.map(x => [c.campo,x.caso,mostrarValor(x.antes),mostrarValor(x.depois),mostrarValor(x.esperado),x.statusAntes,x.statusDepois]))]);
  aba('Gabarito', [['Versão','Percentual','Após exportar e reler','Linhas'], ...r.gabaritos.map(g => [g.perfil,g.percentual,g.relido,g.linhas])]);
  aba('Tipos das células', [['Versão','Campo','Texto','Número','Vazio','Amostras'], ...(r.celulas ?? []).map(c => [c.perfil,c.campo,c.texto,c.numero,c.vazio,c.amostras])]);
  aba('Dependências', [['Pendências preservadas'], ...r.dependencias.map(d => [d])]);
  return new Uint8Array(XLSX.write(wb, { type:'array', bookType:'xlsx' }) as ArrayBuffer);
}

/** Separate evidence for output types; no previous report or activation validation is replaced. */
export function relatorioTiposROAMarkdown(r: RelatorioTiposROA): string {
  const placar = (lado: 'statusAntes' | 'statusDepois') => ['NR_TUC','COD_ITEM'].map(campo => `${campo}: ${r.comparacoes.some(c => c.campo === campo && c[lado] === 'FALHA') ? 'FALHA' : 'OK'}`).join(' · ');
  return ['# ROA — v4 não ativa · tipos de saída e auditoria estrita', `Data: ${r.data}`, `Vigente: v${r.vigente}. Origem v3 não ativa; v4 não ativa. Sem ativação, IA ou reprocessamento.`,
    'A v4 altera somente tipoSaida de NR_TUC e COD_ITEM para texto. Condições T13, passos, motor, exportador, avisos, filtro T14 e versões anteriores preservados.',
    `Suíte: ${r.suite}`, `Casos estritos v3 → v4: ${placar('statusAntes')} → ${placar('statusDepois')}.`,
    '\n## Hashes das versões anteriores (preservados)', '|Versão|MD5 definição|MD5 validação|', '|---|---|---|', ...r.hashes.map(h => `|v${h.versao}|${h.definicao}|${h.validacao ?? 'sem validação'}|`),
    '\n## Contrato único — todas as 32 colunas', 'Classificação auditada para validação de Luis. "Codigo da Natureza dos Gasto" é a coluna auxiliar numérica presente no ROA do pacote. Nenhuma coluna omitida.', '|Coluna|Classificação|', '|---|---|', ...CONTRATO_TIPOS_ROA.map(c => `|${c.campo}|${c.tipo}|`),
    '\n## Antes e depois — casos e tipos', '|Caso|Campo|V3|V4|Esperado|Status v3|Status v4|', '|---|---|---|---|---|---|---|', ...r.comparacoes.map(c => `|${c.caso}|${c.campo}|${esc(mostrarValor(c.antes))}|${esc(mostrarValor(c.depois))}|${esc(mostrarValor(c.esperado))}|${c.statusAntes}|${c.statusDepois}|`),
    '\n## Gabarito — valores, não tipos', ...r.gabaritos.map(g => `- ${g.versao}: ${g.antes}% antes de exportar; ${g.relido}% após exportar/reler; ${g.linhas} linhas.`),
    '\n## Placar das 32 colunas por versão', ...r.gabaritos.map(g => { const cs = r.celulas.filter(c => c.versao === g.versao); return `- ${g.versao}: ${cs.filter(c => c.status === 'OK').length} OK / ${cs.filter(c => c.status === 'FALHA').length} FALHA / ${cs.filter(c => c.status === 'SEM DADOS').length} SEM DADOS.`; }),
    '\n## Tipos reais exportados por versão e coluna', 'Texto exige célula textual real, não apenas formato @. Número exige célula numérica finita. Data exige serial válido e formato de data, com releitura adicional como data. SEM DADOS não significa 100% de tipo. Para colunas vazias, corretas é a quantidade de vazios esperados. Espaços nas pontas são contados separadamente, sem alterar valores.',
    '|Versão|Campo|Esperado|Linhas|Preenchidas|Corretas|Vazias|Divergentes|Espaços nas pontas|Status|', '|---|---|---|---|---|---|---|---|---|---|', ...r.celulas.map(c => `|${c.versao}|${c.campo}|${c.esperado}|${c.total}|${c.preenchidas}|${c.corretas}|${c.vazias}|${c.divergentes}|${c.espacos}|${c.status}|`),
    '\n## Amostras de divergência e espaços', ...r.celulas.filter(c => c.amostras.length || c.amostrasEspacos.length || c.colunaAusente).map(c => `- ${c.versao} / ${c.campo}: ${c.colunaAusente ? 'coluna ausente — FALHA' : [...c.amostras,...c.amostrasEspacos].map(a => `${a.celula}; TXT_DOC=${JSON.stringify(a.documento)}; valor=${JSON.stringify(a.valor)}; tipo=${a.tipoObtido}; formato=${a.formato}; ${a.motivo}`).join(' | ')}`),
    '\n## Limites e dependências — não corrigidas', ...r.dependencias.map(d => `- ${d}`),
  ].join('\n');
}

export function relatorioTiposROAExcel(r: RelatorioTiposROA): Uint8Array {
  const wb = XLSX.utils.book_new();
  const aba = (nome: string, linhas: unknown[][], larguras: number[]) => {
    const ws = XLSX.utils.aoa_to_sheet(linhas); ws['!cols'] = larguras.map(wch => ({ wch }));
    if (ws['!ref']) ws['!autofilter'] = { ref: ws['!ref'] };
    XLSX.utils.book_append_sheet(wb, ws, nome);
  };
  aba('Resumo', [['V4 não ativa — somente dois tipos'], ['Vigente',r.vigente], ['Origem',3], ['Data',r.data], ['Suíte',r.suite], ['Ativação','Não executada; sem controle de ativação'], ['Alterações','tipoSaida texto apenas NR_TUC/COD_ITEM'], ['Versão','Colunas OK','Colunas FALHA','SEM DADOS'], ...r.gabaritos.map(g => { const cs = r.celulas.filter(c => c.versao === g.versao); return [g.versao,cs.filter(c => c.status === 'OK').length,cs.filter(c => c.status === 'FALHA').length,cs.filter(c => c.status === 'SEM DADOS').length]; })], [35,100,20,20]);
  aba('Contrato 32 colunas', [['Coluna','Classificação'], ...CONTRATO_TIPOS_ROA.map(c => [c.campo,c.tipo])], [35,22]);
  aba('Antes e depois', [['Caso','Campo','V3','V4','Esperado','Status v3','Status v4'], ...r.comparacoes.map(c => [c.caso,c.campo,mostrarValor(c.antes),mostrarValor(c.depois),mostrarValor(c.esperado),c.statusAntes,c.statusDepois])], [22,22,25,25,25,18,18]);
  aba('Gabarito', [['Versão','Antes de exportar (%)','Após exportar e reler (%)','Linhas'], ...r.gabaritos.map(g => [g.versao,g.antes,g.relido,g.linhas])], [28,25,28,18]);
  aba('Tipos das células', [['Versão','Coluna','Tipo esperado','Linhas','Preenchidas','Corretas','Vazias','Divergentes','Espaços nas pontas','Status'], ...r.celulas.map(c => [c.versao,c.campo,c.esperado,c.total,c.preenchidas,c.corretas,c.vazias,c.divergentes,c.espacos,c.status])], [28,35,18,15,15,15,15,15,22,18]);
  aba('Amostras', [['Versão','Coluna','Célula','TXT_DOC','Valor','Tipo obtido','Formato','Motivo'], ...r.celulas.flatMap(c => [...c.amostras,...c.amostrasEspacos].map(a => [c.versao,c.campo,a.celula,a.documento,mostrarValor(a.valor),a.tipoObtido,a.formato,a.motivo]))], [28,28,15,62,30,18,24,65]);
  aba('Hashes anteriores', [['Versão','MD5 definição','MD5 validação'], ...r.hashes.map(h => [h.versao,h.definicao,h.validacao ?? 'sem validação'])], [15,40,40]);
  aba('Dependências', [['Limites/dependências preservados'], ...r.dependencias.map(d => [d])], [120]);
  return new Uint8Array(XLSX.write(wb, { type:'array', bookType:'xlsx' }) as ArrayBuffer);
}
