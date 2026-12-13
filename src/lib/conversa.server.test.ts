import { beforeEach, describe, expect, it, vi } from "vitest";
import { iniciarPergunta, reiniciarConversa, type Conversa } from "./conversa";

const mock = vi.hoisted(() => ({
  userId: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa" as string | null,
  token: "token-de-teste" as string | null,
  rows: new Map<string, Conversa>(),
  filtros: [] as Array<[string, unknown]>,
  falhar: false,
  padroes: [] as string[],
  lerPadroes: vi.fn(),
}));
vi.mock("./documentos-padrao.server", () => ({ lerPadroesAssistente: async () => { mock.lerPadroes(); return mock.padroes; } }));
vi.mock("./auth.server", () => ({
  getSessionUser: async () => (mock.userId ? { userId: mock.userId } : null),
  getEnv: async () => ({
    SUPABASE_URL: "https://cloud.example.test",
    SUPABASE_PUBLISHABLE_KEY: "publishable-test",
  }),
}));
vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => ({ headers: { get: () => mock.token } }),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: (table: string) => {
      if (table !== "assistente_conversas") throw new Error("Tabela inesperada");
      let update: Partial<Conversa> | null = null;
      const filters = new Map<string, unknown>();
      const resolve = async () => {
        const owner = filters.get("user_id");
        const c =
          typeof owner === "string" && owner === mock.userId ? mock.rows.get(owner) : undefined;
        if (mock.falhar) return { data: null, error: { message: "Falha simulada" } };
        if (
          !c ||
          (filters.has("geracao") && filters.get("geracao") !== c.geracao) ||
          (filters.has("revisao") && filters.get("revisao") !== c.revisao)
        )
          return { data: null, error: null };
        const proxima = { ...c, ...update };
        if (update && typeof owner === "string") mock.rows.set(owner, proxima);
        return { data: proxima, error: null };
      };
      const query = {
        upsert: async (data: { user_id: string; documentos: string[] }) => {
          if (data.user_id !== mock.userId) return { error: { message: "RLS" } };
          if (!mock.rows.has(data.user_id))
            mock.rows.set(data.user_id, {
              geracao: "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb",
              revisao: 0,
              mensagens: [],
              documentos: data.documentos,
              pendente: null,
              erro: null,
            });
          return { error: null };
        },
        select: () => query,
        update: (data: Partial<Conversa>) => {
          update = data;
          return query;
        },
        eq: (column: string, value: unknown) => {
          mock.filtros.push([column, value]);
          filters.set(column, value);
          return query;
        },
        single: resolve,
        maybeSingle: resolve,
      };
      return query;
    },
  }),
}));

import { acessoConversa, lerConversa, gravarConversa } from "./conversa.server";

beforeEach(() => {
  mock.userId = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
  mock.token = "token-de-teste";
  mock.rows.clear();
  mock.filtros = [];
  mock.falhar = false;
  mock.padroes = [];
  mock.lerPadroes.mockClear();
});

describe("armazenamento da conversa por usuário", () => {
  it("aplica padrões só ao criar conversa e preserva seleção após mudar o padrão", async () => {
    mock.padroes = ["cccccccc-cccc-4ccc-cccc-cccccccccccc"];
    const { db, userId } = await acessoConversa();
    const c = await lerConversa(db, userId);
    expect(c.documentos).toEqual(mock.padroes);
    await gravarConversa(db, userId, c, { ...c, documentos: [], revisao: 1 });
    mock.padroes = ["dddddddd-dddd-4ddd-dddd-dddddddddddd"];
    expect((await lerConversa(db, userId)).documentos).toEqual([]);
    expect(mock.lerPadroes).toHaveBeenCalledTimes(1);
  });
  it("recupera a mesma conversa após abrir novamente, sem sobrescrever mensagens", async () => {
    const { db, userId } = await acessoConversa();
    const c = await lerConversa(db, userId);
    await gravarConversa(db, userId, c, iniciarPergunta(c, c.geracao, "Minha pergunta", []));
    const reaberta = await lerConversa(db, userId);
    expect(reaberta.mensagens[0]?.parts[0]?.text).toBe("Minha pergunta");
    expect(mock.filtros).toContainEqual(["user_id", userId]);
  });
  it("Novo chat conserva documentos e não toca a base documental", async () => {
    const { db, userId } = await acessoConversa();
    const c = await lerConversa(db, userId);
    const doc = "cccccccc-cccc-4ccc-cccc-cccccccccccc";
    const salva = await gravarConversa(
      db,
      userId,
      c,
      iniciarPergunta(c, c.geracao, "Pergunta", [doc]),
    );
    await gravarConversa(db, userId, salva, reiniciarConversa(salva, doc));
    expect((await lerConversa(db, userId)).documentos).toEqual([doc]);
    expect((await lerConversa(db, userId)).mensagens).toEqual([]);
  });
  it("recusa sobrescrita de uma revisão antiga", async () => {
    const { db, userId } = await acessoConversa();
    const c = await lerConversa(db, userId);
    await gravarConversa(db, userId, c, iniciarPergunta(c, c.geracao, "Primeira", []));
    await expect(
      gravarConversa(db, userId, c, { ...c, revisao: 1, mensagens: [] }),
    ).rejects.toThrow("outra aba");
    expect((await lerConversa(db, userId)).mensagens[0]?.parts[0]?.text).toBe("Primeira");
  });
  it("não retorna o histórico de outro usuário e sempre filtra pelo dono", async () => {
    const { db, userId } = await acessoConversa();
    await lerConversa(db, userId);
    const outro = "cccccccc-cccc-4ccc-cccc-cccccccccccc";
    mock.userId = outro;
    const outroContexto = await acessoConversa();
    expect((await lerConversa(outroContexto.db, outro)).mensagens).toEqual([]);
    await expect(lerConversa(outroContexto.db, userId)).rejects.toThrow("abrir o histórico");
  });
  it("bloqueia usuário local ou ausência de identidade", async () => {
    mock.userId = null;
    await expect(acessoConversa()).rejects.toThrow("Acesso restrito");
    mock.userId = "local-development";
    mock.token = null;
    await expect(acessoConversa()).rejects.toThrow("Acesso restrito");
  });
  it("não apaga mensagens quando a gravação falha", async () => {
    const { db, userId } = await acessoConversa();
    const c = await lerConversa(db, userId);
    const salva = await gravarConversa(
      db,
      userId,
      c,
      iniciarPergunta(c, c.geracao, "Preservar", []),
    );
    mock.falhar = true;
    await expect(
      gravarConversa(db, userId, salva, reiniciarConversa(salva, c.geracao)),
    ).rejects.toThrow("salvar a conversa");
    mock.falhar = false;
    expect((await lerConversa(db, userId)).mensagens[0]?.parts[0]?.text).toBe("Preservar");
  });
});
