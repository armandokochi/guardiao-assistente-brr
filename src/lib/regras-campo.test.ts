import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { consolidar, reaproveitarMapa, validarMapa, type Fonte, type ItemMapa } from "./formatacao";
import { descreverRegra, executarRegra, padraoSeguro, CAMPO_ANEEL, type Regra } from "./regras-campo";
import { buscarLinha, lerPlanilhaDominio, tabelaNatureza, tabelaUnidade, validarTabela } from "./dominios";

const natureza = { id: "nat", ...tabelaNatureza(lerPlanilhaDominio(new Uint8Array(fs.readFileSync("src/test/fixtures/natureza.csv")), "natureza.csv"), "Apoio - Classificação Natureza") };
const unidade = { id: "um", ...tabelaUnidade(lerPlanilhaDominio(new Uint8Array(fs.readFileSync("src/test/fixtures/unidade-medida.xlsb")), "u.xlsb", "Planilha2"), "Apoio - Unidade de Medida") };
const F = "mov.xlsx › Mov";
const col = (coluna: string, fonte = F) => ({ tipo: "coluna" as const, fonte, coluna });

describe("tabelas de domínio oficiais", () => {
  it("natureza tem 65 linhas e lê o CSV Windows-1252 com ';' entre aspas", () => {
    expect(natureza.linhas).toHaveLength(65);
    expect(natureza.linhas.find((l) => l.valores["CODNTZ_LCT"] === "94")?.valores["DSCNTZ_LCT"]).toBe("Doações; Contr.; Sub");
    expect(natureza.linhas.find((l) => l.valores["CODNTZ_LCT"] === "NAT.184")?.valores["CD_CA"]).toBe("3");
    expect(validarTabela(natureza)).toEqual([]);
  });
  it("unidade tem 253 chaves oficiais + regras COM marcadas como premissa", () => {
    expect(unidade.linhas.filter((l) => l.status === "validado")).toHaveLength(253);
    const com = unidade.linhas.filter((l) => l.status === "premissa");
    expect(com.map((l) => [l.valores["TUC"], l.valores["TB"], l.valores["UNIDADE"]])).toEqual([["*", "00", "UN"], ["190", "00", "M"]]);
    expect(validarTabela(unidade)).toEqual([]);
  });
  it("linha exata tem prioridade sobre o curinga; TUC 190 usa o A2", () => {
    expect(buscarLinha(unidade, ["190", "02", "01"])?.valores["UNIDADE"]).toBe("KG");
    expect(buscarLinha(unidade, ["190", "00", "07"])?.valores["UNIDADE"]).toBe("M");
    expect(buscarLinha(unidade, ["160", "00", "05"])?.valores["UNIDADE"]).toBe("UN");
    expect(buscarLinha(unidade, ["160", "1", "99"])?.valores["UNIDADE"]).toBeDefined();
    expect(buscarLinha(unidade, ["999", "77", "01"])).toBeUndefined();
  });
});

describe("passos estruturados", () => {
  const ctx = (linha: Record<string, unknown>) => ({ indice: 2, valor: (r: { coluna: string }) => linha[r.coluna], existe: () => false });
  const exec = (regra: Regra, linha: Record<string, unknown> = {}) => executarRegra(regra, ctx(linha), () => undefined).valor;
  it("constante, vazio e sequência", () => {
    expect(exec({ passos: [{ tipo: "constante", valor: 0 }] })).toBe(0);
    expect(exec({ passos: [{ tipo: "constante", valor: null }] })).toBeNull();
    expect(exec({ passos: [{ tipo: "sequencia" }] })).toBe(3);
  });
  it("condicional com senão", () => {
    const r: Regra = { passos: [{ tipo: "condicional", casos: [{ condicoes: [{ de: col("local_quantidade"), operador: "igual", valor: "UC" }], resultado: { tipo: "constante", valor: 1 } }], senao: { tipo: "constante", valor: 2 } }] };
    expect(exec(r, { local_quantidade: "UC" })).toBe(1); expect(exec(r, { local_quantidade: "COM" })).toBe(2);
  });
  it("coalesce → regex (somente se vazio) → limpeza encadeados", () => {
    const r: Regra = { passos: [{ tipo: "coalesce", opcoes: [col("cod_material")] }, { tipo: "regex", de: col("dsccpm"), padrao: "^2/(\\d+)", seVazio: true }, { tipo: "limpeza", operacao: "zeros", parametro: 8 }] };
    expect(exec(r, { cod_material: "123", dsccpm: "2/999" })).toBe("00000123");
    expect(exec(r, { cod_material: null, dsccpm: "2/4567 PARAFUSO" })).toBe("00004567");
    expect(exec(r, { cod_material: null, dsccpm: "sem código" })).toBeNull();
  });
  it("sinal por indicador, data real e limpezas", () => {
    expect(exec({ passos: [{ tipo: "valor", de: col("v") }, { tipo: "sinal", indicador: col("dc"), positivos: "D", negativos: "C" }] }, { v: "10,5", dc: "C" })).toBe(-10.5);
    expect(exec({ passos: [{ tipo: "data", ano: col("a"), mes: col("m"), dia: col("d") }] }, { a: 2024, m: "3", d: "05" })).toBe(45356);
    expect(exec({ passos: [{ tipo: "valor", de: col("x") }, { tipo: "limpeza", operacao: "digitos" }] }, { x: "07.624.206/0001-31" })).toBe("07624206000131");
    expect(exec({ passos: [{ tipo: "valor", de: col("x") }, { tipo: "limpeza", operacao: "remover", parametro: "+" }] }, { x: "12+34" })).toBe("1234");
    expect(exec({ passos: [{ tipo: "valor", de: col("x") }, { tipo: "limpeza", operacao: "truncar", parametro: 3 }, { tipo: "limpeza", operacao: "maiusculas" }] }, { x: "abcdef" })).toBe("ABC");
  });
  it("condição de aplicação usa o senão", () => {
    const r: Regra = { aplicarSe: [{ de: col("ng"), operador: "igual", valor: "1;2" }], senao: 0, passos: [{ tipo: "valor", de: col("q") }] };
    expect(exec(r, { ng: 2, q: 5 })).toBe(5); expect(exec(r, { ng: 3, q: 5 })).toBe(0);
  });
  it("recusa expressões perigosas e descreve a regra sem código", () => {
    expect(padraoSeguro("(a+)+$")).toBeNull(); expect(padraoSeguro("NAT\\.(18\\d)")).not.toBeNull();
    expect(descreverRegra({ passos: [{ tipo: "sequencia" }, { tipo: "limpeza", operacao: "zeros", parametro: 2 }] })).toBe("sequência a partir de 1 → Zeros à esquerda 2");
  });
});

describe("consolidar com regras, domínio e filtros", () => {
  const linhas = [
    { chave: "A1", ntz: "11", loc: "UC", dsccpm: "", qtd: 2, dc: "D", val: 100, tuc: "190", tb: "2", a2: "1" },
    { chave: "A2", ntz: "11", loc: "COM", dsccpm: "", qtd: 1, dc: "C", val: 50, tuc: "160", tb: "0", a2: "" },
    { chave: "A3", ntz: "62", loc: "", dsccpm: "NAT.184", qtd: 0, dc: "D", val: 30, tuc: "", tb: "", a2: "" },
    { chave: "A4", ntz: "62", loc: "", dsccpm: "OUTRO", qtd: 0, dc: "D", val: 20, tuc: "", tb: "", a2: "" },
    { chave: "A5", ntz: "9", loc: "", dsccpm: "", qtd: 0, dc: "D", val: 10, tuc: "", tb: "", a2: "" },
    { chave: "A6", ntz: "2184", loc: "", dsccpm: "", qtd: 0, dc: "D", val: 7, tuc: "", tb: "", a2: "" },
    { chave: "A7", ntz: "2184", loc: "", dsccpm: "", qtd: 0, dc: "C", val: 3, tuc: "", tb: "", a2: "" },
  ];
  const base: Fonte = { id: F, arquivo: "mov.xlsx", aba: "Mov", colunas: Object.keys(linhas[0]!), linhas };
  const o86: Fonte = { id: "o86.xlsx › O86", arquivo: "o86.xlsx", aba: "O86", colunas: ["chave_primaria"], linhas: [{ chave_primaria: "A2" }] };
  const destino = { aba: "ROA", titulo: "ROA", colunas: ["IDE_RO_ANALITICO", "CD_NG", "CD_CA", "QTD", "UNIDADE", "VL_TOT", "FLG_INCOR_OE", "FLG_DOA_OE"].map((c) => ({ nome: c, codigo: c })) };
  const ng = (tabelaId = "nat"): Regra => ({ passos: [
    { tipo: "condicional", casos: [{ condicoes: [{ de: col("ntz"), operador: "igual", valor: "11" }, { de: col("loc"), operador: "igual", valor: "UC" }], resultado: { tipo: "constante", valor: 1 } }, { condicoes: [{ de: col("ntz"), operador: "igual", valor: "11" }, { de: col("loc"), operador: "igual", valor: "COM" }], resultado: { tipo: "constante", valor: 2 } }], senao: { tipo: "constante", valor: null } },
    { tipo: "dominio", tabelaId, tabelaNome: "Natureza x NG/CA", colunaResultado: "CD_NG", chaves: [col("ntz")], seVazio: true, quando: [{ de: col("ntz"), operador: "diferente", valor: "11" }] },
  ] });
  const mapa: ItemMapa[] = [
    { codigo: "IDE_RO_ANALITICO", origem: null, regra: { passos: [{ tipo: "sequencia" }] } },
    { codigo: "CD_NG", origem: null, regra: ng() },
    { codigo: "CD_CA", origem: null, regra: { passos: [
      { tipo: "regex", de: col("dsccpm"), padrao: "^NAT\\.18\\d$", grupo: 0, quando: [{ de: col("ntz"), operador: "igual", valor: "62" }] },
      { tipo: "dominio", tabelaId: "nat", tabelaNome: "Natureza x NG/CA", colunaResultado: "CD_CA", chaves: [{ tipo: "atual" }], quando: [{ de: { tipo: "atual" }, operador: "preenchido" }] },
      { tipo: "dominio", tabelaId: "nat", tabelaNome: "Natureza x NG/CA", colunaResultado: "CD_CA", chaves: [col("ntz")], seVazio: true, quando: [{ de: col("ntz"), operador: "diferente", valor: "11" }] },
    ] } },
    { codigo: "QTD", origem: null, regra: { aplicarSe: [{ de: col("CD_NG", CAMPO_ANEEL), operador: "igual", valor: "1;2" }], senao: 0, passos: [{ tipo: "valor", de: col("qtd") }, { tipo: "sinal", indicador: col("dc"), positivos: "D", negativos: "C" }] } },
    { codigo: "UNIDADE", origem: null, regra: { aplicarSe: [{ de: col("CD_NG", CAMPO_ANEEL), operador: "igual", valor: "1;2" }], passos: [{ tipo: "dominio", tabelaId: "um", tabelaNome: "Unidade de Medida", colunaResultado: "UNIDADE", chaves: [col("tuc"), col("tb"), col("a2")] }] } },
    { codigo: "VL_TOT", origem: null, regra: { passos: [{ tipo: "valor", de: col("val") }, { tipo: "sinal", indicador: col("dc"), positivos: "D", negativos: "C" }] } },
    { codigo: "FLG_INCOR_OE", origem: null, regra: { passos: [{ tipo: "existencia", em: { fonte: o86.id, coluna: "chave_primaria" }, chave: col("chave") }] } },
    { codigo: "FLG_DOA_OE", origem: null, regra: { passos: [{ tipo: "constante", valor: 0 }] } },
  ];
  const juncao = { base: F, ligacoes: [], filtros: [{ coluna: "ntz", operador: "igual" as const, valor: "9;53;55;56;84;96", acao: "excluir" as const }] };
  const r = consolidar([base, o86], juncao, mapa, destino, { dominios: [natureza, unidade], rastrear: 5 });

  it("filtro de exclusão conta as linhas removidas", () => { expect(r.linhas).toHaveLength(6); expect(r.excluidasPorFiltro).toEqual([1]); expect(r.filtradas).toBe(1); });
  it("NG por UC/COM, CA por NAT.18x ou padrão da natureza — contrato de tipo texto do ROA", () => {
    expect(r.linhas.map((l) => l["CD_NG"])).toEqual(["1", "2", "3", "3", "4", "4"]);
    expect(r.linhas.map((l) => l["CD_CA"])).toEqual([null, null, "3", "5", "5", "5"]);
  });
  it("QTD com sinal só para NG 1/2, unidade com curinga e regra COM", () => {
    expect(r.linhas.map((l) => l["QTD"])).toEqual([2, -1, 0, 0, 0, 0]);
    expect(r.linhas.map((l) => l["UNIDADE"])).toEqual(["KG", "UN", null, null, null, null]);
  });
  it("sinal no valor, sequência, existência e constante", () => {
    expect(r.linhas.map((l) => l["VL_TOT"])).toEqual([100, -50, 30, 20, 7, -3]);
    expect(r.linhas.map((l) => l["IDE_RO_ANALITICO"])).toEqual([1, 2, 3, 4, 5, 6]);
    expect(r.linhas.map((l) => l["FLG_INCOR_OE"])).toEqual([0, 1, 0, 0, 0, 0]);
    expect(r.linhas[0]!["FLG_DOA_OE"]).toBe(0);
  });
  it("prévia traz origem, valor calculado e regra aplicada", () => {
    expect(r.rastros).toHaveLength(5);
    expect(r.rastros[0]!["VL_TOT"]).toEqual({ origem: 100, valor: 100, regra: "Valor de coluna → Sinal por indicador" });
  });
  it("apagar a natureza 2184 acusa as linhas sem mapeamento com valor afetado", () => {
    const sem = { ...natureza, linhas: natureza.linhas.filter((l) => l.valores["CODNTZ_LCT"] !== "2184") };
    const r2 = consolidar([base, o86], juncao, mapa, destino, { dominios: [sem, unidade] });
    const item = r2.semMapeamento.find((x) => x.chaves[0] === "2184");
    expect(item).toEqual({ tabela: "Natureza x NG/CA", chaves: ["2184"], linhas: 2, valor: 4 });
    expect(r.semMapeamento).toEqual([]);
  });
  it("coluna ausente invalida a regra e reaproveitamento troca o nome do arquivo", () => {
    expect(validarMapa(mapa, [{ ...base, colunas: ["chave"] }], destino).find((m) => m.codigo === "VL_TOT")?.regra).toBeUndefined();
    const novo = reaproveitarMapa(mapa, [{ ...base, id: "mov-v2.xlsx › Mov", arquivo: "mov-v2.xlsx" }, o86], destino);
    const v = novo.find((m) => m.codigo === "VL_TOT")?.regra?.passos[0];
    expect(v && v.tipo === "valor" && v.de.tipo === "coluna" ? v.de.fonte : null).toBe("mov-v2.xlsx › Mov");
  });
  it("configurações antigas sem regra seguem iguais", () => {
    const r3 = consolidar([base], { base: F, ligacoes: [] }, [{ codigo: "VL_TOT", origem: { fonte: F, coluna: "val" } }], destino);
    expect(r3.linhas[0]!["VL_TOT"]).toBe(100); expect(r3.semMapeamento).toEqual([]);
  });
});

describe('T10 — premissa encontrada, curinga e ausência',()=>{
  it('a chave composta exata vence o curinga; ausência não gera valor nem premissa',()=>{
    const t={nome:'Unidade de Medida',descricao:'',colunasChave:['TUC','TB','A2'],colunasResultado:['UNIDADE'],linhas:[
      {valores:{TUC:'*',TB:'00',A2:'*',UNIDADE:'UN'},status:'premissa' as const,fonte:'COM'},
      {valores:{TUC:'190',TB:'00',A2:'*',UNIDADE:'M'},status:'premissa' as const,fonte:'COM 190'},
      {valores:{TUC:'190',TB:'02',A2:'03',UNIDADE:'M'},status:'validado' as const,fonte:'Oficial'},
    ]};
    const r:Regra={passos:[{tipo:'dominio',tabelaId:'um',tabelaNome:t.nome,colunaResultado:'UNIDADE',chaves:[col('tuc'),col('tb'),col('a2')],rastrearPremissa:true}]};
    const ocorrencias:unknown[]=[];
    const executar=(l:Record<string,unknown>)=>executarRegra(r,{indice:9,valor:ref=>l[ref.coluna],existe:()=>false,dominio:()=>t,ocorrenciaDominio:(...args)=>ocorrencias.push(args)},()=>{});
    expect(executar({tuc:190,tb:2,a2:3}).valor).toBe('M');expect(ocorrencias).toEqual([]);
    expect(executar({tuc:190,tb:0,a2:0})).toMatchObject({valor:'M'});expect(ocorrencias[0]).toEqual(['premissa',t.nome,[190,0,0],'COM 190']);
    expect(executar({tuc:255,tb:0,a2:0}).valor).toBe('UN');
    const n=ocorrencias.length;expect(executar({tuc:999,tb:99,a2:1}).valor).toBeNull();expect(ocorrencias).toHaveLength(n);
    expect(descreverRegra(r)).toContain('a linha mais exata tem prioridade');
  });
  it('chave simples exata vence o curinga e ausência sem padrão não vira zero',()=>{
    const t={nome:'Teste',descricao:'',colunasChave:['N'],colunasResultado:['CA'],linhas:[{valores:{N:'*',CA:5},status:'validado' as const},{valores:{N:20,CA:1},status:'validado' as const}]};
    const r:Regra={passos:[{tipo:'dominio',tabelaId:'n',tabelaNome:'Teste',colunaResultado:'CA',chaves:[col('n')]}]};
    expect(executarRegra(r,{indice:0,valor:()=>20,existe:()=>false,dominio:()=>t},()=>{}).valor).toBe(1);
    expect(executarRegra(r,{indice:0,valor:()=>999,existe:()=>false,dominio:()=>({...t,linhas:t.linhas.slice(1)})},()=>{}).valor).toBeNull();
  });
});

it('T10 agrega premissas por campo/chave com contagem e valor, sem duplicar natureza sem NG',()=>{
  const base:Fonte={id:F,arquivo:'mov.xlsx',aba:'Mov',colunas:['ntz','tuc','tb','a2','val'],linhas:[{ntz:53,tuc:190,tb:0,a2:0,val:10},{ntz:53,tuc:190,tb:0,a2:0,val:15}]};
  const nat={id:'nat',nome:'Natureza x NG/CA',descricao:'',colunasChave:['CODNTZ_LCT'],colunasResultado:['CD_NG','CD_CA'],linhas:[{valores:{CODNTZ_LCT:53,CD_NG:null,CD_CA:null},status:'validado' as const}]};
  const um={id:'um',nome:'Unidade de Medida',descricao:'',colunasChave:['TUC','TB','A2'],colunasResultado:['UNIDADE'],linhas:[{valores:{TUC:190,TB:'00',A2:'*',UNIDADE:'M'},status:'premissa' as const,fonte:'COM 190'}]};
  const destino={aba:'ROA',titulo:'ROA',colunas:['CD_NG','CD_CA','UNIDADE','VL_TOT'].map(codigo=>({codigo,nome:codigo}))};
  const mapa:ItemMapa[]=[...['CD_NG','CD_CA'].map(codigo=>({codigo,origem:null,regra:{passos:[{tipo:'dominio' as const,tabelaId:'nat',tabelaNome:nat.nome,colunaResultado:codigo,chaves:[col('ntz')],rastrearPremissa:true}]}})),{codigo:'UNIDADE',origem:null,regra:{passos:[{tipo:'dominio',tabelaId:'um',tabelaNome:um.nome,colunaResultado:'UNIDADE',chaves:[col('tuc'),col('tb'),col('a2')],rastrearPremissa:true}]}},{codigo:'VL_TOT',origem:{fonte:F,coluna:'val'}}];
  const r=consolidar([base],{base:F,ligacoes:[]},mapa,destino,{dominios:[nat,um],rastrear:2});
  expect(r.linhas).toHaveLength(2);expect(r.linhas[0]).toMatchObject({CD_NG:null,CD_CA:null,UNIDADE:'M',VL_TOT:10});
  expect(r.avisos.filter(x=>x.includes('natureza sem NG na tabela de domínio'))).toHaveLength(1);
  expect(r.avisos.find(x=>x.includes('natureza sem NG na tabela de domínio'))).toContain('2 linha(s); valor afetado 25,00');
  expect(r.avisos.find(x=>x.startsWith('UNIDADE: Premissa (validar)'))).toContain('2 linha(s); valor afetado 25,00');
  expect(r.rastros[1]?.['UNIDADE']?.regra).toContain('linha 2');
});

it('diagnóstico opcional observa fallback e sinal sem alterar valores; sem diagnóstico mantém aviso legado',()=>{
  const regra:Regra={passos:[{tipo:'valor',de:{tipo:'constante',valor:10}},{tipo:'sinal',indicador:{tipo:'constante',valor:'X'},positivos:'D',negativos:'C'}]};
  const avisos:string[]=[];const eventos:unknown[]=[];
  const ctx={indice:0,valor:()=>null,existe:()=>false};
  const antigo=executarRegra(regra,ctx,a=>avisos.push(a));
  expect(avisos).toEqual(['Indicador "X" sem sinal definido.']);
  const novo=executarRegra(regra,{...ctx,diagnostico:e=>{eventos.push(e);return e.tipo==='sinal';}},()=>{throw new Error('aviso legado duplicado');});
  expect(novo).toEqual(antigo);expect(eventos).toContainEqual({tipo:'sinal',indicador:'X'});
  executarRegra({passos:[{tipo:'constante',valor:5,seVazio:true}]},{...ctx,diagnostico:e=>{eventos.push(e);return false;}},()=>undefined);
  expect(eventos).toContainEqual({tipo:'constante',passo:{tipo:'constante',valor:5,seVazio:true},anterior:null});
});
