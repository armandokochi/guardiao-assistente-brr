import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";
import { GRUPOS_MENU, itemAtivo, migalhas } from "@/lib/navegacao";
import { lerContexto, mudarContexto, resumoContexto, CONTEXTO_VAZIO } from "@/lib/contexto-trabalho";

describe("Menu em grupos", () => {
  it("mostra os grupos pedidos com a Configuração DE × PARA", () => {
    expect(GRUPOS_MENU.map((g) => g.label)).toEqual(["Início", "Operação do mês", "Configuração do DE × PARA", "Governança", "Conhecimento"]);
    const config = GRUPOS_MENU.find((g) => g.id === "configuracao")!;
    expect(config.itens.map((i) => i.label)).toEqual(["Configuração DE × PARA", "Tabelas de domínio", "Conformidade do ROA", "Layout Aneel"]);
  });

  it("Exibição de telas não aparece no menu lateral", () => {
    expect(GRUPOS_MENU.flatMap((g) => g.itens).some((i) => i.to === "/exibicao-telas")).toBe(false);
  });

  it("todas as rotas do menu existem", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    for (const i of GRUPOS_MENU.flatMap((g) => g.itens)) expect(router.matchRoutes(i.to).at(-1)?.routeId, i.to).not.toBe(rootRouteId);
  });

  it("destaca só o item da seção atual", () => {
    const [config, tabelas] = GRUPOS_MENU.find((g) => g.id === "configuracao")!.itens;
    expect(itemAtivo(config!, "/configuracao-de-para", undefined)).toBe(true);
    expect(itemAtivo(tabelas!, "/configuracao-de-para", undefined)).toBe(false);
    expect(itemAtivo(tabelas!, "/configuracao-de-para", "dominios")).toBe(true);
  });
});

describe("Breadcrumb", () => {
  it("Exibição de telas vem de Entregas Aneel", () => {
    expect(migalhas("/exibicao-telas")).toEqual([{ label: "Operação do mês" }, { label: "Entregas Aneel", to: "/entregas" }, { label: "Exibição de telas" }]);
  });
  it("Configuração DE × PARA vem da Formatação", () => {
    expect(migalhas("/configuracao-de-para").map((m) => m.label)).toEqual(["Operação do mês", "Formatação Aneel", "Configuração DE × PARA"]);
  });
  it("telas comuns mostram grupo e tela; Painel não mostra", () => {
    expect(migalhas("/formatacao").map((m) => m.label)).toEqual(["Operação do mês", "Formatação Aneel"]);
    expect(migalhas("/")).toEqual([]);
  });
});

describe("Contexto de trabalho", () => {
  beforeEach(() => { window.localStorage.clear(); mudarContexto(CONTEXTO_VAZIO); });
  it("persiste no navegador e monta o resumo", () => {
    mudarContexto({ distribuidora: "390 - ENEL", entregaId: "e1", referencia: "2026-11", tipoLaudo: "Anual", aba: "ROA" });
    expect(JSON.parse(window.localStorage.getItem("guardiao-contexto-trabalho")!).aba).toBe("ROA");
    expect(lerContexto().entregaId).toBe("e1");
    expect(resumoContexto(lerContexto())).toBe("390 - ENEL · Entrega Anual · 11/2026 · ROA");
  });
  it("mostra o período legível da entrega no contexto", () => {
    mudarContexto({ distribuidora: "390 - ENEL", entregaId: "e1", referencia: "2026-09", tipoLaudo: "Prévio", periodo: "10/03/2026 a 25/09/2026 · Prévio", aba: "ROA" });
    expect(resumoContexto(lerContexto())).toBe("390 - ENEL · Entrega 10/03/2026 a 25/09/2026 · Prévio · ROA");
  });
  it("mudança parcial preserva o resto", () => {
    mudarContexto({ distribuidora: "D", aba: "ROA" });
    mudarContexto({ aba: "RCO" });
    expect(lerContexto()).toMatchObject({ distribuidora: "D", aba: "RCO" });
  });
});
