import { describe, expect, it } from "vitest";
import { aplicarPerfil, compararPerfis, nomeCombina, perfilDaConfiguracao, reconhecer } from "./perfis";
import { PERFIL_ROA_PADRAO, criarDefinicaoT10 } from "./perfil-roa-padrao";
import { consolidar, type Fonte } from "./formatacao";
import type { AbaLayout } from "./layout-aneel";

const MOV_COLS = ["chave_primaria", "codreg_ano", "codobra", "codcps", "codarea_lct", "cod_material", "dsccpm_his_lct", "codntz_lct_lct", "local_quantidade", "qtdund_fsc_lct", "inddeb_crd_lct", "tuc", "tb", "a2", "a3", "a4", "a5", "a6", "vallct_lct", "anoctz_lct", "mesctz_lct", "diactz_lct", "numtip_ist", "nomecdr", "numdoc_obr", "serie_nf", "doccdr", "dschis_lct", "uar"];
const CHAVE = "02026-00009-00086-0000000100-00001-00483";
const mov: Fonte = { id: "movimento-obra-odi.xlsx › movimento-obra-odi", arquivo: "movimento-obra-odi.xlsx", aba: "movimento-obra-odi", colunas: MOV_COLS, linhas: [
  { chave_primaria: CHAVE, codreg_ano: 926, codobra: 399, codcps: 56, codarea_lct: 1, cod_material: null, dsccpm_his_lct: "2/651711 X", codntz_lct_lct: 11, local_quantidade: "UC", qtdund_fsc_lct: 3, inddeb_crd_lct: "C", tuc: 230, tb: 1, a2: 0, a3: null, a4: null, a5: null, a6: null, vallct_lct: 10, anoctz_lct: 2026, mesctz_lct: 9, diactz_lct: 2, numtip_ist: 81, nomecdr: "F", numdoc_obr: "12+3", serie_nf: "001", doccdr: "12.345/0001-00", dschis_lct: "D", uar: 7 },
  { chave_primaria: "x", codreg_ano: 1, codobra: 2, codntz_lct_lct: 9, vallct_lct: 5, inddeb_crd_lct: "D" },
] };
const o86: Fonte = { id: "origem-86-2.xlsx › origem-86", arquivo: "origem-86-2.xlsx", aba: "origem-86", colunas: ["anoctz_lct", "mesctz_lct", "codorg_lct_lct", "numflc_lct", "numfol_lct", "numlin_lct"], linhas: [{ anoctz_lct: 2026, mesctz_lct: 9, codorg_lct_lct: 86, numflc_lct: 100, numfol_lct: 1, numlin_lct: 483 }] };
const mat: Fonte = { id: "materiais.xlsx › materiais", arquivo: "materiais.xlsx", aba: "materiais", colunas: ["codmat"], linhas: [{ codmat: 1 }] };
const o65: Fonte = { id: "origem-65.xlsx › origem-65", arquivo: "origem-65.xlsx", aba: "origem-65", colunas: ["codorg_lct_lct", "vallct_lct"], linhas: [{ codorg_lct_lct: 65, vallct_lct: 1 }] };
const CODIGOS = ["IDE_RO_ANALITICO", "CD_ODI", "CD_SUBODI", "CD_CLS_CUSTO", "COD_ITEM", "CD_NG", "CD_CA", "FLG_PLPT", "QTD", "UNIDADE", "VL_TOT", "DT_LCMTO", "CD_PEDIDO", "TXT_DOC", "NR_TI", "NR_TUC", "NR_A1", "NR_A2", "NR_A3", "NR_A4", "NR_A5", "NR_A6", "TXT_NOM_FORN", "TXT_NF", "TXT_ITEMNF", "NR_SERIENF", "CNPJ_FORN", "FLG_DOA_OE", "FLG_INCOR_OE", "DESCRICAO", "Cod_UAR", "CodigodaNaturezadosGasto"];
const roa: AbaLayout = { aba: "ROA", titulo: "ROA", colunas: CODIGOS.map((codigo) => ({ codigo, nome: codigo })) };
const DOM = [{ id: "nat", nome: "Natureza x NG/CA" }, { id: "um", nome: "Unidade de Medida" }];
const tabelas = [
  { id: "nat", nome: "Natureza x NG/CA", descricao: "", colunasChave: ["CODNTZ_LCT"], colunasResultado: ["CD_NG", "CD_CA"], linhas: [{ valores: { CODNTZ_LCT: 11, CD_NG: null, CD_CA: 1 }, status: "validado" as const }] },
  { id: "um", nome: "Unidade de Medida", descricao: "", colunasChave: ["TUC", "TB", "A2"], colunasResultado: ["UNIDADE"], linhas: [{ valores: { TUC: 230, TB: "01", A2: "*", UNIDADE: "UN" }, status: "validado" as const }] },
];

describe("perfis de configuração", () => {
  it("reconhece nomes com sufixo de cópia e recusa nomes parecidos", () => {
    expect(nomeCombina("origem-86-2.xlsx", "origem-86")).toBe(true);
    expect(nomeCombina("BRR_movimento-obra-odi.xlsx", "movimento-obra-odi")).toBe(true);
    expect(nomeCombina("origem-865.xlsx", "origem-86")).toBe(false);
    expect(nomeCombina("origem-65.xlsx", "origem-86")).toBe(false);
  });
  it("reconhece partes numéricas compostas sem aceitar sufixos livres ou códigos parecidos", () => {
    expect(nomeCombina("movimento-obra-odi 1 e 2.xlsx", "movimento-obra-odi")).toBe(true);
    expect(nomeCombina("movimento-obra-odi 1 e 2 e 3.csv", "movimento-obra-odi")).toBe(true);
    expect(nomeCombina("movimento-obra-odi 1 e materiais.xlsx", "movimento-obra-odi")).toBe(false);
    expect(nomeCombina("movimento-obra-odi-extra.xlsx", "movimento-obra-odi")).toBe(false);
    expect(nomeCombina("origem-865 1 e 2.xlsx", "origem-86")).toBe(false);
    const composto = {...mov,id:"movimento-obra-odi 1 e 2.xlsx › movimento",arquivo:"movimento-obra-odi 1 e 2.xlsx"};
    const fontes = [composto,mat,o65,o86];
    const rec = reconhecer(PERFIL_ROA_PADRAO,fontes);
    expect(rec.reconhecido).toBe(true);
    expect(aplicarPerfil("ROA · padrão",PERFIL_ROA_PADRAO,rec,fontes,roa,DOM).configurados).toBe(32);
    const semColuna = {...composto,colunas:composto.colunas.filter(c=>c!=="doccdr")};
    const incompletas = [semColuna,mat,o65,o86];
    expect(aplicarPerfil("ROA · padrão",PERFIL_ROA_PADRAO,reconhecer(PERFIL_ROA_PADRAO,incompletas),incompletas,roa,DOM).configurados).toBe(31);
  });
  it("ROA · padrão: reconhece 4 arquivos + origem-51 vazia e aplica 32 de 32 campos com a ligação origem-86", () => {
    const fontes = [mov, mat, o65, o86];
    const rec = reconhecer(PERFIL_ROA_PADRAO, fontes, ["origem-51.xlsx"]);
    expect(rec.reconhecido).toBe(true);
    expect(rec.arquivos.filter((a) => a.arquivo).length).toBe(5);
    const ap = aplicarPerfil("ROA · padrão v1", PERFIL_ROA_PADRAO, rec, fontes, roa, DOM);
    expect(ap.configurados).toBe(32);
    expect(ap.faltas).toEqual([]);
    expect(ap.juncao.base).toBe(mov.id);
    expect(ap.juncao.ligacoes.some((l) => l.fonte === o86.id && l.chaveBase === "chave_primaria")).toBe(true);
    expect(ap.mapa.every((m) => m.propostaPerfil && m.revisado === false)).toBe(true);
    const s = consolidar(fontes, ap.juncao, ap.mapa, roa, { dominios: tabelas });
    expect(s.linhas.length).toBe(1); // natureza 9 excluída
    const l = s.linhas[0]!;
    expect(l["FLG_INCOR_OE"]).toBe(1);
    expect(s.resumoLigacoes?.find((r) => r.fonte === o86.id)).toMatchObject({ casadas: 1, naoCasadas: 0 });
    expect(l).toMatchObject({ CD_SUBODI: "926-399", CD_NG: "1", COD_ITEM: "651711", QTD: -3, VL_TOT: -10, NR_A1: "01", NR_A2: "00", UNIDADE: "UN", TXT_NF: "123", CNPJ_FORN: "12345000100", NR_SERIENF: "001", Cod_UAR: 7, FLG_DOA_OE: 0 });
  });
  it.each([1,2,3,4,5,6])("semente atual/T10 produz NG e CA %s como texto e preserva nulos e outros tipos",(codigo)=>{
    const fontes=[{...mov,linhas:[{...mov.linhas[0],codntz_lct_lct:100+codigo},{...mov.linhas[0],chave_primaria:'SEM-NG',codntz_lct_lct:200}]},mat,o65,o86];
    const ds=tabelas.map(d=>d.id==='nat'?{...d,linhas:[{valores:{CODNTZ_LCT:100+codigo,CD_NG:codigo,CD_CA:codigo},status:'validado' as const},{valores:{CODNTZ_LCT:200,CD_NG:null,CD_CA:null},status:'validado' as const}]}:d);
    for(const perfil of [PERFIL_ROA_PADRAO,criarDefinicaoT10(PERFIL_ROA_PADRAO)]) {
      const ap=aplicarPerfil('Semente explícita',perfil,reconhecer(perfil,fontes),fontes,roa,DOM);
      const linhas=consolidar(fontes,ap.juncao,ap.mapa,roa,{dominios:ds}).linhas;
      expect(linhas[0]).toMatchObject({CD_NG:String(codigo),CD_CA:String(codigo),VL_TOT:-10,FLG_DOA_OE:0,FLG_INCOR_OE:1});
      expect(typeof linhas[0]?.['QTD']).toBe('number');expect(typeof linhas[0]?.['DT_LCMTO']).toBe('number');
      expect(linhas[0]?.['NR_TUC']).toBe('230');
      expect(linhas[1]?.['CD_NG']).toBeNull();expect(linhas[1]?.['CD_CA']).toBeNull();
    }
  });
  it("lista exatamente o que falta e aplica o possível", () => {
    const semCol = { ...mov, colunas: mov.colunas.filter((c) => c !== "doccdr") };
    const rec = reconhecer(PERFIL_ROA_PADRAO, [semCol, mat, o65]);
    expect(rec.reconhecido).toBe(false);
    expect(rec.faltas).toContain("falta o arquivo origem-86 (existência)");
    const ap = aplicarPerfil("P", PERFIL_ROA_PADRAO, rec, [semCol, mat, o65], roa, DOM);
    expect(ap.faltas).toContain("CNPJ_FORN: falta a coluna doccdr no arquivo movimento-obra-odi.xlsx");
    expect(ap.mapa.find((m) => m.codigo === "CNPJ_FORN")?.regra).toBeUndefined();
    expect(ap.configurados).toBe(30); // sem CNPJ_FORN e FLG_INCOR_OE
  });
  it("perfil salvo da configuração reaplica igual e a comparação mostra só o campo alterado", () => {
    const fontes = [mov, mat, o65, o86];
    const ap = aplicarPerfil("P", PERFIL_ROA_PADRAO, reconhecer(PERFIL_ROA_PADRAO, fontes), fontes, roa, DOM);
    const d = perfilDaConfiguracao("L", "ROA", fontes, ap.juncao, ap.mapa, DOM);
    const ap2 = aplicarPerfil("P", d, reconhecer(d, fontes), fontes, roa, DOM);
    expect(ap2.configurados).toBe(32);
    const d2 = { ...d, campos: d.campos.map((c) => (c.codigo === "CD_ODI" ? { ...c, justificativa: "x" } : c)) };
    expect(compararPerfis(d, d2).map((x) => x.item)).toEqual(["CD_ODI"]);
  });
});
