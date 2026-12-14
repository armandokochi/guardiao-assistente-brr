import type { DefinicaoPerfil } from "./perfis";
import type { ItemMapa } from "./formatacao";
import type { Condicao, Operando, Passo, Regra } from "./regras-campo";
import { CAMPO_ANEEL } from "./regras-campo";
import { SINONIMOS_ROA } from "./sinonimos-vinculo";

/** Perfil aprovado "ROA · padrão" (v1): definido pela área de negócio; regras só com passos fixos, sem código livre. */
export const NOME_PERFIL_ROA = "ROA · padrão";
const MOV = "movimento-obra-odi";
const col = (coluna: string, fonte = MOV): Operando => ({ tipo: "coluna", fonte, coluna });
const k = (valor: string | number | null): Operando => ({ tipo: "constante", valor });
const campo = (c: string): Operando => ({ tipo: "coluna", fonte: CAMPO_ANEEL, coluna: c });
const se = (de: Operando, operador: Condicao["operador"], valor?: string): Condicao => ({ de, operador, ...(valor !== undefined ? { valor } : {}) });
const ng12 = [se(campo("CD_NG"), "igual", "1;2")];
const regra = (passos: Passo[], extra: Partial<Regra> = {}): Regra => ({ passos, ...extra });
const r = (codigo: string, passos: Passo[], justificativa: string, extra: Partial<ItemMapa> & { aplicarSe?: Condicao[] } = {}): ItemMapa => {
  const { aplicarSe, ...resto } = extra;
  return { codigo, origem: null, regra: regra(passos, aplicarSe ? { aplicarSe } : {}), justificativa, ...resto };
};
const valor = (c: string): Passo => ({ tipo: "valor", de: col(c) });
const nulo = (codigo: string) => r(codigo, [{ tipo: "constante", valor: null }], "Sempre vazio.");
const NAT = "Natureza x NG/CA", UN = "Unidade de Medida";
const sinal: Passo = { tipo: "sinal", indicador: col("inddeb_crd_lct"), positivos: "D", negativos: "C" };
const atributo = (codigo: string, c: string, n: string) => r(codigo, [valor(c), { tipo: "limpeza", operacao: "zeros", parametro: 2 }], `${c} com 2 dígitos (atributo ${n}); só NG 1/2.`, { aplicarSe: ng12, tipoSaida: "texto" });

const campos: ItemMapa[] = [
  r("IDE_RO_ANALITICO", [{ tipo: "sequencia" }], "Sequência 1..n."),
  r("CD_ODI", [valor("codcps")], "codcps."),
  r("CD_SUBODI", [valor("subodi_perfil")], 'codreg_ano & "-" & codobra.'),
  r("CD_CLS_CUSTO", [valor("codarea_lct")], "codarea_lct."),
  r("COD_ITEM", [valor("cod_material"), { tipo: "regex", de: col("dsccpm_his_lct"), padrao: "^2/(\\d+)", grupo: 1, seVazio: true }], "coalesce(cod_material, número após 2/ em dsccpm_his_lct); só NG 1/2. Saída em texto, preservando zeros existentes.", { aplicarSe: ng12, tipoSaida: "texto" }),
  r("CD_NG", [
    { tipo: "dominio", tabelaId: "", tabelaNome: NAT, colunaResultado: "CD_NG", chaves: [col("codntz_lct_lct")], quando: [se(col("codntz_lct_lct"), "diferente", "11")] },
    { tipo: "condicional", casos: [{ condicoes: [se(col("local_quantidade"), "igual", "UC")], resultado: k(1) }, { condicoes: [se(col("local_quantidade"), "igual", "COM")], resultado: k(2) }], senao: k(null), quando: [se(col("codntz_lct_lct"), "igual", "11")] },
  ], "Tabela Natureza x NG/CA; natureza 11: local_quantidade UC = 1, COM = 2. Saída em texto conforme formato oficial @.", { tipoSaida: "texto" }),
  r("CD_CA", [
    { tipo: "regex", de: col("dsccpm_his_lct"), padrao: "(NAT\\.18\\d)", grupo: 1, ignorarCaixa: true, quando: [se(col("codntz_lct_lct"), "igual", "62")] },
    { tipo: "limpeza", operacao: "maiusculas", quando: [se(col("codntz_lct_lct"), "igual", "62")] },
    { tipo: "dominio", tabelaId: "", tabelaNome: NAT, colunaResultado: "CD_CA", chaves: [{ tipo: "atual" }], quando: [se(col("codntz_lct_lct"), "igual", "62"), se({ tipo: "atual" }, "preenchido")] },
    { tipo: "constante", valor: 5, seVazio: true, quando: [se(col("codntz_lct_lct"), "igual", "62")] },
    { tipo: "dominio", tabelaId: "", tabelaNome: NAT, colunaResultado: "CD_CA", chaves: [col("codntz_lct_lct")], quando: [se(col("codntz_lct_lct"), "diferente", "62")] },
  ], "Tabela Natureza x NG/CA; natureza 62: chave NAT.18x do complemento, senão CA 5. Saída em texto conforme formato oficial @.", { tipoSaida: "texto" }),
  nulo("FLG_PLPT"),
  r("QTD", [valor("qtdund_fsc_lct"), sinal, { tipo: "constante", valor: 0, quando: [se(campo("CD_NG"), "diferente", "1;2")] }], "qtdund_fsc_lct × sinal D/C; 0 se NG não for 1/2."),
  r("UNIDADE", [{ tipo: "dominio", tabelaId: "", tabelaNome: UN, colunaResultado: "UNIDADE", chaves: [col("tuc"), col("tb"), col("a2")], quando: [se(col("tuc"), "preenchido")] }], "Tabela Unidade de Medida (tuc, tb, a2), inclusive a regra COM sem atributos (premissa)."),
  r("VL_TOT", [valor("vallct_lct"), sinal], "vallct_lct × sinal (D = +1, C = −1)."),
  r("DT_LCMTO", [{ tipo: "data", ano: col("anoctz_lct"), mes: col("mesctz_lct"), dia: col("diactz_lct") }], "data(anoctz_lct, mesctz_lct, diactz_lct).", { tipoSaida: "data" }),
  nulo("CD_PEDIDO"),
  r("TXT_DOC", [valor("chave_primaria")], "chave_primaria.", { tipoSaida: "texto" }),
  r("NR_TI", [valor("numtip_ist")], "numtip_ist."),
  r("NR_TUC", [valor("tuc")], "tuc em texto, preservando zeros existentes.", { tipoSaida: "texto" }),
  atributo("NR_A1", "tb", "A1"), atributo("NR_A2", "a2", "A2"), atributo("NR_A3", "a3", "A3"), atributo("NR_A4", "a4", "A4"), atributo("NR_A5", "a5", "A5"), atributo("NR_A6", "a6", "A6"),
  r("TXT_NOM_FORN", [valor("nomecdr"), { tipo: "limpeza", operacao: "truncar", parametro: 40 }], "nomecdr (40 posições).", { tipoSaida: "texto" }),
  r("TXT_NF", [valor("numdoc_obr"), { tipo: "limpeza", operacao: "remover", parametro: "+" }], 'numdoc_obr sem "+".', { tipoSaida: "texto" }),
  nulo("TXT_ITEMNF"),
  r("NR_SERIENF", [valor("serie_nf")], "serie_nf (texto).", { tipoSaida: "texto" }),
  r("CNPJ_FORN", [valor("doccdr"), { tipo: "limpeza", operacao: "digitos" }], "doccdr só dígitos.", { tipoSaida: "texto" }),
  r("FLG_DOA_OE", [{ tipo: "constante", valor: 0 }], "Sempre 0."),
  r("FLG_INCOR_OE", [{ tipo: "existencia", em: { fonte: "origem-86", coluna: "chave_perfil_86" }, chave: col("chave_primaria") }], "Existência da chave_primaria na origem-86."),
  r("DESCRICAO", [valor("dschis_lct"), { tipo: "limpeza", operacao: "truncar", parametro: 25 }], "dschis_lct (25 posições).", { tipoSaida: "texto" }),
  r("Cod_UAR", [valor("uar")], "uar; só NG 1.", { aplicarSe: [se(campo("CD_NG"), "igual", "1")] }),
  r("Codigo da Natureza dos Gasto", [valor("codntz_lct_lct")], "codntz_lct_lct."),
];

export const PERFIL_ROA_PADRAO: DefinicaoPerfil = {
  layoutNome: "Layout_Quadros ANEEL",
  aba: "ROA",
  arquivos: [
    { chave: MOV, padraoNome: "movimento-obra-odi", papel: "base", obrigatorio: true, colunas: ["chave_primaria", "codreg_ano", "codobra", "codntz_lct_lct", "vallct_lct", "inddeb_crd_lct"] },
    { chave: "materiais", padraoNome: "materiais", papel: "cadastro", obrigatorio: true, colunas: ["codmat"], observacao: "Cadastro por codmat." },
    { chave: "origem-65", padraoNome: "origem-65", papel: "conciliacao", obrigatorio: true, colunas: ["codorg_lct_lct", "vallct_lct"], observacao: "Conciliação: codorg_lct_lct = 65." },
    { chave: "origem-86", padraoNome: "origem-86", papel: "existencia", obrigatorio: true, colunas: ["anoctz_lct", "mesctz_lct", "codorg_lct_lct", "numflc_lct", "numfol_lct", "numlin_lct"], observacao: "Existência por chave composta." },
    ...["51", "52", "54", "55", "60"].map((n) => ({ chave: `origem-${n}`, padraoNome: `origem-${n}`, papel: "ignorado" as const, obrigatorio: false, colunas: [], observacao: "Ignorada no ROA." })),
  ],
  juncao: {
    base: MOV,
    ligacoes: [
      { fonte: "materiais", chaveBase: "cod_material", chaveFonte: "codmat" },
      { fonte: "origem-86", chaveBase: "chave_primaria", chaveFonte: "chave_perfil_86" },
    ],
    filtros: [{ coluna: "codntz_lct_lct", operador: "igual", valor: "9", acao: "excluir" }],
    derivadas: [
      { fonte: MOV, nome: "subodi_perfil", partes: [{ coluna: "codreg_ano" }, { texto: "-" }, { coluna: "codobra" }] },
      { fonte: "origem-86", nome: "chave_perfil_86", partes: [{ texto: "0" }, { coluna: "anoctz_lct", digitos: 4 }, { texto: "-" }, { coluna: "mesctz_lct", digitos: 5 }, { texto: "-" }, { coluna: "codorg_lct_lct", digitos: 5 }, { texto: "-" }, { coluna: "numflc_lct", digitos: 10 }, { texto: "-" }, { coluna: "numfol_lct", digitos: 5 }, { texto: "-" }, { coluna: "numlin_lct", digitos: 5 }] },
    ],
  },
  campos,
  dominios: [NAT, UN],
  sinonimos: Object.fromEntries(Object.entries(SINONIMOS_ROA).map(([c, v]) => [c, [...v]])),
};

/** Deriva somente T10 da versão explicitamente escolhida; nunca substitui a versão vigente. */
export function criarDefinicaoT10(origem: DefinicaoPerfil): DefinicaoPerfil {
  const explicacoes: Record<string, string> = {
    CD_NG: 'T10: Natureza x NG/CA por codntz_lct_lct; chave exata prevalece sobre "*". Natureza 11 mantém UC/COM. Naturezas sem NG retornam vazio com contagem/valor; não excluem linhas.',
    CD_CA: 'T10: Natureza x NG/CA; NAT.181–NAT.185 do complemento só na natureza 62; chave exata prevalece sobre "*". Demais passos, inclusive fallback CA 5 e seus avisos, preservados.',
    UNIDADE: 'T10: Unidade de Medida por (tuc, tb de 2 dígitos, a2 de 2 dígitos ou "*"). A linha mais exata prevalece; a tabela prevalece sobre dscund_med_uc. Premissa só de linhas encontradas (COM sem atributos: UN; TUC 190: M). Sem correspondência: vazio.',
  };
  return {
    ...origem,
    campos: origem.campos.map((m) => !explicacoes[m.codigo] || !m.regra ? m : {
      ...m, justificativa: explicacoes[m.codigo]!,
      regra: { ...m.regra, passos: m.regra.passos.map((p) => p.tipo === "dominio" ? { ...p, rastrearPremissa: true } : p) },
    }),
  };
}

export const PERFIL_ROA_T10 = criarDefinicaoT10(PERFIL_ROA_PADRAO);


/** T13 derives only application conditions from the explicitly selected version. */
export const CAMPOS_T13 = ["NR_TUC", "NR_A1", "NR_A2", "NR_A3", "NR_A4", "NR_A5", "NR_A6", "UNIDADE", "Cod_UAR", "COD_ITEM", "QTD"] as const;
export function criarDefinicaoT13(origem: DefinicaoPerfil): DefinicaoPerfil {
  return {
    ...origem,
    campos: origem.campos.map((m) => {
      if (!CAMPOS_T13.some(c => c === m.codigo) || !m.regra) return m;
      const qtd = m.codigo === "QTD";
      const aplicarSe = [se(campo("CD_NG"), "igual", qtd ? "1;2;3;4;5;6" : m.codigo === "Cod_UAR" ? "1" : "1;2")];
      return {
        ...m,
        justificativa: qtd
          ? "T13: QTD usa valor × sinal atual só em NG 1/2; zero numérico só em NG 3/4/5/6; NG vazio ou inexistente deixa nulo."
          : `T13: ${m.codigo} somente em NG ${m.codigo === "Cod_UAR" ? "1" : "1/2"}; fora da condição, inclusive NG vazio, deixa nulo antes dos passos. ${m.justificativa ?? ""}`.slice(0, 1000),
        regra: {
          ...m.regra, aplicarSe, senao: null,
          // T13 gates the existing quantity/signal steps; it never changes their calculation.
          passos: qtd ? m.regra.passos.map(p => p.tipo === "valor" || p.tipo === "sinal" ? { ...p, quando: [...(p.quando ?? []), ...ng12] } : p) : m.regra.passos,
        },
      };
    }),
  };
}

/** Derives only the two output types from the saved origin; never reconstructs or activates a profile. */
export function criarDefinicaoTiposSaida(origem: DefinicaoPerfil): DefinicaoPerfil {
  return {
    ...origem,
    campos: origem.campos.map(m => m.codigo === "NR_TUC" || m.codigo === "COD_ITEM" ? { ...m, tipoSaida: "texto" } : m),
  };
}


/** Formatos aceitos para o código do material no complemento (dsccpm_his_lct), em ordem: 2/NNN (já existente), 2-NNN e número puro.
 * AAAA-NNNNN e data/hora não casam com nenhum padrão e ficam vazios (alerta C5). Código fora da tabela de materiais é mantido, com alerta C5 "conferir". */
export const PADROES_COD_ITEM = ["^2/(\\d+)", "^2-(\\d+)$", "^(\\d+)$"] as const;
/** Deriva somente a extração do COD_ITEM da versão explicitamente escolhida; demais campos e condições ficam idênticos. Nunca ativa. */
export function criarDefinicaoCodItem(origem: DefinicaoPerfil): DefinicaoPerfil {
  return {
    ...origem,
    campos: origem.campos.map((m) => {
      if (m.codigo !== "COD_ITEM" || !m.regra) return m;
      const base = m.regra.passos.filter((p) => !(p.tipo === "regex" && p.de?.tipo === "coluna" && p.de.coluna === "dsccpm_his_lct"));
      const regexes: Passo[] = PADROES_COD_ITEM.map((padrao) => ({ tipo: "regex", de: col("dsccpm_his_lct"), padrao, grupo: 1, seVazio: true }));
      return { ...m, regra: { ...m.regra, passos: [...base, ...regexes] }, justificativa: `coalesce(cod_material, número em dsccpm_his_lct nos formatos 2/NNN, 2-NNN ou número puro); AAAA-NNNNN e data/hora não são aceitos. ${m.justificativa ?? ""}`.slice(0, 1000) };
    }),
  };
}
