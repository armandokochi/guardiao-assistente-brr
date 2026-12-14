import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import casosFixture from './fixtures/conformidade-roa-casos.json';
import cabecalhos from './fixtures/roa-cenario-real.json';
import inventario from './fixtures/conformidade-roa-tipos.json';
import retratoOriginal from './fixtures/conformidade-roa-relatorio.json';
import { aplicarPerfil, reconhecer, codigoNorm, definicaoPerfilSchema, compararPerfis, type DefinicaoPerfil, type ValidacaoT10 } from '@/lib/perfis';
import { NOME_PERFIL_ROA, PERFIL_ROA_PADRAO, criarDefinicaoT10, criarDefinicaoTiposSaida } from '@/lib/perfil-roa-padrao';
import snapshotsTipos from './fixtures/conformidade-roa-tipos-saida-casos.json';
import origemCloud from './fixtures/conformidade-roa-perfil-cloud-origem.json';
import { preencherLayout } from '@/lib/preencher-layout';
import { autoVincular } from '@/lib/auto-vinculo';
import { consolidar, lerFontes, itemMapaSchema, type Fonte } from '@/lib/formatacao';
import { lerLayoutArquivo } from '@/lib/layout-aneel';
import { lerPlanilhaDominio, tabelaNatureza, tabelaUnidade, buscarLinha } from '@/lib/dominios';
import { descreverRegra, regraSchema, executarRegra, type Regra } from '@/lib/regras-campo';
import { GUIA_REGRAS_IA } from '@/lib/propostas-ia';
import { validarProposta, SAIDA_MAPEAMENTO } from '@/lib/validacao-proposta-ia';
import { promptDoLote } from '@/lib/sugestao-mapeamento.server';
import { compararComGabarito, lerTabelaComChave } from '@/lib/comparar-gabarito';
import { partesExportacao } from '@/lib/processamento-compacto';
import { MATRIZ_CAMPOS, compararAuditorias, conferirValor, statusCampo, ordenarLacunas, relatorioMarkdown, relatorioExcel, relatorioT10Markdown, relatorioT10Excel, type CampoAuditado, type ComparacaoAuditada, type RelatorioConformidade, type TipoAuditado, type Suporte } from '@/lib/conformidade-roa';

const fixture=(p:string)=>readFileSync(join(__dirname,'fixtures',p));
const arquivo=(p:string)=>({name:p.split('/').pop()!,arrayBuffer:async()=>Uint8Array.from(fixture(p)).buffer}) as File;
const dominios=[{...tabelaNatureza(lerPlanilhaDominio(new Uint8Array(fixture('natureza.csv')),'natureza.csv'),'natureza.csv'),id:'nat'}, {...tabelaUnidade(lerPlanilhaDominio(new Uint8Array(fixture('unidade-medida.xlsb')),'unidade-medida.xlsb','Planilha2'),'unidade-medida.xlsb'),id:'um'}];
const casos=casosFixture.casos as {id:string;entrada:Record<string,string|number|null>;esperado:Record<string,string|number|null>;avisosEsperados:string[];excluida:boolean}[];
async function fonteCaso(arquivoNome:string,linhas:Record<string,unknown>[]) {
  const a=cabecalhos.arquivos.find(x=>x.arquivo===arquivoNome)!;
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([a.cabecalhos,...linhas.map(l=>a.cabecalhos.map((c,i)=>{const duplicado=a.cabecalhos.slice(0,i).includes(c);return duplicado ? `SEGUNDO_${c}` : l[c]??null;}))]),a.aba);
  const buffer=XLSX.write(wb,{type:'array',bookType:'xlsx'}) as ArrayBuffer;
  return lerFontes({name:arquivoNome,arrayBuffer:async()=>buffer} as File);
}
async function preparar(perfil: DefinicaoPerfil = PERFIL_ROA_PADRAO) {
  const origem=casos.find(c=>c.id==='C11')!.entrada;
  const fs=(await Promise.all([
    fonteCaso('origem-65.xlsx',[{codorg_lct_lct:65,vallct_lct:1}]),
    fonteCaso('movimento-obra-odi.xlsx',casos.map(c=>c.entrada)),
    fonteCaso('materiais.xlsx',[{codmat:90283,tuc:190,tb:2,a2:2}]),
    fonteCaso('origem-86.xlsx',[origem]),
  ])).flat();
  const layout=await lerLayoutArquivo(arquivo('pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx'));
  const destino=layout.find(a=>a.aba==='ROA')!;
  const rec=reconhecer(perfil,fs,['origem-51.xlsx']);
  const config=aplicarPerfil(NOME_PERFIL_ROA,perfil,rec,fs,destino,dominios);
  const r=consolidar(fs,config.juncao,config.mapa,destino,{dominios,rastrear:12});
  return {fs,destino,rec,config,r};
}
const minSuporte=(xs:Suporte[]):Suporte=>xs.includes('Não')?'Não':xs.includes('Parcial')?'Parcial':'Sim';

async function auditar(perfil: DefinicaoPerfil = PERFIL_ROA_PADRAO) {
  const PERFIL_ROA_PADRAO = perfil;
  const {fs,destino,rec,config,r}=await preparar(perfil);
  const porCaso=new Map<string,Record<string,unknown>>();
  r.linhas.forEach(l=>{ const caso=casos.find(c=>c.entrada['chave_primaria']===l['TXT_DOC']); if(caso) porCaso.set(caso.id,l); });
  const tipos=inventario as TipoAuditado[];
  const campos:CampoAuditado[]=MATRIZ_CAMPOS.map((f,i)=>{
    const coluna=destino.colunas.find(c=>codigoNorm(c.codigo)===codigoNorm(f.campo))!;
    const m=config.mapa.find(m=>m.codigo===coluna.codigo)!;
    const comparacoes:ComparacaoAuditada[]=casos.filter(c=>Object.hasOwn(c.esperado,f.campo)).map(c=>{
      const obtido=porCaso.get(c.id)?.[coluna.codigo]??null,esperado=c.esperado[f.campo];
      return {caso:c.id,obtido,esperado,status:conferirValor(f.campo,obtido,esperado)?'OK':'FALHA',nota:''};
    });
    for(const c of casos.filter(c=>c.avisosEsperados.includes(f.campo))) {
      const aviso=r.avisos.find(a=>a.includes(coluna.codigo))??'';
      // Domain premissa status belongs to the matched lookup row; the engine exposes no per-cell premissa.
      comparacoes.push({caso:`${c.id} · aviso`,obtido:aviso||null,esperado:'Aviso específico no campo',status:aviso?'OK':'FALHA',nota:'Verificação de aviso de fallback/material sem código/premissa exigido no pedido; avisos globais não provam associação por linha.'});
    }
    const ts=f.tipos.map(id=>tipos.find(t=>t.id===id)!);
    const falhas=comparacoes.filter(c=>c.status==='FALHA');
    return {numero:i+1,campo:f.campo,tipos:f.tipos,editor:minSuporte(ts.map(t=>t.camadas.editor)),ia:minSuporte(ts.map(t=>t.camadas.ia)),perfil:m.regra||m.origem?'Sim':'Não',vinculo:'Não',status:statusCampo(comparacoes),comparacoes,descricao:m.regra?descreverRegra(m.regra):m.justificativa??'',causa:falhas.length?'Divergência observada; revisar regra declarativa, tipo oficial ou aviso. Nenhuma correção aplicada.':comparacoes.some(c=>c.status==='PARCIAL')?'Esperado não especificado para todo o cenário solicitado.':'Nenhuma divergência nos casos especificados.',ajustar:falhas.length?'src/lib/perfil-roa-padrao.ts: campos; src/lib/regras-campo.ts: executarRegra; src/lib/tipos-saida.ts: converterSaida':'—'};
  });
  // Contraprova adicional, sem alterar C4 original: a matriz exige não preencher
  // atributos de natureza 62 mesmo quando a extração contém valores residuais.
  const residual=fs.map(f=>f.arquivo==='movimento-obra-odi.xlsx'?{...f,linhas:[{...casos[3]!.entrada,tuc:190,tb:2,a2:2}]}:f);
  const residualSaida=consolidar(residual,config.juncao,config.mapa,destino,{dominios}).linhas[0]!;
  for(const nome of ['NR_TUC','UNIDADE']) {
    const c=campos.find(c=>c.campo===nome)!;
    c.comparacoes.push({caso:'C4 · borda com atributos residuais',obtido:residualSaida[nome]??null,esperado:null,status:conferirValor(nome,residualSaida[nome],null)?'OK':'FALHA',nota:'Contraprova suplementar de T13; entrada original C4 e seus esperados não foram alterados.'});
    c.status=statusCampo(c.comparacoes);
  }
  for (const caso of casosFixture.bordasSinal) {
    const fontesBorda=fs.map(f=>f.arquivo==='movimento-obra-odi.xlsx'?{...f,linhas:[caso.entrada]}:f);
    const borda=consolidar(fontesBorda,config.juncao,config.mapa,destino,{dominios});
    expect(borda.linhas).toHaveLength(1);
    for(const [nome,esperado] of Object.entries(caso.esperado)) {
      const c=campos.find(c=>c.campo===nome)!;
      const obtido=borda.linhas[0]?.[nome]??null;
      c.comparacoes.push({caso:caso.id,obtido,esperado,status:conferirValor(nome,obtido,esperado)?'OK':'FALHA',nota:'Caso suplementar aprovado por Luis, sem alteração da regra de sinal.'});
      if(nome==='QTD'||nome==='VL_TOT') {
        const aviso=borda.avisos.find(a=>a.includes('indicador D/C ausente ou inválido') && a.includes('registro nº 1 da base') && a.includes(nome) && a.includes('TXT_DOC') && a.includes(caso.id==='C13'?'encontrado: ausente':'encontrado: "X"'))??null;
        c.comparacoes.push({caso:`${caso.id} · aviso D/C`,obtido:aviso??borda.avisos.join('; '),esperado:caso.avisoEsperado,status:aviso?'OK':'FALHA',nota:'Terminologia aprovada: registro nº N da base antes de filtros, TXT_DOC, indicador e campos afetados. Esperado histórico preservado; verificação explícita do novo contrato, sem aceitar aviso genérico.'});
      }
      c.status=statusCampo(c.comparacoes);
    }
  }
  for(const nome of ['NR_A1','NR_A2','NR_A3','NR_A4','NR_A5','NR_A6']) {
    const campo=campos.find(c=>c.campo===nome)!;
    for(const id of ['C4','C5','C6','C7','C8']) {
      const obtido=porCaso.get(id)?.[nome]??null;
      campo.comparacoes.push({caso:`${id} · não-material`,obtido,esperado:null,status:conferirValor(nome,obtido,null)?'OK':'FALHA',nota:'Critério complementar aprovado: NG 3/4/5/6 deixa atributos vazios, nunca "00".'});
    }
    campo.status=statusCampo(campo.comparacoes);
  }
  const a6=campos.find(c=>c.campo==='NR_A6')!;
  a6.comparacoes.push({caso:'C1 · zero textual',obtido:porCaso.get('C1')?.['NR_A6']??null,esperado:'00',status:conferirValor('NR_A6',porCaso.get('C1')?.['NR_A6'],'00')?'OK':'FALHA',nota:'a6=0 deve ser texto "00", diferente de nulo e do número 0.'});
  a6.status=statusCampo(a6.comparacoes);
  const ide=campos.find(c=>c.campo==='IDE_RO_ANALITICO')!;
  const ids=r.linhas.map(l=>l['IDE_RO_ANALITICO']);
  const sequenciaOk=ids.every((id,i)=>id===i+1)&&new Set(ids).size===ids.length;
  ide.comparacoes.push({caso:'Sequência após filtro',obtido:ids,esperado:Array.from({length:r.linhas.length},(_,i)=>i+1),status:sequenciaOk?'OK':'FALHA',nota:'Começo em 1, incremento 1, sem repetição/lacuna; não exige igualdade com IDs históricos do gabarito.'});
  const fontesOrdenadas=fs.map(f=>f.id===config.juncao.base?{...f,linhas:[...f.linhas].reverse()}:f);
  const reordenado=consolidar(fontesOrdenadas,config.juncao,config.mapa,destino,{dominios});
  ide.comparacoes.push({caso:'Sequência após reordenar entradas',obtido:reordenado.linhas.map(l=>l['IDE_RO_ANALITICO']),esperado:Array.from({length:reordenado.linhas.length},(_,i)=>i+1),status:reordenado.linhas.every((l,i)=>l['IDE_RO_ANALITICO']===i+1)?'OK':'FALHA',nota:'Reexecutar o motor com outra ordem recalcula a sequência, sem coluna DE e sem IA.'});
  const partes=partesExportacao(Array.from({length:400001},(_,i)=>({IDE_RO_ANALITICO:i+1})),'razao-analitico');
  const inicioPartes=partes.map(p=>p.linhas[0]?.IDE_RO_ANALITICO);
  const reinicio=inicioPartes.every(id=>id===1);
  ide.comparacoes.push({caso:'Reinício por parte · premissa',obtido:inicioPartes,esperado:[1,1],status:reinicio?'OK':'PARCIAL',nota:'Premissa a confirmar com a Contabilidade. Divisão real de 400.001 linhas pelo helper existente; nenhuma renumeração implementada.'});
  ide.status=statusCampo(ide.comparacoes);
  ide.causa='Sequência atual 1..n prevalece, sem igualdade exigida com o gabarito; reinício por parte é premissa pendente, não corrigida.';
  for(const nome of ['QTD','VL_TOT'])campos.find(c=>c.campo===nome)!.causa='C10 completo tem indicador D; C13/C14 mantêm a linha e valores nulos, mas o aviso deve ser conferido literalmente com a linha, sem corrigir o motor nesta etapa.';
  campos.find(c=>c.campo==='COD_ITEM')!.causa='Tipo de saída texto corrigido por aprovação; aviso de material sem código permanece pendente.';
  campos.find(c=>c.campo==='CD_NG')!.causa='Esperado oficial TEXTO corrigido por Luis; semente local corrigida exclusivamente para texto; passos e versões Cloud preservados.';
  campos.find(c=>c.campo==='CD_CA')!.causa='Esperado oficial TEXTO corrigido por Luis; semente local textual corrigida; aviso de fallback C6 permanece pendente.';
  campos.find(c=>c.campo==='NR_TUC')!.causa='Tipo de saída texto corrigido por aprovação; condição por NG não alterada e contraprova de natureza 62 permanece divergente.';
  campos.find(c=>c.campo==='UNIDADE')!.causa='Tabela retorna a unidade/premissa, mas o perfil não limita por NG e o motor não expõe aviso de premissa por célula.';
  for(const nome of ['COD_ITEM','NR_TUC','UNIDADE','FLG_INCOR_OE'])campos.find(c=>c.campo===nome)!.perfil='Parcial';
  const pacote=(await Promise.all(['origem-65','movimento-obra-odi','materiais','origem-86','origem-51'].map(n=>lerFontes(arquivo(`pacote/DE/${n}.xlsx`))))).flat();
  const vinculo=autoVincular(pacote,destino);
  campos.forEach(c=>{const m=vinculo.mapa.find(m=>codigoNorm(m.codigo)===codigoNorm(c.campo));c.vinculo=m?.origem||m?.regra?'Parcial':'Não';});
  const recPacote=reconhecer(PERFIL_ROA_PADRAO,pacote,['origem-51.xlsx']);
  const cfgPacote=aplicarPerfil(NOME_PERFIL_ROA,PERFIL_ROA_PADRAO,recPacote,pacote,destino,dominios);
  const result=consolidar(pacote,cfgPacote.juncao,cfgPacote.mapa,destino,{dominios});
  const esperado=lerTabelaComChave(XLSX.read(fixture('pacote/PARA/PARA_ROA_GABARITO.xlsx'),{cellDates:true}),'TXT_DOC');
  const oficiais=result.linhas.map(l=>Object.fromEntries(destino.colunas.map(c=>[c.codigoOficial??c.codigo,l[c.codigo]])));
  const cmp=compararComGabarito(oficiais,esperado,{chave:'TXT_DOC',ignorar:['IDE_RO_ANALITICO']});
  const gabarito={percentual:cmp.percentual,linhas:result.linhas.length,soma:Math.round(result.linhas.reduce((s,l)=>s+Number(l['VL_TOT']??0),0)*100)/100,negativos:result.linhas.filter(l=>Number(l['VL_TOT'])<0).length,flags:result.linhas.filter(l=>String(l['FLG_INCOR_OE'])==='1').length,ignorados:['IDE_RO_ANALITICO']};
  const ausentes=fs.map(f=>f.arquivo==='movimento-obra-odi.xlsx'?{...f,colunas:f.colunas.filter(c=>c!=='vallct_lct')}:f);
  const ca=aplicarPerfil(NOME_PERFIL_ROA,PERFIL_ROA_PADRAO,reconhecer(PERFIL_ROA_PADRAO,ausentes),ausentes,destino,dominios);
  const ra=consolidar(ausentes,ca.juncao,ca.mapa,destino,{dominios});
  const desconhecido=fs.map(f=>f.arquivo==='movimento-obra-odi.xlsx'?{...f,linhas:[{...casos[0]!.entrada,chave_primaria:'FORA',codntz_lct_lct:999999}]}:f);
  const rd=consolidar(desconhecido,config.juncao,config.mapa,destino,{dominios});
  const faltaArquivo=reconhecer(PERFIL_ROA_PADRAO,ausentes.filter(f=>f.arquivo!=='origem-86.xlsx'),['origem-51.xlsx']);
  const bordas:RelatorioConformidade['bordas']=[
    {nome:'Coluna ausente (vallct_lct)',status:ra.linhas.every(l=>l['VL_TOT']===null)&&ca.faltas.some(f=>f.includes('vallct_lct'))?'OK':'FALHA',evidencia:`Campo nulo; ${ca.faltas.filter(f=>f.includes('vallct_lct')).join('; ')}. Aviso na aplicação do perfil, não no motor.`},
    {nome:'Cabeçalhos duplicados',status:'OK',evidencia:`Movimento: ${fs.find(f=>f.arquivo==='movimento-obra-odi.xlsx')?.colunas.length} colunas; codreg_ano__2 e dschis_lct__2 preservados. Teste lê os dois valores.`},
    {nome:'Nota com +',status:'OK',evidencia:'Execução suplementar do perfil com numdoc_obr = +9344 resulta em TXT_NF = "9344".'},
    {nome:'Série alfanumérica e complemento numérico',status:'OK',evidencia:'C8: série J0X; C11: dsccpm_his_lct numérico 90442 e existência composta = 1.'},
    {nome:'Natureza fora da tabela',status:rd.linhas.length===1&&rd.semMapeamento.length>0?'OK':'FALHA',evidencia:JSON.stringify({linhas:rd.linhas.length,semMapeamento:rd.semMapeamento})},
    {nome:'Arquivo ou coluna obrigatória ausente',status:!faltaArquivo.reconhecido&&faltaArquivo.faltas.some(f=>f.includes('origem-86'))&&faltaArquivo.faltas.some(f=>f.includes('vallct_lct'))?'OK':'FALHA',evidencia:faltaArquivo.faltas.join('; ')},
    {nome:'Ligação real origem-86 → movimento',status:vinculo.relatorio.ligacoes.some(l=>l.casadas===67&&l.naoCasadas===0&&l.criada)?'OK':'FALHA',evidencia:JSON.stringify(vinculo.relatorio.ligacoes.filter(l=>l.fonte.includes('origem-86')))},
    {nome:'40.000 linhas no motor',status:'PARCIAL',evidencia:'Executado no teste de volume; não comprova fluidez da tela com esse volume. Tempo medido é anexado na saída bruta.'},
  ];
  const falhos=campos.filter(c=>c.status==='FALHA');
  const lacunas:RelatorioConformidade['lacunas']=falhos.map(c=>({id:`CAMPO-${c.numero}`,titulo:`${c.campo}: divergências dos casos`,campos:[c.campo],impacto:cmp.colunas.some(x=>codigoNorm(x.coluna)===codigoNorm(c.campo)&&x.percentual<100)?'afeta o gabarito do ROA':'não afeta',evidencia:c.comparacoes.filter(x=>x.status==='FALHA').map(x=>`${x.caso}: ${JSON.stringify(x.obtido)} × ${JSON.stringify(x.esperado)}`).join('; '),sugestao:`Revisar separadamente ${c.ajustar}; confirmar a semântica e manter os esperados originais.`,situacao:'Aberta; aguardando aprovação individual (P12.2 não executado).'}));
  lacunas.push({id:'AUTO',titulo:'Vínculo sem perfil não sintetiza regras de transformação',campos:campos.filter(c=>c.vinculo==='Não').map(c=>c.campo),impacto:'não afeta',evidencia:'P11 aplica 32 campos pelo perfil; o vínculo isolado liga origens por confiança, sem síntese das demais regras. Não confundir campo ligado com saída correta.',sugestao:'Avaliar propostas determinísticas adicionais apenas após aprovação; não alterar o perfil nesta auditoria.',situacao:'Aberta; caminho com perfil preserva o gabarito.'},
    {id:'TIPOS',titulo:'Tipos de saída explícitos nos quatro campos',campos:['COD_ITEM','CD_NG','CD_CA','NR_TUC'],impacto:'não afeta',evidencia:'COD_ITEM e NR_TUC como texto; CD_NG/CD_CA esperados como texto por correção de Luis. Semente local textual corrigida; nenhum perfil no Cloud foi alterado.',sugestao:'Manter o contrato opcional; não alterar os outros passos nem configurações antigas.',situacao:'Esperado de CD_NG/CD_CA corrigido por Luis; contrato local textual corrigido; demais lacunas continuam abertas.'},
    {id:'AVISOS',titulo:'Fallback, código ausente e premissa sem aviso específico',campos:['CD_CA','COD_ITEM','UNIDADE'],impacto:'não afeta',evidencia:'C6 e C12 exigem avisos que não aparecem em r.avisos; status premissa está no domínio, não na célula.',sugestao:'Propor avisos rastreáveis por campo/linha sem mudar valores, apenas após aprovação.',situacao:'Aberta; divergência de explicabilidade.'},
    {id:'APLICACAO',titulo:'Condição por NG não aplicada em NR_TUC e UNIDADE',campos:['NR_TUC','UNIDADE'],impacto:'não afeta',evidencia:`Natureza 62 com atributos residuais: ${JSON.stringify({NR_TUC:residualSaida['NR_TUC'],UNIDADE:residualSaida['UNIDADE']})}; a matriz exige ambos vazios.`,sugestao:'Avaliar aplicarSe por NG no perfil somente depois da aprovação individual.',situacao:'Aberta; contraprova suplementar, sem alterar C4.'},
    {id:'T4-COMPOSICAO',titulo:'Concatenação não é um passo combinável da regra',campos:['CD_SUBODI'],impacto:'não afeta',evidencia:'T4 funciona por cálculo ou coluna derivada; o perfil produz 1126-18. Não há passo concat na lista tipada.',sugestao:'Decidir se a composição na junção/editor já atende ou se é necessário um passo futuro.',situacao:'Limite de representação; resultado atual correto.'},
    {id:'T12-COMPOSTA',titulo:'Existência composta exige coluna derivada prévia',campos:['FLG_INCOR_OE'],impacto:'não afeta',evidencia:'O passo existência aceita uma chave escalar; chave_perfil_86 materializa a composta. C11 retorna 1.',sugestao:'Avaliar necessidade de um assistente para configurar a derivada; não mudar o motor agora.',situacao:'Limite de representação; perfil atual executa corretamente.'},
    {id:'T10-IA-CURINGA',titulo:'Guia da IA não explica curinga nem prioridade exata',campos:['CD_NG','CD_CA','UNIDADE'],impacto:'não afeta',evidencia:'GUIA_REGRAS_IA descreve dominio e chaves, mas não explica * e prioridade da linha exata. buscarLinha executa ambos; IA real não foi chamada.',sugestao:'Revisar a documentação do prompt somente após aprovação separada; preservar as tabelas e valores.',situacao:'Parcial na camada prompt/contrato, sem alterar prompt nesta etapa.'},
    {id:'T14-DESCRICAO',titulo:'Filtro da base sem descritor dedicado',campos:[],impacto:'não afeta',evidencia:'FiltrosBase mostra controles; C9 é excluído, mas não há descrição textual dedicada equivalente a descreverRegra.',sugestao:'Avaliar uma descrição de apresentação do filtro em etapa separada.',situacao:'Parcial na camada descrição; zero campos, afeta o filtro.'},
    {id:'VOLUME',titulo:'Fluidez da tela com 40 mil linhas não aferida nesta auditoria',campos:MATRIZ_CAMPOS.map(c=>c.campo),impacto:'não afeta',evidencia:'Teste de motor não é teste de bloqueio da interface. Gabarito contém 2.786 linhas.',sugestao:'Separar ensaio de interface e medição de bloqueios no pacote integral.',situacao:'Limitação da evidência, não falha do motor.'},
    {id:'COBERTURA',titulo:'C1 complementado pela área: A4–A6 e zero textual',campos:['NR_A4','NR_A5','NR_A6'],impacto:'não afeta',evidencia:'Luis forneceu a4=67, a5=2 e a6=0; esperados "67", "02" e "00". Comparação estrita e NG não-material verificados sem corrigir regras.',sugestao:'Conservar o complemento aprovado, o retrato anterior e o teste próprio de a6=0.',situacao:'Dados complementados por Luis; não é correção do motor.'},
    {id:'SEQUENCIA-HISTORICO',titulo:'Sequência automática: motor existente, opção antes ausente no seletor',campos:['IDE_RO_ANALITICO'],impacto:'não afeta',evidencia:'Antes: src/lib/regras-campo.ts já executava sequencia; o seletor do passo 3 oferecia só fontes. Depois (28589cb): SeletorOrigem onSequencia + ResumoConfiguracao.escolherSequencia expõem Gerado pelo sistema; C1–C12 testam 1..11 após excluir C9. Comparação existente ignora IDE_RO_ANALITICO.',sugestao:'Nenhuma correção nesta auditoria; conservar a escolha explícita e os testes de regressão.',situacao:'Resolvida anteriormente; registrada como achado histórico.'});
  lacunas.push({id:'IDE-PARTES',titulo:'Reinício da sequência por parte — premissa',campos:['IDE_RO_ANALITICO'],impacto:'não afeta',evidencia:`Primeiros identificadores de duas partes: ${JSON.stringify(inicioPartes)}; premissa esperada [1,1]. IDs históricos não são critério de igualdade do campo, por decisão de Luis.`,sugestao:'Confirmar a premissa com a Contabilidade antes de aprovar renumeração por parte.',situacao:reinicio?'Premissa atendida pelo comportamento atual.':'PARCIAL: numeração continua entre partes; nenhuma correção aplicada.'});
  const v=validarProposta({juncao:config.juncao,mapa:config.mapa,observacoes:''},destino,fs,undefined,dominios.map(d=>({id:d.id,chaves:d.colunasChave,resultados:d.colunasResultado})));
  const historico=readFileSync('src/lib/formatacao.functions.ts','utf8');
  const prompt=promptDoLote(destino,fs.map(f=>({id:f.id,colunas:f.colunas,amostra:f.linhas.slice(0,5)})),'EXEMPLO_APROVADO_SIMULADO');
  expect(prompt).toContain('EXEMPLO_APROVADO_SIMULADO');expect(historico).toContain('historico.slice(0,5000)');
  expect(rec.reconhecido).toBe(true);expect(cfgPacote.configurados).toBe(32);
  expect(gabarito).toMatchObject({percentual:100,linhas:2786,soma:3774821.95,negativos:87,flags:67});
  const paths=['src/lib/formatacao.ts','src/lib/calculos-formatacao.ts','src/lib/preencher-layout.ts','src/lib/perfil-roa-padrao.ts','src/lib/regras-campo.ts','src/lib/propostas-ia.ts','src/lib/propostas-ia.test.ts','src/lib/tipos-saida.ts','src/lib/processamento-compacto.ts','src/lib/validacao-proposta-ia.ts','src/lib/sugestao-mapeamento.server.ts','src/components/EditorRegra.tsx','src/components/EditorDePara.tsx','src/components/SeletorOrigem.tsx','src/components/ResumoConfiguracao.tsx','src/lib/formatacao.functions.ts','src/lib/mapeamento-contexto.server.ts','src/lib/dominios.ts','src/lib/conformidade-roa.ts','src/test/conformidade-roa.test.ts','src/test/fixtures/conformidade-roa-relatorio.json','src/test/fixtures/conformidade-roa-tipos.json','src/test/fixtures/natureza.csv','src/test/fixtures/unidade-medida.xlsb','src/test/fixtures/conformidade-roa-casos.json','src/test/fixtures/pacote/PARA/PARA_ROA_GABARITO.xlsx'];
  const fontes=Object.fromEntries(paths.map(p=>[p,createHash('sha256').update(readFileSync(p)).digest('hex')]));
  const report:RelatorioConformidade={data:new Date().toISOString(),versao:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),comando:'bun run test -- src/test/conformidade-roa.test.ts --maxWorkers=1',fontes,metodologia:[casosFixture.descricao,'Esperados CD_NG/CD_CA corrigidos por Luis para TEXTO; semente local corrigida somente em tipoSaida e descrição dos dois campos. Nenhum passo, motor, schema, prompt ou registro do Lovable Cloud alterado nesta revisão.','C1 e C10 foram complementados por Luis; C13/C14 são novos casos de borda, não regressões do motor. O retrato original P12.1 permanece preservado.','Domínios lidos das cópias oficiais de natureza.csv e unidade-medida.xlsb; não consulta nem modifica a versão atual no Lovable Cloud.','Textos exatos (incluindo zeros à esquerda); vazio é nulo/branco, nunca zero. Valores monetários: tolerância 0,01; datas obrigatoriamente seriais Excel.','Inventário estático com evidências de código + contratos simulados. Sim indica capacidade, não sucesso de uma proposta real nem validação normativa.','Comparador oficial existente usa tolerância 0,01 e ignora IDE_RO_ANALITICO. A comparação estrita dos casos é independente.'],tipos,campos,filtro:{caso:'C9',obtido:porCaso.has('C9')?'linha presente':'linha ausente',esperado:'linha ausente',status:!porCaso.has('C9')&&r.excluidasPorFiltro[0]===1?'OK':'FALHA',nota:'Filtro natureza 9; 12 entradas → 11 saídas; C13/C14 executados separadamente.'},bordas,lacunas:ordenarLacunas(lacunas),p11:{reconhecido:recPacote.reconhecido,configurados:cfgPacote.configurados,base:pacote.find(f=>f.id===vinculo.juncao.base)?.arquivo??'',camposAutomaticos:vinculo.relatorio.campos.filter(c=>c.situacao==='Ligado'&&c.confianca==='alta').map(c=>c.codigo),faltas:cfgPacote.faltas},gabarito,ia:{rotulo:'Verificação de suporte no prompt/contrato',suportados:v.validos.length,total:32,realExecutado:false,contexto:'Código inclui referências de processamentos, configurações humanas e templates aprovados; contexto limitado a 5.000 caracteres. Guia inclui tipos opcionais e exemplos aprovados C1/C11; não houve treinamento de modelo, consulta de registros reais ou chamada de IA.'},bruto:JSON.stringify({linhas:r.linhas,avisos:r.avisos,semMapeamento:r.semMapeamento,rastros:r.rastros,excluidasPorFiltro:r.excluidasPorFiltro,validacaoIA:v.erros},null,2),suite:'Suíte completa ainda não registrada.'};
  report.versao+=' + alterações locais aprovadas (identificadas pelos SHA-256)';
  report.evolucao=compararAuditorias(retratoOriginal as RelatorioConformidade,report,['COD_ITEM','NR_TUC','CD_NG','CD_CA']);
  return report;
}

describe('Conformidade ROA — primeira correção aprovada e demais lacunas preservadas',()=>{
  it('avisos aprovados: v4 tem 31 OK e IDE parcial, gabarito inalterado',async()=>{
    const v4=criarDefinicaoTiposSaida(definicaoPerfilSchema.parse(snapshotsTipos.versoes.find(v=>v.versao===3)!.definicao));
    const r=await auditar(v4);
    expect(r.campos.filter(c=>c.status==='OK')).toHaveLength(31);
    expect(r.campos.filter(c=>c.status==='FALHA')).toHaveLength(0);
    expect(r.campos.find(c=>c.campo==='IDE_RO_ANALITICO')?.status).toBe('PARCIAL');
    for(const nome of ['CD_CA','COD_ITEM','QTD','VL_TOT'])expect(r.campos.find(c=>c.campo===nome)?.status).toBe('OK');
    expect(r.gabarito.percentual).toBe(100);
    if(process.env['ROA_AVISOS_OUTPUT']){mkdirSync(process.env['ROA_AVISOS_OUTPUT'],{recursive:true});writeFileSync(join(process.env['ROA_AVISOS_OUTPUT'],'matriz-v4-depois.json'),JSON.stringify(r,null,2));}
  },60000);
  it('gera evidências dos 32 campos, T1–T14 e C1–C12 sem esconder divergências',async()=>{
    const r=await auditar();
    expect(r.campos).toHaveLength(32);expect(r.tipos.map(t=>t.id)).toEqual(Array.from({length:14},(_,i)=>`T${i+1}`));
    expect(r.filtro).toMatchObject({status:'OK',obtido:'linha ausente'});
    expect(r.campos.find(c=>c.campo==='IDE_RO_ANALITICO')?.comparacoes.filter(c=>/^C\d+$/.test(c.caso)).map(c=>c.obtido)).toEqual([1,2,3,4,5,6,7,8,9,10,11]);
    for(const c of r.campos)for(const x of c.comparacoes.filter(x=>/^C\d+$/.test(x.caso)))expect(x.status).toBe(conferirValor(c.campo,x.obtido,x.esperado)?'OK':'FALHA');
    expect(r.campos.find(c=>c.campo==='COD_ITEM')?.comparacoes.find(c=>c.caso==='C11')).toMatchObject({obtido:'90442',esperado:'90442',status:'OK'});
    for(const nome of ['COD_ITEM','NR_TUC'])expect(r.campos.find(c=>c.campo===nome)?.comparacoes.filter(x=>/^C\d+$/.test(x.caso)).every(x=>x.status==='OK')).toBe(true);
    for(const nome of ['CD_NG','CD_CA']) {
      const xs=r.campos.find(c=>c.campo===nome)!.comparacoes.filter(x=>/^C\d+$/.test(x.caso)&&x.esperado!==null);
      expect(xs.length).toBeGreaterThan(0);
      for(const x of xs) {expect(typeof x.esperado).toBe('string');expect(typeof x.obtido).toBe('string');expect(x.status).toBe('OK');}
    }
    // Preservar casos já OK; CD_NG/CD_CA têm esperados corrigidos explicitamente por Luis.
    for(const campo of retratoOriginal.campos.filter(c=>!['CD_NG','CD_CA'].includes(c.campo)))for(const anterior of campo.comparacoes.filter(x=>x.status==='OK'))expect(r.campos.find(c=>c.campo===campo.campo)?.comparacoes.find(x=>x.caso===anterior.caso)?.status,`${campo.campo} ${anterior.caso}`).toBe('OK');
    for(const [nome,esperado] of [['NR_A4','67'],['NR_A5','02'],['NR_A6','00']] as const)expect(r.campos.find(c=>c.campo===nome)?.comparacoes.find(x=>x.caso==='C1')).toMatchObject({obtido:esperado,esperado,status:'OK'});
    expect(r.evolucao?.resumoAntes).toEqual({ok:23,parcial:3,falha:6});
    expect(r.evolucao?.comparacoes.find(x=>x.campo==='COD_ITEM'&&x.caso==='C11')).toMatchObject({antes:90442,depois:'90442',motivo:'Ajuste aprovado do tipo de saída.'});
    expect(r.campos.find(c=>c.campo==='IDE_RO_ANALITICO')?.comparacoes.find(x=>x.caso==='Reinício por parte · premissa')).toMatchObject({obtido:[1,400001],esperado:[1,1],status:'PARCIAL'});
    expect(r.lacunas.some(l=>l.id==='IDE-GABARITO')).toBe(false);
    for(const caso of ['C13','C14'])for(const nome of ['QTD','VL_TOT']) {
      const xs=r.campos.find(c=>c.campo===nome)?.comparacoes;
      expect(xs?.find(x=>x.caso===caso)).toMatchObject({obtido:null,esperado:null,status:'OK'});
      expect(xs?.find(x=>x.caso===`${caso} · aviso D/C`)?.status).toBe('OK');
    }
    expect(r.campos.find(c=>c.campo==='NR_SERIENF')?.comparacoes.find(c=>c.caso==='C8')).toMatchObject({obtido:'J0X',status:'OK'});
    expect(r.campos.find(c=>c.campo==='CD_CA')?.comparacoes.find(c=>c.caso==='C6 · aviso')?.status).toBe('OK');
    expect(r.ia.realExecutado).toBe(false);expect(r.ia.suportados).toBe(32);
    expect(r.lacunas.some(l=>l.id==='SEQUENCIA-HISTORICO')).toBe(true);
    expect(r.lacunas.every(l=>['afeta o gabarito do ROA','não afeta'].includes(l.impacto))).toBe(true);
    expect(r.lacunas.map(l=>l.campos.length)).toEqual(r.lacunas.map(l=>l.campos.length).sort((a,b)=>b-a));
    const md=relatorioMarkdown(r);expect(md).toContain('Verificação de suporte no prompt/contrato');expect(md).toContain('FALHA');expect(md).toContain('Antes e depois');
    const wb=XLSX.read(relatorioExcel(r),{type:'array'});expect(wb.SheetNames).toContain('Lacunas');expect(wb.SheetNames).toContain('Antes e depois');expect(XLSX.utils.sheet_to_json(wb.Sheets['Campos']!)).toHaveLength(32);
    if(process.env['ROA_AUDIT_OUTPUT']){
      mkdirSync(process.env['ROA_AUDIT_OUTPUT'],{recursive:true});writeFileSync(join(process.env['ROA_AUDIT_OUTPUT'],'relatorio.json'),JSON.stringify(r,null,2));
      const {fs,destino,config}=await preparar();writeFileSync(join(process.env['ROA_AUDIT_OUTPUT'],'runtime-input.json'),JSON.stringify({fontes:fs,destino,config,dominios}));
    }
    console.info('AUDITORIA ROA',JSON.stringify({campos:r.campos.map(c=>({campo:c.campo,status:c.status,falhas:c.comparacoes.filter(x=>x.status==='FALHA')})),filtro:r.filtro,gabarito:r.gabarito,ia:r.ia}));
  },60000);
  it('esperados C1–C14 mantêm códigos textuais, nulos, valores e flags numéricos',()=>{
    const todos:{esperado:Record<string,string|number|null>}[]=[...casos,...casosFixture.bordasSinal];
    for(const caso of todos)for(const [campo,valor] of Object.entries(caso.esperado)) {
      if(valor===null)continue;
      if(['CD_NG','CD_CA','NR_TUC'].includes(campo))expect(typeof valor,campo).toBe('string');
      if(/^NR_A[1-6]$/.test(campo)) {expect(typeof valor).toBe('string');expect(valor).toMatch(/^\d{2}$/);}
      if(['QTD','VL_TOT','FLG_DOA_OE','FLG_INCOR_OE'].includes(campo))expect(typeof valor,campo).toBe('number');
    }
    expect(casos[0]?.esperado['NR_TUC']).toBe('190');
    expect(casos.find(c=>c.id==='C1')?.esperado['CD_CA']).toBeNull();
    expect(casosFixture.bordasSinal.map(c=>c.id)).toEqual(['C13','C14']);
  });
  it('não aceita zero como vazio, nem datas textuais nem textos aproximados',()=>{
    for(const campo of ['CD_NG','CD_CA']) {expect(conferirValor(campo,'3','3')).toBe(true);expect(conferirValor(campo,3,'3')).toBe(false);expect(conferirValor(campo,0,null)).toBe(false);expect(conferirValor(campo,null,null)).toBe(true);}
    expect(conferirValor('COD_ITEM',0,null)).toBe(false);expect(conferirValor('DT_LCMTO','2026-07-01','2026-07-01')).toBe(false);
    expect(conferirValor('NR_A1','2','02')).toBe(false);expect(conferirValor('TXT_DOC',' c1 ','C1')).toBe(false);
    expect(conferirValor('VL_TOT',320.205,320.20)).toBe(true);expect(conferirValor('VL_TOT',320.22,320.20)).toBe(false);
    expect(conferirValor('NR_A6',0,'00')).toBe(false);expect(conferirValor('NR_A6',null,'00')).toBe(false);expect(conferirValor('NR_A6','00','00')).toBe(true);
  });
  it('C1 completo preserva seis atributos textuais e zero de a6 sem criar valores para não-material',async()=>{
    const {fs,destino,config,r}=await preparar();
    expect(r.linhas.find(l=>l['TXT_DOC']==='C1')).toMatchObject({NR_TUC:'190',NR_A1:'02',NR_A2:'02',NR_A3:'04',NR_A4:'67',NR_A5:'02',NR_A6:'00'});
    const residual=fs.map(f=>f.id===config.juncao.base?{...f,linhas:[{...casos[0]!.entrada,codntz_lct_lct:62,dsccpm_his_lct:'NAT.184'}]}:f);
    const linha=consolidar(residual,config.juncao,config.mapa,destino,{dominios}).linhas[0]!;
    expect(linha['CD_NG']).toBe('3');
    for(const nome of ['NR_A1','NR_A2','NR_A3','NR_A4','NR_A5','NR_A6'])expect(linha[nome],nome).toBeNull();
  });
  it('preserva cabeçalhos duplicados e o perfil nos casos de borda',async()=>{
    const {fs,destino,config,r}=await preparar();const mov=fs.find(f=>f.arquivo==='movimento-obra-odi.xlsx')!;
    expect(mov.colunas).toHaveLength(85);expect(fs.find(f=>f.arquivo==='materiais.xlsx')?.colunas).toHaveLength(58);
    expect(mov.linhas[0]).toMatchObject({codreg_ano:1126,codreg_ano__2:'SEGUNDO_codreg_ano',dschis_lct:'CABO ALUM MULTIPLEX 0,6/1',dschis_lct__2:'SEGUNDO_dschis_lct'});
    const alteradas=fs.map(f=>f===mov?{...f,linhas:[{...casos[6]!.entrada,numdoc_obr:'+9344'}]}:f);
    expect(consolidar(alteradas,config.juncao,config.mapa,destino,{dominios}).linhas[0]?.['TXT_NF']).toBe('9344');
    expect(r.linhas.find(l=>l['TXT_DOC']===casos.find(c=>c.id==='C11')!.entrada['chave_primaria'])?.['FLG_INCOR_OE']).toBe(1);
    expect(buscarLinha(dominios[1]!,[190,0,0])?.status).toBe('premissa');
    expect(buscarLinha(dominios[1]!,[190,2,3])?.valores['UNIDADE']).toBe('M');
  });
  it('processa 40.000 linhas com o perfil e preserva a sequência sem limite artificial',async()=>{
    const {fs,destino,config}=await preparar();const mov=fs.find(f=>f.arquivo==='movimento-obra-odi.xlsx')!;
    const muitas=fs.map(f=>f===mov?{...f,linhas:Array.from({length:40000},(_,i)=>({...casos[0]!.entrada,chave_primaria:`V${i}`}))}:f);
    const inicio=performance.now();const r=consolidar(muitas,config.juncao,config.mapa,destino,{dominios});const ms=performance.now()-inicio;
    expect(r.linhas).toHaveLength(40000);expect(r.linhas[39999]?.['IDE_RO_ANALITICO']).toBe(40000);expect(r.linhas[39999]?.['VL_TOT']).toBe(320.2);
    console.info(`VOLUME ROA: 40.000 linhas / ${Math.round(ms)} ms; teste de motor, não de fluidez da tela.`);
  },60000);
  it.each(['valor','constante','sequencia','condicional','coalesce','regex','dominio','sinal','data','limpeza','existencia'])('schema, guia e execução reconhecem o passo %s',(tipo)=>{
    expect(JSON.stringify(SAIDA_MAPEAMENTO)).toContain(`"${tipo}"`);expect(GUIA_REGRAS_IA).toContain(tipo);
    expect(readFileSync('src/components/EditorRegra.tsx','utf8')).toContain(`case "${tipo}"`);
    expect(readFileSync('src/lib/regras-campo.ts','utf8')).toContain(`case "${tipo}"`);
  });
  it('contratos suplementares T4/T8/T12/T13/T14 são aceitos pela validação real',async()=>{
    const {fs,destino,config}=await preparar();
    const regra:Regra={passos:[{tipo:'coalesce',opcoes:[{tipo:'constante',valor:null},{tipo:'constante',valor:'90283'}]}]};
    expect(regraSchema.safeParse(regra).success).toBe(true);expect(executarRegra(regra,{indice:0,valor:()=>null,existe:()=>false},()=>{}).valor).toBe('90283');
    const comp={codigo:'CD_SUBODI',origem:null,calculo:{operacao:'composicao',separador:'-',operandos:[{fonte:config.juncao.base,coluna:'codreg_ano'},{fonte:config.juncao.base,coluna:'codobra'}]}};
    expect(itemMapaSchema.safeParse(comp).success).toBe(true);
    const v=validarProposta({juncao:config.juncao,mapa:config.mapa.map(m=>m.codigo==='CD_SUBODI'?comp:m),observacoes:''},destino,fs);
    expect(v.erros).toEqual([]);expect(consolidar(fs,v.juncao,v.mapa,destino,{dominios}).linhas[0]?.['CD_SUBODI']).toBe('1126-18');
    expect(GUIA_REGRAS_IA).toContain('aplicarSe');expect(GUIA_REGRAS_IA).toContain('juncao.filtros');expect(GUIA_REGRAS_IA).toContain('juncao.derivadas');
  });
  it('executa e descreve os passos nativos com os valores de referência, incluindo senão vazio/zero',()=>{
    const k=(valor:string|number|null)=>({tipo:'constante' as const,valor});
    const exemplos:{regra:Regra;esperado:unknown}[]=[
      {regra:{passos:[{tipo:'valor',de:k('90283')}]},esperado:'90283'},
      {regra:{passos:[{tipo:'constante',valor:null}]},esperado:null},
      {regra:{passos:[{tipo:'sequencia'}]},esperado:1},
      {regra:{passos:[{tipo:'data',ano:k(2026),mes:k(7),dia:k(1)}]},esperado:(Date.UTC(2026,6,1)-Date.UTC(1899,11,30))/86400000},
      {regra:{passos:[{tipo:'valor',de:k(3196.48)},{tipo:'sinal',indicador:k('C'),positivos:'D',negativos:'C'}]},esperado:-3196.48},
      {regra:{passos:[{tipo:'condicional',casos:[{condicoes:[{de:k('COM'),operador:'igual',valor:'COM'}],resultado:k(2)}],senao:k(null)}]},esperado:2},
      {regra:{passos:[{tipo:'coalesce',opcoes:[k(null),k('619109')]}]},esperado:'619109'},
      {regra:{passos:[{tipo:'regex',de:k('2/619109'),padrao:'^2/(\\d+)',grupo:1}]},esperado:'619109'},
      {regra:{passos:[{tipo:'limpeza',operacao:'digitos'},{tipo:'constante',valor:'71.424.881/0001-16'},{tipo:'limpeza',operacao:'digitos'}]},esperado:'71424881000116'},
      {regra:{passos:[{tipo:'existencia',em:{fonte:'origem-86',coluna:'chave_perfil_86'},chave:k('C11')}]},esperado:1},
      {regra:{passos:[{tipo:'constante',valor:99}],aplicarSe:[{de:k(3),operador:'igual',valor:'1;2'}]},esperado:null},
      {regra:{passos:[{tipo:'constante',valor:99}],aplicarSe:[{de:k(3),operador:'igual',valor:'1;2'}],senao:0},esperado:0},
    ];
    for(const {regra,esperado} of exemplos){expect(regraSchema.safeParse(regra).success).toBe(true);expect(executarRegra(regra,{indice:0,valor:()=>null,existe:()=>true},()=>{}).valor).toEqual(esperado);expect(descreverRegra(regra).length).toBeGreaterThan(0);}
  });
  it('mantém a evidência histórica da sequência antes/depois do seletor',()=>{
    const antes=execFileSync('git',['show','28589cb^:src/components/SeletorOrigem.tsx'],{encoding:'utf8'});
    expect(antes).not.toContain('onSequencia');
    expect(readFileSync('src/components/SeletorOrigem.tsx','utf8')).toContain('onSequencia');
    expect(readFileSync('src/components/ResumoConfiguracao.tsx','utf8')).toContain('escolherSequencia');
    expect(readFileSync('src/lib/regras-campo.ts','utf8')).toContain('case "sequencia"');
  });
});

describe('T10 — versão explicitamente selecionada, sem ativação',()=>{
  const hash=(d:DefinicaoPerfil)=>createHash('sha256').update(JSON.stringify(definicaoPerfilSchema.parse(d))).digest('hex');
  it('conserva valores, C6, filtro e gabarito nas versões atual e T10; registra somente o antes/depois T10',async()=>{
    const {fs:fontesCasos,destino}=await preparar();
    const casosT10: {id:string;entrada:Record<string,string|number|null>;esperado:Record<string,string|number|null>}[]=[...casos,...casosFixture.bordasSinal];
    const fs=fontesCasos.map(f=>f.arquivo==='movimento-obra-odi.xlsx'?{...f,linhas:[...f.linhas,...casosFixture.bordasSinal.map(c=>c.entrada)]}:f);
    const atual=definicaoPerfilSchema.parse(origemCloud.definicao);
    const t10=criarDefinicaoT10(atual);
    expect(compararPerfis(atual,t10).map(x=>x.item)).toEqual(['CD_NG','CD_CA','UNIDADE']);
    expect(t10.juncao).toEqual(atual.juncao);
    const executar=(d:DefinicaoPerfil,fontes=fs,ds=dominios)=>{
      const c=aplicarPerfil('Versão explicitamente selecionada',d,reconhecer(d,fontes,['origem-51.xlsx']),fontes,destino,ds);
      return consolidar(fontes,c.juncao,c.mapa,destino,{dominios:ds,rastrear:20});
    };
    const antes=executar(atual),depois=executar(t10);
    expect(depois.linhas).toEqual(antes.linhas);
    expect(depois.excluidasPorFiltro).toEqual(antes.excluidasPorFiltro);
    expect(depois.linhas.some(l=>l['TXT_DOC']==='C9')).toBe(false);
    for(const texto of [null,'Residuo','NAT.189']) {
      const font=fs.map(f=>f.arquivo==='movimento-obra-odi.xlsx'?{...f,linhas:[{...casos.find(c=>c.id==='C6')!.entrada,dsccpm_his_lct:texto}]}:f);
      const a=executar(atual,font),d=executar(t10,font);
      expect(d.linhas[0]).toMatchObject({CD_NG:a.linhas[0]?.['CD_NG'],CD_CA:a.linhas[0]?.['CD_CA']});
      expect(String(d.linhas[0]?.['CD_NG'])).toBe('3');expect(String(d.linhas[0]?.['CD_CA'])).toBe('5');
      expect(d.avisos).toEqual(a.avisos);expect(d.semMapeamento).toEqual(a.semMapeamento);
    }
    const campos:ValidacaoT10['campos']=['CD_NG','CD_CA','UNIDADE'].map(campo=>{
      const comparacoes:ValidacaoT10['campos'][number]['comparacoes']=casosT10.filter(c=>Object.hasOwn(c.esperado,campo)).map(c=>{
        const valor=(v:unknown)=>v==null?null:typeof v==='string'||typeof v==='number'?v:JSON.stringify(v);
        const a=valor(antes.linhas.find(l=>l['TXT_DOC']===c.entrada['chave_primaria'])?.[campo]);
        const d=valor(depois.linhas.find(l=>l['TXT_DOC']===c.entrada['chave_primaria'])?.[campo]);
        // Esperado textual corrigido por Luis; comparar estritamente sem alterar a definição.
        return {caso:c.id,antes:a,depois:d,esperado:c.esperado[campo]??null,statusAntes:conferirValor(campo,a,c.esperado[campo])?'OK':'FALHA',statusDepois:conferirValor(campo,d,c.esperado[campo])?'OK':'FALHA'};
      });
      if(campo==='CD_CA')comparacoes.push({caso:'C6 · aviso fallback preservado',antes:antes.avisos.filter(a=>a.startsWith('CD_CA:')),depois:depois.avisos.filter(a=>a.startsWith('CD_CA:')),esperado:'Aviso específico em correção própria',statusAntes:'PARCIAL',statusDepois:'PARCIAL'});
      if(campo==='UNIDADE') {
        const indice=depois.linhas.findIndex(l=>l['TXT_DOC']==='C12');
        const a=antes.rastros[indice]?.[campo]?.regra??'';
        const d=depois.rastros[indice]?.[campo]?.regra??'';
        expect(d).toContain('Premissa (validar)');expect(d).toContain(`linha ${indice+1}`);
        expect(depois.avisos.some(a=>a.startsWith('UNIDADE: Premissa (validar)'))).toBe(true);
        comparacoes.push({caso:'C12 · premissa da tabela',antes:a,depois:d,esperado:'Premissa (validar) com tabela, fonte e linha',statusAntes:a.includes('Premissa (validar)')?'OK':'FALHA',statusDepois:d.includes('Premissa (validar)')?'OK':'FALHA'});
      }
      const status=(lado:'statusAntes'|'statusDepois')=>comparacoes.some(c=>c[lado]==='FALHA')?'FALHA':comparacoes.some(c=>c[lado]==='PARCIAL')?'PARCIAL':'OK';
      return {campo,statusAntes:status('statusAntes'),statusDepois:status('statusDepois'),comparacoes};
    });
    // Semente local textual: comparar estritamente sem alterar as versões Cloud.
    const localAntes=executar(PERFIL_ROA_PADRAO),local=executar(criarDefinicaoT10(PERFIL_ROA_PADRAO));
    expect(local.linhas).toEqual(localAntes.linhas);
    for(const c of casosT10)for(const campo of ['CD_NG','CD_CA','UNIDADE'])if(Object.hasOwn(c.esperado,campo)) {
      const obtido=local.linhas.find(l=>l['TXT_DOC']===c.entrada['chave_primaria'])?.[campo];
      expect(conferirValor(campo,obtido,c.esperado[campo]),`${c.id} ${campo}`).toBe(true);
      if(campo!=='UNIDADE'&&c.esperado[campo]!==null)expect(typeof obtido).toBe('string');
    }
    const minimas=fs.map(f=>f.arquivo==='movimento-obra-odi.xlsx'?{...f,linhas:[53,55,56,84,96].map(n=>({...casos[0]!.entrada,chave_primaria:`SEM-NG-${n}`,codntz_lct_lct:n,vallct_lct:10,inddeb_crd_lct:'D'}))}:f);
    const semNg=executar(t10,minimas);expect(semNg.linhas).toHaveLength(5);
    expect(semNg.excluidasPorFiltro).toEqual([0]);
    for(const l of semNg.linhas){expect(l['CD_NG']).toBeNull();expect(l['CD_CA']).toBeNull();}
    const avisosNg=semNg.avisos.filter(a=>a.includes('natureza sem NG na tabela de domínio'));
    expect(avisosNg).toHaveLength(5);expect(avisosNg.every(a=>a.includes('1 linha(s); valor afetado 10,00'))).toBe(true);
    const pacote=(await Promise.all(['origem-65','movimento-obra-odi','materiais','origem-86','origem-51'].map(n=>lerFontes(arquivo(`pacote/DE/${n}.xlsx`))))).flat();
    const template=fixture('pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx');
    const layout=await lerLayoutArquivo(arquivo('pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx'));
    const esperado=lerTabelaComChave(XLSX.read(fixture('pacote/PARA/PARA_ROA_GABARITO.xlsx'),{cellDates:true}),'TXT_DOC');
    for(const campo of ['CD_NG','CD_CA']) {
      const valores=esperado.map(l=>l[campo]).filter(v=>v!==null&&v!==undefined&&v!=='');
      expect(valores.length).toBeGreaterThan(0);expect(valores.every(v=>typeof v==='string'),`Novo gabarito ${campo} como texto`).toBe(true);
    }
    const gabaritos:ValidacaoT10['gabaritos']=[];
    const tiposExportados:string[]=[];
    for(const [nome,d] of [['Atual Cloud',atual],['T10 Cloud (não ativa)',t10],['Atual local',PERFIL_ROA_PADRAO],['T10 local (não ativa)',criarDefinicaoT10(PERFIL_ROA_PADRAO)]] as const) {
      const r=executar(d,pacote);expect(r.linhas).toHaveLength(2786);
      const oficiais=r.linhas.map(l=>Object.fromEntries(destino.colunas.map(c=>[c.codigoOficial??c.codigo,l[c.codigo]])));
      const percentual=compararComGabarito(oficiais,esperado,{chave:'TXT_DOC',ignorar:['IDE_RO_ANALITICO']}).percentual;
      const bytes=preencherLayout(new Uint8Array(template),layout,{[destino.aba]:r.linhas});
      const tabelaRelida=lerTabelaComChave(XLSX.read(bytes,{cellDates:true}),'TXT_DOC');
      for(const campo of ['CD_NG','CD_CA']) {
        const valores=tabelaRelida.map(l=>l[campo]).filter(v=>v!==null&&v!==undefined&&v!=='');
        const texto=valores.filter(v=>typeof v==='string').length;
        expect(valores.length).toBeGreaterThan(0);
        expect(texto,`${nome} ${campo}: tipo exportado preservado`).toBe(valores.length);
        tiposExportados.push(`${nome} — ${campo}: ${texto}/${valores.length} células preenchidas como TEXTO; ${texto===valores.length?'OK':'FALHA — tipo exportado diferente de texto'}.`);
      }
      const relido=compararComGabarito(tabelaRelida,esperado,{chave:'TXT_DOC',ignorar:['IDE_RO_ANALITICO']}).percentual;
      expect(percentual,nome).toBe(100);expect(relido,nome).toBe(100);
      gabaritos.push({perfil:nome,percentual,relido,linhas:r.linhas.length});
      if(process.env['ROA_T10_OUTPUT']&&nome==='Atual local'){mkdirSync(process.env['ROA_T10_OUTPUT'],{recursive:true});writeFileSync(join(process.env['ROA_T10_OUTPUT'],'ROA-semente-local-exportado.xlsx'),bytes);}
    }
    const remocoes:ValidacaoT10['remocoes']=[];
    for(const [natureza,quantidade] of [['2184',134],['93',1]] as const) {
      const ds=dominios.map(d=>d.id==='nat'?{...d,linhas:d.linhas.filter(l=>String(l.valores['CODNTZ_LCT'])!==natureza)}:d);
      const r=executar(t10,pacote,ds),falta=r.semMapeamento.find(f=>f.chaves[0]===natureza);
      expect(falta?.linhas).toBe(quantidade);
      expect(r.linhas).toHaveLength(2786);
      for(const l of r.linhas.filter(l=>String(l['CodigodaNaturezadosGasto'])===natureza)){expect(l['CD_NG']).toBeNull();expect(l['CD_CA']).toBeNull();}
      expect(executar(t10,pacote).semMapeamento.some(f=>f.chaves[0]===natureza)).toBe(false);
      remocoes.push({natureza,linhas:falta!.linhas,valor:falta!.valor});
    }
    const camposContratoLocal:ValidacaoT10['campos']=campos.map(c=>{
      const comparacoes=c.comparacoes.map(x=>{
        if(x.caso.includes('aviso fallback'))return x;
        if(x.caso.includes('premissa da tabela'))return x;
        const caso=casosT10.find(caso=>caso.id===x.caso)!;
        const a=localAntes.linhas.find(l=>l['TXT_DOC']===caso.entrada['chave_primaria'])?.[c.campo]??null;
        const d=local.linhas.find(l=>l['TXT_DOC']===caso.entrada['chave_primaria'])?.[c.campo]??null;
        return {...x,antes:typeof a==='string'||typeof a==='number'?a:null,depois:typeof d==='string'||typeof d==='number'?d:null,statusAntes:conferirValor(c.campo,a,x.esperado)?'OK' as const:'FALHA' as const,statusDepois:conferirValor(c.campo,d,x.esperado)?'OK' as const:'FALHA' as const};
      });
      const status=(lado:'statusAntes'|'statusDepois')=>comparacoes.some(c=>c[lado]==='FALHA')?'FALHA' as const:comparacoes.some(c=>c[lado]==='PARCIAL')?'PARCIAL' as const:'OK' as const;
      return {...c,comparacoes,statusAntes:status('statusAntes'),statusDepois:status('statusDepois')};
    });
    expect(camposContratoLocal.map(c=>c.statusAntes)).toEqual(['OK','PARCIAL','FALHA']);
    expect(camposContratoLocal.map(c=>c.statusDepois)).toEqual(['OK','PARCIAL','OK']);
    expect(campos.map(c=>c.statusAntes)).toEqual(['OK','PARCIAL','FALHA']);
    expect(campos.map(c=>c.statusDepois)).toEqual(['OK','PARCIAL','OK']);
    for(const c of campos.filter(c=>c.campo!=='UNIDADE'))for(const x of c.comparacoes.filter(x=>/^C\d+$/.test(x.caso))) {
      expect(x.statusAntes).toBe('OK');expect(x.statusDepois).toBe('OK');
      if(x.esperado!==null){expect(typeof x.antes).toBe('string');expect(typeof x.depois).toBe('string');}
    }
    const relatorio:ValidacaoT10={data:new Date().toISOString(),origemHash:hash(atual),t10Hash:hash(t10),suite:'Conformidade T10 e quatro comparações após exportação/releitura executadas. Suíte completa aguardando execução.',suiteVerde:false,gabaritos,campos,camposContratoLocal,remocoes,dependencias:[
      'C6: PARCIAL — aguardando correção própria do aviso/premissa do fallback. CD_NG 3 / CD_CA 5 preservados; nenhuma emissão de aviso específico do fallback observada; sem identificação de linha.',
      'T14: ampliar o filtro de linhas para excluir também 53,55,56,84,96 ou derivá-lo da tabela de natureza. Atualmente essas cinco linhas sintéticas permanecem, com códigos vazios e aviso de natureza sem NG; natureza 9 continua excluída.',
      'Esperados CD_NG/CD_CA corrigidos para TEXTO por Luis. Origem Cloud/T10 textuais corretos e intactos; semente local corrigida apenas em CD_NG/CD_CA para TEXTO, sem alterar passos.',
      'Novo gabarito oficial recebido, SHA-256 500ecdcd3c9749555b66ae707137eb767be265167ef8862b69f6c900b2b6459a: CD_NG/CD_CA textuais verificados; quatro comparações 100% inclusive após exportação/releitura. A igualdade de tipos é auditada separadamente; o contrato local também exporta texto conforme o esperado.',
      ...tiposExportados,
      'Condição por NG de UNIDADE/NR_TUC, avisos de material ausente/D-C e sequência por parte não corrigidos.'
    ]};
    if(process.env['ROA_T10_OUTPUT']){mkdirSync(process.env['ROA_T10_OUTPUT'],{recursive:true});writeFileSync(join(process.env['ROA_T10_OUTPUT'],'relatorio-t10.json'),JSON.stringify(relatorio,null,2));}
    const md=relatorioT10Markdown(relatorio);expect(md).toContain('correção isolada T10 (não ativa)');expect(md).toContain('PARCIAL');expect(md).toContain('Esperados CD_NG/CD_CA corrigidos para TEXTO');
    const wb=XLSX.read(relatorioT10Excel(relatorio));expect(wb.SheetNames).toEqual(['Resumo','Cloud antes e depois','Contrato local','Gabarito','Sem mapeamento','Dependências']);
    expect(XLSX.utils.sheet_to_json(wb.Sheets['Gabarito']!)).toHaveLength(4);
    console.info('T10 ANTES/DEPOIS',JSON.stringify(relatorio));
  },60000);
});
