import { useEffect, useState } from "react";

export type CategoriaRegra = "Crítica" | "Conferência";
export type Regra = { id: string; codigo: string; descricao: string; tipo: string; provisoria: boolean; categoria?: CategoriaRegra; pendente?: boolean };
export type Analise = { id: string; data: string; arquivo: string; tipo: string; distribuidora: string; linhas: number; resultado: string };

export const REGRAS_INICIAIS: Regra[] = [
  {
    "id": "gisele-1",
    "codigo": "RN-01",
    "descricao": "Razão de Obras x Origem 65 — Teste Contábil de origem x movimento de obras",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-2",
    "codigo": "RN-02",
    "descricao": "Qtd fracionada — Análise  quantidade fracionada para bens com unidade de medida igual a UN/PÇ. (Fonte: Consulta Baixas Efetuadas – SICAI/Planilha Excel)",
    "tipo": "Todos",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-3",
    "codigo": "RN-03",
    "descricao": "TI incompatível com Localidade — Análise  de Tipo de Instalação Incompatível com tipo de obra. (Fonte: Planilha Excel/Consulta SICOC)",
    "tipo": "Todos",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-4",
    "codigo": "RN-04",
    "descricao": "TUC incompatível com TI — Análise  de Tipo de Instalação Incompatível com CPS (Fonte: Planilha Excel/Consulta SICOC)",
    "tipo": "Todos",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-5",
    "codigo": "RN-05",
    "descricao": "TI de subestação sem CM — Análise  baixa de Ativo de locais de Subestações sem Centro Modular (CM). (Fonte: Consulta SICOC)",
    "tipo": "Todos",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-6",
    "codigo": "RN-06",
    "descricao": "Unidade de medida incompatível com TUC — Análise  Unidade de Medida incompatível com tipo de TUC. (Fonte: Planilha Excel)",
    "tipo": "Todos",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-7",
    "codigo": "RN-07",
    "descricao": "Sem Qtd ou Valor — Analise  de baixas sem quantidade. (Fonte: Baixas Efetuadas SICAI)",
    "tipo": "Todos",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-8",
    "codigo": "RN-08",
    "descricao": "TUC incompatível com Conta — Análise  Conta Contábil x Tipo de TUC. (Fonte: Planilha em Excel)",
    "tipo": "Todos",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-9",
    "codigo": "RN-09",
    "descricao": "Mais valia virada — Etiquetas em que a MV está credora",
    "tipo": "Todos",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-10",
    "codigo": "RN-10",
    "descricao": "Qtd fracionada — Análise quantidade  fracionada para bens com unidade de medida igual a UN/PÇ. (Fonte: AIS – SICAI/Planilha Excel)",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-11",
    "codigo": "RN-11",
    "descricao": "TUC incompatível com TI — Análise TUCs incompatível  com tipo de CPS (TUC 570 em Rede, 190/565/255 em Subestação). (Fonte: Lista de Adições /Planilha Excel)",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-12",
    "codigo": "RN-12",
    "descricao": "TI incompatível com Localidade — Análise de Tipo de Instalação Incompatível com tipo de obra/Local. (Fonte: Planilha Excel/Consulta SICOC)",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-13",
    "codigo": "RN-13",
    "descricao": "Mutação do Incremental — Adições (-) Baixas do Incremental = AIS Incremental",
    "tipo": "Incremental 6º Ciclo",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-14",
    "codigo": "RN-14",
    "descricao": "Sem Qtd ou Valor — Analise de adições sem quantidade. (Fonte: Lista de Adições SICAI)",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-15",
    "codigo": "RN-15",
    "descricao": "TUC incompatível com Conta — Análise Conta Contábil x Tipo de TUC. (Fonte: Planilha em Excel)",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-16",
    "codigo": "RN-16",
    "descricao": "Localidade incompatível com Conta — Análise Conta Contábil x Local . (Fonte: Planilha em Excel)",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-17",
    "codigo": "RN-17",
    "descricao": "Nível de Tensão (TUC/TI) incompatível com Conta — Análise Conta Contábil x Tensão. (Fonte: Planilha em Excel )",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-18",
    "codigo": "RN-18",
    "descricao": "COM imbobilizado como UC/UAR — Material classificado como COM imobilizado como UC",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-19",
    "codigo": "RN-19",
    "descricao": "Descrição incompatível com a TUC — Verificar se a descrição do Bem é compatível com sua  classificação MCPSE, Exemplo: Chave Fusivel-34,5kV-Base 300A_Porta fus 100A-MONOFASICO / Unipolar-Seco - TUC 160 (correto)/ Chave ch. sec. igual sup 69 kv 145kv anterior até 1250a trif motorizado a seco - TUC 305 (Possivelmente é um erro)",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-20",
    "codigo": "RN-20",
    "descricao": "TUC Individual Com QTD <>1 — Verifica se, para ativos classificados no MCPSE como \"individual\", a quantidade registrada é igual a 1.",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-21",
    "codigo": "RN-21",
    "descricao": "Saldo diferente de zero até a Natureza 9 — A soma do saldo das obras (Incluído a natureza 9) deve ser igual a zero , não ocorrendo isso deve ser excluído o movimento ocorrido pós encerramento para que essa soma seja igual a zero",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-22",
    "codigo": "RN-22",
    "descricao": "Lançamentos após a Natureza 9 — A soma do saldo das obras (Incluído a natureza 9) deve ser igual a zero , não ocorrendo isso deve ser excluído o movimento ocorrido pós encerramento para que essa soma seja igual a zero",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-23",
    "codigo": "RN-23",
    "descricao": "Natureza 11 sem código de material — Indicar lançamentos  de material sem apontamento de código de material",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-24",
    "codigo": "RN-24",
    "descricao": "Obra sem UC/UAR — Validar movimento de obras sem  saldo de UC/UAR",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-25",
    "codigo": "RN-25",
    "descricao": "Natureza com saldo negativo — Validar Natureza de gasto  virada",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-26",
    "codigo": "RN-26",
    "descricao": "Quantidade de lançamentos de JOA excedente — Testar  quantidade de JOA aplicada",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-27",
    "codigo": "RN-27",
    "descricao": "Flag 90 — Realizar  validação do Fleg 90",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-28",
    "codigo": "RN-28",
    "descricao": "JOA em obra não permitida — Testar  JOA lançado em obra indevidamente",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-29",
    "codigo": "RN-29",
    "descricao": "Lançamentos indevidos em incorporações — Testar  MOP/Rateio de engenharia em obras de ANE/Incorporação",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-30",
    "codigo": "RN-30",
    "descricao": "ODD com custo de CA desproporcional — Realizar  teste de CA entre ODI x ODD",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-31",
    "codigo": "RN-31",
    "descricao": "Reserva técnica com lançamentos indevidos (CA) — Testar  lançamentos de COM/MOP/CA em obras de Reserva Técnica",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-32",
    "codigo": "RN-32",
    "descricao": "Datas fora de sequência — Testas  Fleg de datas – Analisar se as datas de início do projeto, energização e unitização são sequenciais. Testar  a existência de obras sem data de início do projeto, energização e unitização",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-33",
    "codigo": "RN-33",
    "descricao": "Unidade de medida incompatível com TUC — Conferir  Unidade de medida por TUC – Exemplo M/KG/PÇ/UN, utilizar tabela auxiliar “TABELA AUXILIAR 02 - Unidade de Medida Permitida Por TUC”",
    "tipo": "AIS",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-34",
    "codigo": "RN-34",
    "descricao": "Etiqueta com depreciação negativa — Analisar  etiquetas com Depreciação Negativa",
    "tipo": "AIS",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-35",
    "codigo": "RN-35",
    "descricao": "Etiqueta com valor residual negativo — Analisar  etiquetas com valor residual negativo",
    "tipo": "AIS",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-36",
    "codigo": "RN-36",
    "descricao": "Qtd fracionada — Análise  quantidade fracionada para bens com unidade de medida igual a UN/PÇ. (Fonte: Lista de Adições – SICAI/Planilha Excel)",
    "tipo": "AIS",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-37",
    "codigo": "RN-37",
    "descricao": "Sem Qtd ou Valor — Verificar  quantidade negativa ou zerada. Analisar  etiquetas com Custo negativo. Verificar  Custo igual a zero",
    "tipo": "AIS",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-38",
    "codigo": "RN-38",
    "descricao": "TUC incompatível com Conta — Validar  CONTA X TUC X TB",
    "tipo": "AIS",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-39",
    "codigo": "RN-39",
    "descricao": "Nível de Tensão (TUC/TI) incompatível com Conta — Análise  Conta Contábil x Tensão. (Fonte: Planilha em Excel)",
    "tipo": "AIS",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-40",
    "codigo": "RN-40",
    "descricao": "Descrição incompatível com a TUC — Verificar  se a descrição do Bem é compatível com sua classificação MCPSE, Exemplo: Chave Fusivel-34,5kV-Base 300A_Porta fus 100A-MONOFASICO / Unipolar-Seco - TUC 160 (correto)/ Chave ch. sec. igual sup 69 kv 145kv anterior até 1250a trif motorizado a seco - TUC 305 (Possivelmente é um erro)",
    "tipo": "AIS",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-41",
    "codigo": "RN-41",
    "descricao": "Obra sem UC/UAR — Adições  de UARs secundaria sem vínculo com UC principal",
    "tipo": "AIS",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-42",
    "codigo": "RN-42",
    "descricao": "Obras do SICOTI com TI do SIAGO — Análise  de Tipo de Instalação Incompatível com tipo de obra/Local/TUC. (Fonte: Planilha Excel/Consulta SICOC)",
    "tipo": "AIS",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-43",
    "codigo": "RN-43",
    "descricao": "COM imbobilizado como UC/UAR — Material  classificado como COM imobilizado como UC",
    "tipo": "AIS",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-44",
    "codigo": "RN-44",
    "descricao": "Depreciação do VOC diferente da Mais Valia — Verificar  inconsistência na distribuição de Mais Valia no AIS",
    "tipo": "AIS",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-45",
    "codigo": "RN-45",
    "descricao": "TUC Individual Com QTD <>1 — (Regra nova)",
    "tipo": "AIS",
    "categoria": "Crítica",
    "pendente": true,
    "provisoria": false
  },
  {
    "id": "gisele-46",
    "codigo": "RN-46",
    "descricao": "Material OPEX em Estoque de Investimento — Com  base no código de material identificar itens que estão classificados como almoxarifado de manutenção na base do SISUP, coluna “ind_almoxarifado_compra",
    "tipo": "Todos",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-47",
    "codigo": "RN-47",
    "descricao": "Material CAPEX em Estoque de Operação — Com  base no código de material identificar itens que estão classificados como almoxarifado de investimento na base do SISUP, coluna “ind_almoxarifado_compra”",
    "tipo": "Todos",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-48",
    "codigo": "RN-48",
    "descricao": "Débito em OE — Deve  ser indicado os lançamentos a Debito no movimento das contas e justificado em local apropriado",
    "tipo": "Todos",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-49",
    "codigo": "RN-49",
    "descricao": "TUC com status \"ERRADO\" — Realizar  teste se existe alguma TUC com o tipo de status “Erro”, caso encontrado deve retornar log de erro apontando a base onde está a ocorrência",
    "tipo": "Todos",
    "categoria": "Crítica",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-50",
    "codigo": "RN-50",
    "descricao": "Baixas x Origem 60 Por Etiqueta — Origem  60 (SICON) x Baixas Efetuadas (SICAI) – Nível de etiqueta. (Fonte: Origem 60 SICON x Consulta Baixas Efetuadas SICAI)",
    "tipo": "Todos",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-51",
    "codigo": "RN-51",
    "descricao": "Adições x Origem 65 Por Obra — Origem  65 (SICON) x Lista Adições (SICAI) – Nível de etiqueta/Obra R$. (Fonte: Origem 65 SICON x Consulta Lista Adições SICAI)",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-52",
    "codigo": "RN-52",
    "descricao": "Qtd TUC + Atributos Adições x Razão de Obras — Conciliação Obra + TUC + TB/A1 ao A6, Lista de Adições (SICAI) x Razão (SICOC) – Nível de quantidade",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-53",
    "codigo": "RN-53",
    "descricao": "AIS x Balancete Por Conta — O  saldo do AIS deve estar fechando com o balancete, nível de conta contábil",
    "tipo": "AIS",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-54",
    "codigo": "RN-54",
    "descricao": "Almox. Investimento x Balancete — O  saldo total do arquivo deve bater com Balancete",
    "tipo": "Todos",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-55",
    "codigo": "RN-55",
    "descricao": "Conferência com Almoxarifado de Operação — O  saldo total do arquivo deve bater com Balancete realizando a seguinte metodologia, Saldo de partida + Movimentações = Saldo do Balancete",
    "tipo": "Todos",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-56",
    "codigo": "RN-56",
    "descricao": "Mutação Por Etiqueta — Por etiqueta: O Resultado esperado é que a diferença entre a movimentação (AIS Partida + Adições – Baixas +Transferências = AIS Atual)",
    "tipo": "AIS",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-57",
    "codigo": "RN-57",
    "descricao": "AIS Partida x Balancete por Conta — Por conta: O saldo de partida é o AIS deve estar batendo com o balancete",
    "tipo": "AIS",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-58",
    "codigo": "RN-58",
    "descricao": "Adições x Origem 65 Por Conta — Por conta: O saldo das adições devem estar batendo com a origem 65",
    "tipo": "Obras Encerradas (ODI)",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-59",
    "codigo": "RN-59",
    "descricao": "Baixas x Origem 60 Por Conta — Por conta: O saldo das baixas devem estar fechando com a origem 60",
    "tipo": "Todos",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-60",
    "codigo": "RN-60",
    "descricao": "Mutação Por Conta — Por conta: O Resultado esperado é que a diferença entre a movimentação (AIS Partida + Adições – Baixas +Transferências = AIS Atual)",
    "tipo": "AIS",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-61",
    "codigo": "RN-61",
    "descricao": "Quadro 5A x Balancete — Saldo Partida + Movimentações = Balancete Atual",
    "tipo": "Todos",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-62",
    "codigo": "RN-62",
    "descricao": "AIC x Balancete por Conta — Movimento de Obras até a data base (AIC) x Balancete da data base - Por Obra",
    "tipo": "Obras em Curso",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-63",
    "codigo": "RN-63",
    "descricao": "AIC x Balancete Total — Movimento de Obras até a data base (AIC) x Balancete da data base - Total",
    "tipo": "Obras em Curso",
    "categoria": "Conferência",
    "pendente": false,
    "provisoria": false
  },
  {
    "id": "gisele-64",
    "codigo": "RN-64",
    "descricao": "Reserva técnica com lançamentos indevidos (COM) — (Desagregação da regra 70)",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": true,
    "provisoria": false
  },
  {
    "id": "gisele-65",
    "codigo": "RN-65",
    "descricao": "Reserva técnica com lançamentos indevidos (MOP) — (Desagregação da regra 70)",
    "tipo": "Obras em Curso",
    "categoria": "Crítica",
    "pendente": true,
    "provisoria": false
  }
];

const VERSAO_REGRAS = "gisele-2026-10-28";

/** Substitui somente os cinco exemplos, preservando cadastros próprios e exclusões posteriores. */
export function migrarRegras(salvas: Regra[], versao: string | null): Regra[] {
  if (versao === VERSAO_REGRAS) return salvas;
  if (versao === "gisele-2026-10") {
    const atualizadas = ["gisele-9", "gisele-10", "gisele-13", "gisele-20", "gisele-62", "gisele-63"];
    return salvas.map((r) => (atualizadas.includes(r.id) ? REGRAS_INICIAIS.find((i) => i.id === r.id)! : r));
  }
  const proprias = salvas.filter((r) => !(/^r[1-5]$/.test(r.id) && r.codigo === `RN-EX0${r.id.slice(1)}`));
  return [...REGRAS_INICIAIS, ...proprias.filter((r) => !REGRAS_INICIAIS.some((inicial) => inicial.id === r.id))];
}

function carregarRegras(salvas: Regra[]): Regra[] {
  const regras = migrarRegras(salvas, localStorage.getItem("gab.regras.versao"));
  localStorage.setItem("gab.regras", JSON.stringify(regras));
  localStorage.setItem("gab.regras.versao", VERSAO_REGRAS);
  return regras;
}

function useLocal<T>(chave: string, inicial: T, migrar?: (salvo: T) => T) {
  const [valor, setValor] = useState<T>(inicial);
  useEffect(() => {
    const salvo = localStorage.getItem(chave);
    let valorSalvo = inicial;
    try {
      if (salvo) valorSalvo = JSON.parse(salvo);
    } catch {
      // Recupera o catálogo inicial caso o armazenamento esteja inválido.
    }
    if (migrar) setValor(migrar(valorSalvo));
    else if (salvo) setValor(valorSalvo);
  }, [chave]);
  const salvar = (v: T) => {
    setValor(v);
    localStorage.setItem(chave, JSON.stringify(v));
  };
  return [valor, salvar] as const;
}

export const useRegras = () => useLocal<Regra[]>("gab.regras", REGRAS_INICIAIS, carregarRegras);
export const useAnalises = () => useLocal<Analise[]>("gab.analises", []);

export const regrasParaTexto = (regras: Regra[], tipo: string) =>
  regras
    .filter((r) => r.tipo === "Todos" || r.tipo === tipo)
    .map((r) => `${r.codigo} [${r.categoria ?? "Crítica"}]: ${r.pendente ? "PENDENTE — Não verificável. Não inferir critérios nem concluir conformidade ou inconformidade. Texto original para referência: " : ""}${r.descricao}`)
    .join("\n");

export type Distribuidora = { id: string; cod_empresa: number; sigla: string; nome_empresa: string };

export const DISTRIBUIDORAS_INICIAIS: Distribuidora[] = [
  [1, "ENERGISAMR", "ENERGISA MINAS RIO - DISTRIB.ENERGIA SA"],
  [20, "ENERGISASE", "ENERGISA SERGIPE-DISTRIB.ENERGIA SA"],
  [27, "ENERGISAPB", "ENERGISA PARAIBA DISTRIBUIDORA DE ENERGIA SA"],
  [190, "ENERGISATO", "ENERGISA TOCANTINS - DISTRIBUIDORA DE ENERGIA S/A"],
  [191, "ENERGISAMT", "ENERGISA MATO GROSSO - DISTRIBUIDORA DE ENERGIA S.A."],
  [193, "ENERGISAMS", "ENERGISA MATO GROSSO DO SUL - DISTRIBUIDORA DE ENERGIA S/A"],
  [218, "ENERGISASS", "ENERGISA SUL-SUDESTE - DISTRIBUIDORA DE ENERGIA S.A."],
  [226, "ENERGISAAC", "ENERGISA ACRE - DISTRIBUIDORA DE ENERGIA S.A."],
  [229, "ENERGISARO", "ENERGISA RONDONIA - DISTRIBUIDORA DE ENERGIA S.A."],
].map(([c, s, n]) => ({ id: `d${c}`, cod_empresa: c as number, sigla: s as string, nome_empresa: n as string }));

export const useDistribuidoras = () => useLocal<Distribuidora[]>("gab.distribuidoras", DISTRIBUIDORAS_INICIAIS);
export const rotuloDist = (d: Distribuidora) => `${d.cod_empresa} - ${d.sigla}`;

/** Retorna a mensagem de erro, ou null se válido. */
export function validarDistribuidora(cod: string, sigla: string, nome: string, lista: Distribuidora[], idEditando?: string): string | null {
  if (!/^\d+$/.test(cod.trim())) return "O código deve conter somente números.";
  if (!sigla.trim()) return "Informe a sigla.";
  if (!nome.trim()) return "Informe o nome da distribuidora.";
  if (lista.some((d) => d.cod_empresa === Number(cod) && d.id !== idEditando)) return "Já existe uma distribuidora com este código.";
  return null;
}
