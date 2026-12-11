import { describe, expect, it } from "vitest";
import { calculoSchema, executarCalculo, somarRegistros } from "./calculos-formatacao";
import { consolidar, validarMapa, reaproveitarMapa, ajustarJuncao, type Fonte } from "./formatacao";
const base: Fonte = { id: "base › obras", arquivo: "base", aba: "obras", colunas: ["ODI", "VALOR"], linhas: [{ ODI: 1, VALOR: 10 }, { ODI: 1, VALOR: 20 }, { ODI: 2, VALOR: 4 }] };
const fonte: Fonte = { id: "detalhe › custos", arquivo: "detalhe", aba: "custos", colunas: ["OBRA", "CUSTO", "TIPO"], linhas: [{ OBRA: 1, CUSTO: 5, TIPO: "A" }, { OBRA: 1, CUSTO: 7, TIPO: "A" }, { OBRA: 1, CUSTO: 9, TIPO: "B" }] };
const destino = { aba: "AIS", titulo: "AIS", colunas: [{ codigo: "valor", nome: "Valor" }] };
const juncao = { base: base.id, ligacoes: [{ fonte: fonte.id, chaveBase: "ODI", chaveFonte: "OBRA" }] };
const soma = calculoSchema.parse({ operacao: "soma", operandos: [{ fonte: fonte.id, coluna: "CUSTO", agregacao: "soma", filtros: [{ coluna: "TIPO", valor: "A" }] }] });
describe("cálculos seguros de Formatação", () => {
 it("soma todos os registros da chave com filtro, sem transformar ausência em zero", () => {
  const r = consolidar([base, fonte], juncao, [{ codigo: "valor", origem: null, calculo: soma }], destino);
  expect(r.linhas).toEqual([{ valor: 12 }, { valor: 12 }, { valor: null }]);
 });
 it("agrupa a base e soma todos os registros do grupo", () => {
  const calc = calculoSchema.parse({ operacao: "soma", operandos: [{ fonte: base.id, coluna: "VALOR", agregacao: "soma" }] });
  expect(consolidar([base], { base: base.id, ligacoes: [], agrupamento: ["ODI"] }, [{ codigo: "valor", origem: null, calculo: calc }], destino).linhas).toEqual([{ valor: 30 }, { valor: 4 }]);
 });
 it("executa soma, subtração, multiplicação e divisão estruturadas", () => {
  for (const [operacao, esperado] of [["soma", 15], ["subtracao", 9], ["multiplicacao", 36], ["divisao", 4]] as const) {
   expect(executarCalculo(calculoSchema.parse({ operacao, operandos: [{ constante: 12 }, { constante: 3 }] }), () => null)).toBe(esperado);
  }
 });
 it("não converte divisão por zero ou número inválido em preenchimento", () => {
  expect(executarCalculo(calculoSchema.parse({ operacao: "divisao", operandos: [{ constante: 12 }, { constante: 0 }] }), () => null)).toBeNull();
  expect(somarRegistros([{ V: 2 }, { V: "inválido" }], "V")).toBeNull();
  expect(somarRegistros([], "V")).toBeNull();
 });
 it("deixa origem direta ambígua em branco e avisa, sem escolher primeira linha", () => {
  const r = consolidar([base, fonte], juncao, [{ codigo: "valor", origem: { fonte: fonte.id, coluna: "CUSTO" } }], destino);
  expect(r.linhas[0]?.['valor']).toBeNull(); expect(r.avisos.join()).toContain("Valores diferentes");
 });
 it("soma total explicitamente, independente de ligação", () => {
  const c = calculoSchema.parse({ operacao: "soma", operandos: [{ fonte: fonte.id, coluna: "CUSTO", agregacao: "soma", escopo: "total" }] });
  expect(consolidar([base, fonte], { base: base.id, ligacoes: [] }, [{ codigo: "valor", origem: null, calculo: c }], destino).linhas).toEqual([{ valor: 21 }, { valor: 21 }, { valor: 21 }]);
 });
 it("descarta cálculo que referencia coluna ausente, preservando motivo da pendência", () => {
  const c = calculoSchema.parse({ operacao: "soma", operandos: [{ fonte: fonte.id, coluna: "INVENTADA" }] });
  const m = validarMapa([{ codigo: "valor", origem: null, calculo: c, justificativa: "Falta nova extração" }], [base, fonte], destino);
  expect(m[0]?.calculo).toBeNull(); expect(m[0]?.justificativa).toContain("Falta nova extração");
 });
 it("reaproveita cálculos com novas extrações sem perder filtro ou somatório", () => {
  const novo = { ...fonte, id: "novo › custos" };
  const m = reaproveitarMapa([{ codigo: "valor", origem: null, calculo: soma }], [novo], destino);
  expect(m[0]?.calculo?.operandos[0]).toEqual({ ...soma.operandos[0], fonte: novo.id });
 });
 it("mantém campos sem origem em branco", () => {
  expect(consolidar([base], { base: base.id, ligacoes: [] }, [], destino).linhas.every((l) => l['valor'] === null)).toBe(true);
 });
 it("recusa código livre como cálculo", () => {
  expect(calculoSchema.safeParse({ operacao: "eval", operandos: ["alert(1)"] }).success).toBe(false);
 });
});

describe("conservação de base e configuração incerta", () => {
 it("não inventa base ao normalizar uma proposta sem base", () => {
  expect(ajustarJuncao({ base: "", ligacoes: [] }, [base]).base).toBe("");
 });
 it("não mantém campo inválido bloqueado como revisado", () => {
  const mapa = validarMapa([{ codigo: "valor", origem: { fonte: base.id, coluna: "AUSENTE" }, revisado: true }], [base], destino);
  expect(mapa[0]?.origem).toBeNull(); expect(mapa[0]?.revisado).toBe(false); expect(mapa[0]?.justificativa).toContain("Pendente");
 });
 it("grupo com várias chaves não recebe somatório de outro grupo pelo cache", () => {
  const b = { ...base, colunas: [...base.colunas, "GRUPO"], linhas: [{ ODI: 1, GRUPO: "A" }, { ODI: 1, GRUPO: "B" }, { ODI: 2, GRUPO: "B" }] };
  const r = consolidar([b, fonte], { ...juncao, agrupamento: ["GRUPO"] }, [{ codigo: "valor", origem: null, calculo: soma }], destino);
  expect(r.linhas).toEqual([{ valor: 12 }, { valor: null }]);
 });
});
