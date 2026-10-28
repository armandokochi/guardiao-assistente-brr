import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { DISTRIBUIDORAS_INICIAIS, validarDistribuidora, REGRAS_INICIAIS, migrarRegras, regrasParaTexto, useRegras, type Regra } from "./store";

describe("cadastro de distribuidoras", () => {
  it("começa com as 9 distribuidoras", () => expect(DISTRIBUIDORAS_INICIAIS).toHaveLength(9));
  it("recusa código não numérico", () => expect(validarDistribuidora("12a", "X", "Y", [])).not.toBeNull());
  it("recusa código repetido", () => expect(validarDistribuidora("20", "X", "Y", DISTRIBUIDORAS_INICIAIS)).not.toBeNull());
  it("permite manter o código ao editar", () => expect(validarDistribuidora("20", "X", "Y", DISTRIBUIDORAS_INICIAIS, "d20")).toBeNull());
  it("aceita código novo", () => expect(validarDistribuidora("300", "X", "Y", DISTRIBUIDORAS_INICIAIS)).toBeNull());
});

describe("catálogo da Gisele", () => {
  it("grava a migração no navegador e mantém exclusões ao reabrir", () => {
    localStorage.clear();
    localStorage.setItem("gab.regras", JSON.stringify(Array.from({ length: 5 }, (_, i) => ({ id: `r${i + 1}`, codigo: `RN-EX0${i + 1}`, descricao: "Exemplo", tipo: "Todos", provisoria: true }))));
    const primeira = renderHook(() => useRegras());
    expect(primeira.result.current[0]).toHaveLength(65);
    expect(JSON.parse(localStorage.getItem("gab.regras") ?? "[]")).toHaveLength(65);
    act(() => primeira.result.current[1](primeira.result.current[0].slice(1)));
    primeira.unmount();
    const segunda = renderHook(() => useRegras());
    expect(segunda.result.current[0]).toHaveLength(64);
    expect(segunda.result.current[0].some((r) => r.codigo === "RN-01")).toBe(false);
    segunda.unmount();
    localStorage.clear();
  });
  it("importa os 65 itens com códigos únicos RN-01 a RN-65", () => {
    expect(REGRAS_INICIAIS).toHaveLength(65);
    expect(REGRAS_INICIAIS.map((r) => r.codigo)).toEqual(Array.from({ length: 65 }, (_, i) => `RN-${String(i + 1).padStart(2, "0")}`));
    expect(REGRAS_INICIAIS.some((r) => r.provisoria)).toBe(false);
  });
  it("substitui todos os cinco exemplos preservando regras próprias", () => {
    const exemplos: Regra[] = Array.from({ length: 5 }, (_, i) => ({ id: `r${i + 1}`, codigo: `RN-EX0${i + 1}`, descricao: "Exemplo", tipo: "Todos", provisoria: true }));
    const propria: Regra = { id: "personalizada", codigo: "INTERNA-01", descricao: "Conferência própria", tipo: "Todos", provisoria: false };
    const migradas = migrarRegras([...exemplos, propria], null);
    expect(migradas).toHaveLength(66);
    expect(migradas.some((r) => r.codigo.startsWith("RN-EX"))).toBe(false);
    expect(migradas.at(-1)).toEqual(propria);
  });
  it("não restaura itens excluídos depois da migração", () => {
    const restantes = REGRAS_INICIAIS.slice(1);
    expect(migrarRegras(restantes, "gisele-2026-10-28")).toEqual(restantes);
  });
  it("preserva os três itens de quantidade fracionada e suas fontes", () => {
    const itens = REGRAS_INICIAIS.filter((r) => r.descricao.startsWith("Qtd fracionada —"));
    expect(itens.map((r) => r.codigo)).toEqual(["RN-02", "RN-10", "RN-36"]);
    expect(itens[0]?.descricao).toContain("Baixas Efetuadas");
    expect(itens.map((r) => r.tipo)).toEqual(["Todos", "Obras Encerradas (ODI)", "AIS"]);
  });
  it("classifica Razão de Obras e linhas 51 a 63 da planilha como conferências", () => {
    expect(REGRAS_INICIAIS.filter((r) => r.categoria === "Conferência").map((r) => r.codigo)).toEqual(["RN-01", ...Array.from({ length: 14 }, (_, i) => `RN-${i + 50}`)]);
    expect(REGRAS_INICIAIS.filter((r) => r.categoria === "Crítica")).toHaveLength(50);
  });
  it("mantém descrições incompletas não verificáveis para a IA", () => {
    expect(REGRAS_INICIAIS.filter((r) => r.pendente).map((r) => r.codigo)).toEqual(["RN-09", "RN-13", "RN-45", "RN-62", "RN-63", "RN-64", "RN-65"]);
    const texto = regrasParaTexto(REGRAS_INICIAIS, "Incremental 6º Ciclo");
    expect(texto).toContain("RN-13 [Crítica]: PENDENTE — Não verificável.");
    expect(texto).toContain("RN-09 [Crítica]: PENDENTE — Não verificável.");
    expect(texto).not.toContain("RN-45");
  });
});

describe("planilha atualizada da Gisele (28/10)", () => {
  it("RN-09, RN-13, RN-62 e RN-63 deixam de ser pendentes", () => {
    for (const c of ["RN-09", "RN-13", "RN-62", "RN-63"]) expect(REGRAS_INICIAIS.find((r) => r.codigo === c)?.pendente).toBe(false);
  });
  it("mantém 50 críticas e 15 conferências", () => {
    expect(REGRAS_INICIAIS.filter((r) => r.categoria === "Crítica")).toHaveLength(50);
    expect(REGRAS_INICIAIS.filter((r) => r.categoria === "Conferência")).toHaveLength(15);
  });
  it("atualiza descrições salvas sem restaurar regras excluídas", () => {
    const salvas = REGRAS_INICIAIS.filter((r) => r.id !== "gisele-1").map((r) => (r.id === "gisele-9" ? { ...r, descricao: "antiga", pendente: true } : r));
    const m = migrarRegras(salvas, "gisele-2026-10");
    expect(m.find((r) => r.id === "gisele-1")).toBeUndefined();
    expect(m.find((r) => r.id === "gisele-9")?.pendente).toBe(false);
  });
});
