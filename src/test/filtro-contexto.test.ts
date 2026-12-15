import { afterEach, describe, expect, it } from "vitest";
import { CONTEXTO_VAZIO, definirGuardaTroca, podeTrocarContexto } from "@/lib/contexto-trabalho";
import { entregasDoContexto, exigeContexto, filtrarPorContexto } from "@/lib/filtro-contexto";

const procs = [
  { id: "1", distribuidora: "EMR", entrega_id: "E1", aba: "ROA" },
  { id: "2", distribuidora: "EMR", entrega_id: "E1", aba: "AIS" },
  { id: "3", distribuidora: "EMR", entrega_id: "E2", aba: "ROA" },
  { id: "4", distribuidora: "EPB", entrega_id: "E3", aba: "ROA" },
];
const ctx = (p: Partial<typeof CONTEXTO_VAZIO>) => ({ ...CONTEXTO_VAZIO, ...p });
afterEach(() => definirGuardaTroca(null));

describe("Filtro pelo contexto de trabalho", () => {
  it("sem contexto mostra tudo", () => expect(filtrarPorContexto(procs, CONTEXTO_VAZIO).map((p) => p.id)).toEqual(["1", "2", "3", "4"]));
  it("com entrega mostra só a entrega; a aba filtra quando pedida", () => {
    expect(filtrarPorContexto(procs, ctx({ distribuidora: "EMR", entregaId: "E1", aba: "ROA" })).map((p) => p.id)).toEqual(["1", "2"]);
    expect(filtrarPorContexto(procs, ctx({ distribuidora: "EMR", entregaId: "E1", aba: "ROA" }), { porAba: true }).map((p) => p.id)).toEqual(["1"]);
  });
  it("só distribuidora mostra todas as entregas dela", () => expect(filtrarPorContexto(procs, ctx({ distribuidora: "EMR" })).map((p) => p.id)).toEqual(["1", "2", "3"]));
  it("entregas: filtra pela distribuidora, salvo Ver todas", () => {
    const es = [{ id: "E1", distribuidora: "EMR" }, { id: "E3", distribuidora: "EPB" }];
    expect(entregasDoContexto(es, ctx({ distribuidora: "EPB" }))).toEqual([es[1]]);
    expect(entregasDoContexto(es, ctx({ distribuidora: "EPB" }), true)).toEqual(es);
  });
  it("Painel, Entregas e Configuração administrativa não exigem contexto", () => {
    expect(exigeContexto("/")).toBe(false); expect(exigeContexto("/entregas")).toBe(false); expect(exigeContexto("/configuracao-administrativa")).toBe(false);
    for (const t of ["/formatacao", "/configuracao-de-para", "/analise", "/comparar-gabarito", "/processamentos", "/conformidade-roa", "/relatorios"]) expect(exigeContexto(t)).toBe(true);
  });
  it("troca com trabalho pendente pede confirmação e recusar mantém o contexto", () => {
    definirGuardaTroca((novo) => novo.entregaId !== "E1" ? "Há arquivos carregados" : null);
    const pedidos: string[] = [];
    expect(podeTrocarContexto(ctx({ entregaId: "E2" }), (m) => { pedidos.push(m); return false; })).toBe(false);
    expect(pedidos).toEqual(["Há arquivos carregados"]);
    expect(podeTrocarContexto(ctx({ entregaId: "E1" }), () => false)).toBe(true);
    definirGuardaTroca(null);
    expect(podeTrocarContexto(ctx({ entregaId: "E2" }), () => false)).toBe(true);
  });
});
