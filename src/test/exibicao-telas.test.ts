import { beforeEach, describe, expect, it, vi } from "vitest";
import { GRUPOS_MENU } from "@/lib/navegacao";
import { chaveTela, filtrarMenu, ocultasConhecidas, telaOcultaAtual, telasConfiguraveis, telaVisivel, validarOcultas, validarPassosOcultos } from "@/lib/exibicao-telas";

const { user, from, rpc, q } = vi.hoisted(() => {
  const q = { select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn(), maybeSingle: vi.fn() };
  return { user: vi.fn(), from: vi.fn(() => q), rpc: vi.fn(), q };
});
vi.mock("@/lib/auth.server", () => ({ getSessionUser: user }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from, rpc } }));
import { lerExibicao, salvarExibicao } from "@/lib/exibicao-telas.server";

describe("Telas configuráveis", () => {
  it("Painel, Entregas e Exibição de telas ficam sempre visíveis e não podem ser ocultados", () => {
    const chaves = telasConfiguraveis().map((t) => t.chave);
    expect(chaves).not.toContain("/");
    expect(chaves).not.toContain("/entregas");
    expect(() => validarOcultas(["/entregas"])).toThrow("sempre visíveis");
    expect(telaVisivel({ to: "/entregas" }, ["/entregas"])).toBe(true);
    expect(chaves).not.toContain("/exibicao-telas");
    expect(() => validarOcultas(["/"])).toThrow("sempre visíveis");
    expect(() => validarOcultas(["/exibicao-telas"])).toThrow("sempre visíveis");
    expect(telaVisivel({ to: "/" }, ["/"])).toBe(true);
  });

  it("recusa tela desconhecida e remove repetições na ordem do menu", () => {
    expect(() => validarOcultas(["/inexistente"])).toThrow("desconhecida");
    expect(validarOcultas(["/relatorios", "/analise", "/relatorios"])).toEqual(["/analise", "/relatorios"]);
  });

  it("Tabelas de domínio é uma tela separada da Configuração DE × PARA", () => {
    expect(chaveTela({ to: "/configuracao-de-para", search: { secao: "dominios" } })).toBe("/configuracao-de-para?secao=dominios");
    expect(validarOcultas(["/configuracao-de-para?secao=dominios"])).toEqual(["/configuracao-de-para?secao=dominios"]);
  });

  it("ignora telas guardadas que saíram do menu", () => {
    expect(ocultasConhecidas(["/antiga", "/entregas", "/analise", "/analise"])).toEqual(["/analise"]);
    expect(ocultasConhecidas(null)).toEqual([]);
  });
});

describe("Ocultar é só exibição", () => {
  it("tira a tela do menu e remove o grupo que fica vazio", () => {
    const conhecimento = GRUPOS_MENU.find((g) => g.id === "conhecimento")!.itens.map((i) => chaveTela(i));
    const menu = filtrarMenu(GRUPOS_MENU, ["/entregas", "/analise", ...conhecimento]);
    expect(menu.flatMap((g) => g.itens).some((i) => i.to === "/analise")).toBe(false)
    expect(menu.flatMap((g) => g.itens).some((i) => i.to === "/entregas")).toBe(true);
    expect(menu.some((g) => g.id === "conhecimento")).toBe(false);
    expect(menu.find((g) => g.id === "inicio")?.itens.map((i) => i.to)).toEqual(["/"]);
    expect(GRUPOS_MENU.flatMap((g) => g.itens).some((i) => i.to === "/entregas")).toBe(true);
  });

  it("sem telas ocultas, o menu continua igual", () => {
    expect(filtrarMenu(GRUPOS_MENU, [])).toBe(GRUPOS_MENU);
  });

  it("aviso aparece só na tela oculta aberta diretamente", () => {
    expect(telaOcultaAtual("/entregas", undefined, ["/entregas"])).toBeUndefined();
    expect(telaOcultaAtual("/analise", undefined, ["/analise"])?.label).toBe("Análise de planilhas");
    expect(telaOcultaAtual("/formatacao", undefined, ["/entregas"])).toBeUndefined();
    expect(telaOcultaAtual("/", undefined, ["/entregas"])).toBeUndefined();
    expect(telaOcultaAtual("/configuracao-de-para", "dominios", ["/configuracao-de-para"])).toBeUndefined();
    expect(telaOcultaAtual("/configuracao-de-para", "dominios", ["/configuracao-de-para?secao=dominios"])?.label).toBe("Tabelas de domínio");
    expect(telaOcultaAtual("/configuracao-de-para", "perfis", ["/configuracao-de-para"])?.label).toBe("Configuração DE × PARA");
  });
});

describe("Escolha compartilhada pela equipe", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    from.mockReturnValue(q);
    for (const fn of [q.select, q.eq, q.order, q.limit]) fn.mockReturnValue(q);
    user.mockResolvedValue({ userId: "u1", displayName: "Luis", email: null });
  });

  it("nega leitura e gravação sem identidade real", async () => {
    user.mockResolvedValue(null);
    await expect(lerExibicao()).rejects.toThrow("Acesso restrito");
    await expect(salvarExibicao({ ocultas: ["/entregas"], versao: 0 })).rejects.toThrow("Acesso restrito");
    expect(from).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("grava por versão com autor e devolve a próxima versão", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await expect(salvarExibicao({ ocultas: ["/relatorios", "/analise"], versao: 3 })).resolves.toEqual({ ok: true, versao: 4, ocultas: ["/analise", "/relatorios"] });
    expect(rpc).toHaveBeenCalledWith("salvar_exibicao_telas", { p_esperada: 3, p_ocultas: ["/analise", "/relatorios"], p_autor: "Luis", p_user: "u1" });
  });

  it("recusa gravação concorrente", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    await expect(salvarExibicao({ ocultas: [], versao: 1 })).rejects.toThrow("alterada por outra pessoa");
  });

  it("não grava tela sempre visível", async () => {
    await expect(salvarExibicao({ ocultas: ["/"], versao: 0 })).rejects.toThrow("sempre visíveis");
    await expect(salvarExibicao({ ocultas: ["/entregas"], versao: 0 })).rejects.toThrow("sempre visíveis");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("ignora ocultação antiga de Entregas sem alterar o histórico", async () => {
    q.maybeSingle.mockResolvedValue({ data: { telas_ocultas: ["/entregas", "/analise"], versao: 3 }, error: null });
    q.limit.mockResolvedValue({ data: [{ versao: 3, telas_ocultas: ["/entregas"], autor: "Luis", created_at: "2026-12-19" }], error: null });
    const resultado = await lerExibicao();
    expect(resultado.ocultas).toEqual(["/analise"]);
    expect(resultado.eventos[0]?.ocultas).toEqual(["/entregas"]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sem registro, nada fica oculto", async () => {
    q.maybeSingle.mockResolvedValue({ data: null, error: null });
    q.limit.mockResolvedValue({ data: [], error: null });
    await expect(lerExibicao()).resolves.toMatchObject({ ocultas: [], versao: 0, eventos: [] });
  });
});


describe("Passos compartilhados", () => {
  it("permite apenas 1, 3, 4 e 6, sem duplicar", () => {
    expect(validarPassosOcultos([6,1,3,4,3])).toEqual([1,3,4,6]);
    for (const p of [2,5,7,0,8]) expect(() => validarPassosOcultos([p])).toThrow("sempre visíveis");
  });
  it("salva passos e telas na mesma versão e recusa os fixos", async () => {
    user.mockResolvedValue({userId:"u1",displayName:"Luis"}); rpc.mockResolvedValue({data:true,error:null});
    await expect(salvarExibicao({ocultas:[],versao:4,passosOcultos:[6,1,3,4]})).resolves.toMatchObject({versao:5,passosOcultos:[1,3,4,6]});
    expect(rpc).toHaveBeenCalledWith("salvar_exibicao_telas_passos", {p_esperada:4,p_ocultas:[],p_passos:[1,3,4,6],p_autor:"Luis",p_user:"u1"});
    rpc.mockClear(); await expect(salvarExibicao({ocultas:[],versao:4,passosOcultos:[5]})).rejects.toThrow("sempre visíveis"); expect(rpc).not.toHaveBeenCalled();
  });
});
