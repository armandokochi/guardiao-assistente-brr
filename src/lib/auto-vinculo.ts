/** Motor determinístico local: diagnostica e preenche apenas lacunas; nunca aprova. */
import { montarDerivada, paresLigacao, temPreenchimento, type ColunaDerivada, type Fonte, type ItemMapa, type Juncao } from './formatacao';
import type { AbaLayout, ColunaLayout } from './layout-aneel';
import { paraSerialData, tipoSugerido } from './tipos-saida';
import { normalizarNome, normalizarIdentificador, sinonimosCampo, tokensNome } from './sinonimos-vinculo';

type Confianca = 'alta' | 'media' | 'baixa';
export type CampoAutomatico = { codigo: string; fonte: string; coluna: string; confianca: Confianca; evidencia: string; exemplos: string[]; situacao: 'Ligado' | 'Atenção' | 'Pendente' | 'Preservado' };
export type BaseAutomatica = { fonte: string; pontos: number; reconhecidos: number; registros: number; chave: string; motivo: string; amostra?: AmostraVinculo };
export type LigacaoAutomatica = { fonte: string; chaveBase: string; chaveFonte: string; cobertura: number; casadas: number; naoCasadas: number; casadasBase: number; naoCasadasBase: number; unica: boolean; criada: boolean; motivo: string; amostra?: AmostraVinculo };
/** Presente só quando a medição usou amostra: unicidade nunca é "confirmada" por ela. */
export type AmostraVinculo = { lidas: number; total: number };
export type RelatorioVinculo = { base: string; baseSugerida: string; bases: BaseAutomatica[]; campos: CampoAutomatico[]; ligacoes: LigacaoAutomatica[]; naoUsadas: string[] };
export type ResultadoVinculo = { juncao: Juncao; mapa: ItemMapa[]; relatorio: RelatorioVinculo };
const texto = (v: unknown): string => v == null ? '' : v instanceof Date ? v.toISOString().slice(0,10) : String(v).trim();
/** Acima deste tamanho, cobertura e unicidade são estimadas por amostra espalhada (memória limitada). */
export const LIMITE_AMOSTRA_VINCULO = 50_000;
/** Total de linhas do lote acima do qual a página pode ficar sem memória nas etapas seguintes. */
export const LIMITE_LINHAS_LOTE = 1_500_000;
export function amostraVinculo(total: number, limite = LIMITE_AMOSTRA_VINCULO): AmostraVinculo | undefined { return total > limite ? { lidas: limite, total } : undefined; }
export function textoAmostra(a: AmostraVinculo): string { return `estimado por amostra de ${a.lidas.toLocaleString('pt-BR')} de ${a.total.toLocaleString('pt-BR')} linhas`; }
/** Linhas espalhadas (do início ao fim), sem copiar a lista inteira. */
function linhasAmostra(f: Fonte, limite = LIMITE_AMOSTRA_VINCULO): Fonte['linhas'] {
  const n = f.linhas.length; if (n <= limite) return f.linhas;
  const out = new Array(limite); for (let k = 0; k < limite; k++) out[k] = f.linhas[Math.floor(k * n / limite)]; return out;
}
/** Valores distintos da coluna em todas as linhas: um único conjunto, sem lista por linha. */
function conjuntoCompleto(f: Fonte, valor: (l: Fonte['linhas'][number]) => string): Set<string> {
  const s = new Set<string>(); for (const l of f.linhas) { const v = valor(l); if (v) s.add(v); } return s;
}
export function avaliarVolumeLote(fontes: Pick<Fonte, 'linhas'>[], limite = LIMITE_LINHAS_LOTE): { total: number; excede: boolean; mensagem: string } {
  const total = fontes.reduce((t, f) => t + f.linhas.length, 0), excede = total > limite;
  const mi = total >= 1_000_000 ? `~${(total / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} milhões de linhas` : `${total.toLocaleString('pt-BR')} linhas`;
  return { total, excede, mensagem: excede ? `Lote com ${mi} (limite seguro: ${limite.toLocaleString('pt-BR')}); processe o movimento por partes. Os arquivos lidos foram preservados.` : '' };
}
/** Verificação completa (todas as linhas) das chaves de busca escolhidas; um conjunto por ligação. */
export function verificarChavesLigacoes(fontes: Fonte[], juncao: Juncao): { fonte: string; chave: string; linhas: number; vazias: number; repetidas: number; exemplos: string[] }[] {
  return juncao.ligacoes.flatMap((l) => {
    const f = fontes.find((x) => x.id === l.fonte); if (!f) return [];
    const cols = paresLigacao(l).map(([, c]) => c);
    const der = new Map((juncao.derivadas ?? []).filter((d) => d.fonte === f.id && cols.includes(d.nome)).map((d) => [d.nome, d] as const));
    const vistos = new Set<string>(), exemplos: string[] = []; let vazias = 0, repetidas = 0;
    for (const linha of f.linhas) {
      const partes = cols.map((c) => { const d = der.get(c); return texto(d ? montarDerivada(linha, d) : linha[c]); });
      if (partes.some((p) => !p)) { vazias++; continue; }
      const k = partes.join(' + ');
      if (vistos.has(k)) { repetidas++; if (exemplos.length < 10 && !exemplos.includes(k)) exemplos.push(k); } else vistos.add(k);
    }
    return [{ fonte: f.id, chave: cols.join(' + '), linhas: f.linhas.length, vazias, repetidas, exemplos }];
  });
}
function numero(v: unknown): number { return typeof v === 'number' ? v : Number(texto(v).replace(/R\$|\s/g,'').replace(/\.(?=\d{3}(?:\D|$))/g,'').replace(',','.')); }
function amostra(f: Fonte, coluna: string): unknown[] {
  const out: unknown[] = [], passo = Math.max(1, Math.floor(f.linhas.length / 200));
  for (let i=0;i<f.linhas.length && out.length<200;i+=passo) { const v=f.linhas[i]?.[coluna]; if(texto(v)) out.push(v); }
  return out;
}
function compatibilidade(c: ColunaLayout, coluna: string, valores: unknown[]): { taxa: number; tipo: string } {
  let tipo: string = tipoSugerido(c) ?? 'texto';
  if (/cnpj/i.test(c.codigo)) tipo='CNPJ';
  else if (/^NR_A[1-6]$/i.test(c.codigo)) tipo='código de 2 dígitos';
  const testar = (v: unknown) => {
    if(tipo==='CNPJ') return /^\d{14}$/.test(texto(v).replace(/[.\/-]/g,''));
    if(tipo==='código de 2 dígitos') return /^\d{1,2}$/.test(texto(v));
    if(tipo==='data') return v instanceof Date || (typeof v==='number' ? /data|date|dt/i.test(coluna) && v>20000 && v<100000 : /^\d{4}-\d{2}-\d{2}|^\d{1,2}\/\d{1,2}\/\d{4}$/.test(texto(v)) && paraSerialData(v)!==null);
    if(tipo==='decimal'||tipo==='inteiro') return Number.isFinite(numero(v)) && (tipo!=='inteiro'||Number.isInteger(numero(v)));
    return true;
  };
  return {taxa:valores.length ? valores.filter(testar).length/valores.length : 1,tipo};
}
type Candidato = { fonte: Fonte; coluna: string; pontos: number; taxa: number; motivo: string; valores: unknown[]; tipo: string; exato: boolean };
function candidatos(c: ColunaLayout, d: AbaLayout, fontes: Fonte[], cache: Map<string, unknown[]>): Candidato[] {
  const nomes=[c.codigo,c.codigoOficial??c.codigo,c.nome].map(normalizarNome), aliases=sinonimosCampo(d.aba,c.codigo).map(normalizarNome);
  const ct = [...new Set([...tokensNome(c.nome),...tokensNome(c.codigo)])];
  return fontes.flatMap(f=>f.colunas.flatMap(coluna=>{
    const n=normalizarNome(coluna), equivalente=nomes.includes(n)||[c.codigo,c.codigoOficial??c.codigo,c.nome].some(nome=>normalizarIdentificador(nome)===normalizarIdentificador(coluna)), exato=equivalente||aliases.includes(n);
    const ft=tokensNome(coluna), comuns=ct.filter(t=>ft.includes(t)).length, similaridade=comuns/Math.max(ct.length,ft.length,1);
    if(!exato && similaridade<0.5) return [];
    const k=`${f.id}\0${coluna}`; let valores=cache.get(k); if(!valores){valores=amostra(f,coluna);cache.set(k,valores);}
    const comp=compatibilidade(c,coluna,valores);
    return [{fonte:f,coluna,pontos:((exato?100:similaridade*65)+(aliases.includes(normalizarNome(coluna))&&!/__\d+$/.test(coluna)&&valores.length?5:0))*comp.taxa,taxa:comp.taxa,motivo:aliases.includes(n)?'Sinônimo conhecido':equivalente?'Nome equivalente':'Similaridade por tokens',valores,tipo:comp.tipo,exato}];
  })).sort((a,b)=>b.pontos-a.pontos||b.valores.length-a.valores.length||a.fonte.id.localeCompare(b.fonte.id)||a.coluna.localeCompare(b.coluna));
}
function valoresChave(f: Fonte, coluna: string): string[] { return linhasAmostra(f).map(l=>texto(l[coluna])); }
const chaveCandidata=(c:string)=>/chave|^(id|ide|cod|codigo|num)(_|[A-Z])|^codmat$/i.test(c);
function unica(valores: string[]): boolean { return valores.length>0 && valores.every(Boolean) && new Set(valores).size===valores.length; }
/** Cobertura é da fonte de busca; também relata a cobertura da base, que pode ser maior. */
export function medirLigacao(fonte: string, chaveBase: string, chaveFonte: string, base: string[], busca: string[], minimo=0.9, completos?: {base:Set<string>;busca:Set<string>;amostra:AmostraVinculo}): LigacaoAutomatica {
  const b=completos?.base??new Set(base.filter(Boolean)), f=completos?.busca??new Set(busca.filter(Boolean));
  const casadas=busca.filter(v=>v!==''&&b.has(v)).length, casadasBase=base.filter(v=>v!==''&&f.has(v)).length;
  const cobertura=busca.length?casadas/busca.length:0, u=unica(busca);
  return {fonte,chaveBase,chaveFonte,cobertura,casadas,naoCasadas:busca.length-casadas,casadasBase,naoCasadasBase:base.length-casadasBase,unica:u,criada:u&&cobertura>=minimo,...(completos?{amostra:completos.amostra}:{}),motivo:(m=>completos?`${m.replace(/^Chave única e cobertura suficiente/,'Chave única na amostra; verificação completa na Prévia · cobertura suficiente')} · ${textoAmostra(completos.amostra)}`:m)(!u?'Chave vazia ou duplicada na fonte de busca':cobertura<minimo?`Cobertura abaixo de ${Math.round(minimo*100)}%`:'Chave única e cobertura suficiente')};
}
function detectarLigacoes(base: Fonte, fontes: Fonte[], minimo: number) {
  const ligacoes: Juncao['ligacoes']=[], derivadas: ColunaDerivada[]=[], relatorios: LigacaoAutomatica[]=[];
  const cache=new Map<string,string[]>();
  const valores=(f:Fonte,c:string)=>{const k=`${f.id}\0${c}`;let v=cache.get(k);if(!v){v=valoresChave(f,c);cache.set(k,v);}return v;};
  const sets=new Map<string,Set<string>>();
  const conjunto=(f:Fonte,k:string,fn:(l:Fonte['linhas'][number])=>string)=>{const id=`${f.id}\0${k}`;let v=sets.get(id);if(!v){v=conjuntoCompleto(f,fn);sets.set(id,v);}return v;};
  const completos=(f:Fonte,cb:string,kf:string,fn:(l:Fonte['linhas'][number])=>string)=>{const a=amostraVinculo(f.linhas.length)??amostraVinculo(base.linhas.length);return a?{base:conjunto(base,cb,l=>texto(l[cb])),busca:conjunto(f,kf,fn),amostra:amostraVinculo(f.linhas.length)??a}:undefined;};
  for(const f of fontes.filter(f=>f.id!==base.id&&f.linhas.length)) {
    const propostas: {relatorio:LigacaoAutomatica;derivada?:ColunaDerivada}[]=[];
    const chave=base.colunas.find(c=>normalizarNome(c)==='chaveprimaria');
    const partes=['anoctz_lct','mesctz_lct','codorg_lct_lct','numflc_lct','numfol_lct','numlin_lct'];
    const colunas=partes.map(p=>f.colunas.find(c=>normalizarNome(c)===normalizarNome(p)));
    if(chave&&colunas.every((c):c is string=>!!c)) {
      const nome='chave_auto_vinculo';
      if(!f.colunas.includes(nome)) {
        const d:ColunaDerivada={fonte:f.id,nome,partes:[{texto:'0'},...colunas.flatMap((coluna,i)=>[...(i?[{texto:'-'}]:[]),{coluna,digitos:[4,5,5,10,5,5][i]!}])]};
        propostas.push({relatorio:medirLigacao(f.id,chave,nome,valores(base,chave),linhasAmostra(f).map(l=>texto(montarDerivada(l,d))),minimo,completos(f,chave,`\0derivada:${nome}`,l=>texto(montarDerivada(l,d)))),derivada:d});
      }
    }
    for(const cf of f.colunas.filter(c=>chaveCandidata(c)&&!partes.some(p=>normalizarNome(p)===normalizarNome(c)))) {
      const cb=base.colunas.filter(c=>normalizarNome(c)===normalizarNome(cf)||normalizarNome(cf)==='codmat'&&['codmaterial','codigomaterial'].includes(normalizarNome(c)));
      for(const c of cb) propostas.push({relatorio:medirLigacao(f.id,c,cf,valores(base,c),valores(f,cf),minimo,completos(f,c,cf,l=>texto(l[cf])))});
    }
    propostas.sort((a,b)=>Number(b.relatorio.criada)-Number(a.relatorio.criada)||Number(!!b.derivada)-Number(!!a.derivada)||b.relatorio.cobertura-a.relatorio.cobertura||b.relatorio.casadasBase-a.relatorio.casadasBase);
    const melhor=propostas[0];if(!melhor)continue;
    relatorios.push(melhor.relatorio);
    if(melhor.relatorio.criada){ligacoes.push({fonte:f.id,chaveBase:melhor.relatorio.chaveBase,chaveFonte:melhor.relatorio.chaveFonte});if(melhor.derivada)derivadas.push(melhor.derivada);}
  }
  return {ligacoes,derivadas,relatorios};
}
export function autoVincular(fontes: Fonte[], destino: AbaLayout, anterior: {juncao:Juncao;mapa:ItemMapa[]}={juncao:{base:'',ligacoes:[]},mapa:[]}, minimo=0.9, baseEscolhida?: string, reaproveitar?: RelatorioVinculo): ResultadoVinculo {
  const disponiveis=fontes.filter(f=>f.linhas.length>0), cache=new Map<string,unknown[]>();
  const porCampo=new Map(destino.colunas.map(c=>[c.codigo,candidatos(c,destino,disponiveis,cache)]));
  const maxLinhas=Math.max(1,...disponiveis.map(f=>f.linhas.length));
  const bases:BaseAutomatica[]=reaproveitar?reaproveitar.bases:disponiveis.map(f=>{
    const reconhecidos=destino.colunas.filter(c=>porCampo.get(c.codigo)?.some(p=>p.fonte.id===f.id&&p.exato&&p.taxa>=0.9)).length;
    const keys=f.colunas.filter(chaveCandidata).sort((a,b)=>Number(normalizarNome(b)==='chaveprimaria')-Number(normalizarNome(a)==='chaveprimaria'));
    const chave=keys.find(c=>unica(valoresChave(f,c)))??'';
    const pontos=60*reconhecidos/Math.max(1,destino.colunas.length)+25*f.linhas.length/maxLinhas+(chave?15:0);
    const a=amostraVinculo(f.linhas.length);
    return {fonte:f.id,pontos:Math.round(pontos*100)/100,reconhecidos,registros:f.linhas.length,chave,...(a?{amostra:a}:{}),motivo:`${reconhecidos} campos reconhecidos · ${f.linhas.length.toLocaleString('pt-BR')} registros · ${chave?(a?`chave única na amostra; verificação completa na Prévia: ${chave}`:`chave única: ${chave}`):'sem chave única candidata'}${a?` · ${textoAmostra(a)}`:''}`};
  }).sort((a,b)=>b.pontos-a.pontos||a.fonte.localeCompare(b.fonte));
  const configurado=anterior.mapa.some(m=>temPreenchimento(m)||m.revisado)||anterior.juncao.ligacoes.length>0||!!anterior.juncao.filtros?.length||!!anterior.juncao.agrupamento?.length||!!anterior.juncao.derivadas?.length;
  const baseId=baseEscolhida ?? (configurado&&anterior.juncao.base ? anterior.juncao.base : bases[0]?.fonte??anterior.juncao.base);
  const base=disponiveis.find(f=>f.id===baseId), deteccao=reaproveitar?{ligacoes:[],derivadas:[],relatorios:reaproveitar.ligacoes}:base?detectarLigacoes(base,disponiveis,minimo):{ligacoes:[],derivadas:[],relatorios:[]};
  const juncao:Juncao={...anterior.juncao,base:baseId,ligacoes:[...anterior.juncao.ligacoes,...deteccao.ligacoes.filter(l=>!anterior.juncao.ligacoes.some(a=>a.fonte===l.fonte))],...((anterior.juncao.derivadas?.length||deteccao.derivadas.length)?{derivadas:[...(anterior.juncao.derivadas??[]),...deteccao.derivadas.filter(d=>!anterior.juncao.derivadas?.some(a=>a.fonte===d.fonte&&a.nome===d.nome)&&!anterior.juncao.ligacoes.some(l=>l.fonte===d.fonte))]}:{})};
  const acessiveis=new Set([baseId,...juncao.ligacoes.map(l=>l.fonte)]), campos:CampoAutomatico[]=[];
  const mapa=destino.colunas.map(c=>{
    const ant=anterior.mapa.find(m=>m.codigo===c.codigo);
    const lista=(porCampo.get(c.codigo)??[]).filter(p=>acessiveis.has(p.fonte.id)).sort((a,b)=>b.pontos-a.pontos||Number(b.fonte.id===baseId)-Number(a.fonte.id===baseId)||b.valores.length-a.valores.length);
    const p=lista[0], segundo=lista[1];
    const ambiguo=!!p&&!!segundo&&p.fonte.id===segundo.fonte.id&&Math.abs(p.pontos-segundo.pontos)<5&&p.valores.length===segundo.valores.length&&JSON.stringify(p.valores)!==JSON.stringify(segundo.valores);
    const confianca:Confianca=!p||p.pontos<32.5?'baixa':p.exato&&p.taxa>=0.9&&!ambiguo?'alta':'media';
    const evidencia=p?`${p.motivo} · tipo: ${p.tipo} · ${Math.round(p.taxa*100)}% compatível na amostra${p.valores.length?'':' (sem valores preenchidos na amostra)'}${ambiguo?' · colunas ambíguas: conferir conteúdo':''}`:'Sem nome ou sinônimo compatível em fonte ligada';
    const preservar=!!ant&&(temPreenchimento(ant)||!!ant.revisado);
    campos.push({codigo:c.codigo,fonte:preservar?ant.origem?.fonte??p?.fonte.id??'':p?.fonte.id??'',coluna:preservar?ant.origem?.coluna??p?.coluna??'':p?.coluna??'',confianca,evidencia:preservar?'Configuração existente preservada':evidencia,exemplos:p?.valores.slice(0,3).map(texto)??[],situacao:preservar?'Preservado':confianca==='alta'?'Ligado':confianca==='media'?'Atenção':'Pendente'});
    if(preservar)return ant;
    return {...ant,codigo:c.codigo,origem:confianca==='alta'&&p?{fonte:p.fonte.id,coluna:p.coluna}:null,revisado:false,confianca,justificativa:`Vínculo automático: ${evidencia}${p?` · ${p.fonte.id} › ${p.coluna}`:''}`.slice(0,1000)};
  });
  const usadas=new Set([baseId,...juncao.ligacoes.map(l=>l.fonte),...mapa.flatMap(m=>m.origem?[m.origem.fonte]:[])]);
  return {juncao,mapa:[...mapa,...anterior.mapa.filter(m=>!destino.colunas.some(c=>c.codigo===m.codigo))],relatorio:{base:baseId,baseSugerida:bases[0]?.fonte??'',bases,campos,ligacoes:deteccao.relatorios,naoUsadas:fontes.filter(f=>!usadas.has(f.id)).map(f=>f.id)}};
}
