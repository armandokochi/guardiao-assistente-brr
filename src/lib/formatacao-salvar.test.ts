import { beforeEach, describe, expect, it, vi } from "vitest";
const { user, from, guardar, antigo, inserts, filters, falha } = vi.hoisted(() => ({ user: vi.fn(), from: vi.fn(), guardar: vi.fn(), antigo: { linhas: [] as Record<string, unknown>[] }, inserts: [] as Record<string, unknown>[], filters: [] as unknown[][], falha: { criticas: false, removidos: [] as string[] } }));
vi.mock("./configuracao-administrativa.server",()=>({exigirAbaHabilitada:vi.fn(async()=>({}))}));
vi.mock("./auth.server", () => ({ getSessionUser: user }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from } }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
 let validar: (d: unknown) => unknown = (d) => d;
 const b = { inputValidator: (v: (d: unknown) => unknown) => { validar = v; return b; }, handler: (h: (a: { data: unknown }) => Promise<unknown>) => async (a: { data: unknown }) => h({ data: validar(a.data) }) }; return b;
} }));
vi.mock("./formatacao.server", () => ({ guardar, guardarLinhas: (p: string, l: unknown) => guardar(`${p}.json`, new TextEncoder().encode(JSON.stringify(l)), "application/json"), lerLinhas: async () => antigo.linhas, lerEnvio: async () => [{ t: "g", codigo: "ROA-C1", texto: null, sev: "Alta", escopo: "obra", identificacao: "926-399", com: "Diferença" }], ler: async () => JSON.stringify(antigo.linhas), lerFrentesModelo: async () => ({ "5A": [
 { nome: "Movimentação", chave: "CONTA", colunas: [{ codigo: "ID", nome: "Identificador Linha" }, { codigo: "CONTA", nome: "Conta" }, { codigo: "VALOR", nome: "Valor" }], linhasFixas: [{ ID: 1, CONTA: 10 }] },
 { nome: "Saldo Inicial", chave: "CC", colunas: [{ codigo: "ID_SI", nome: "Identificador Linha" }, { codigo: "CC", nome: "Conta" }, { codigo: "SALDO", nome: "Saldo" }], linhasFixas: [{ ID_SI: 1, CC: 10 }] },
] }) }));
import { salvarProcessamento } from "./formatacao.functions";
const id = "00000000-0000-4000-8000-000000000001";
let gravadas: Record<string, unknown>[] = [];
beforeEach(() => {
 vi.clearAllMocks(); antigo.linhas = []; inserts.length = 0; filters.length = 0; falha.criticas = false; falha.removidos.length = 0;
 user.mockResolvedValue({ userId: id, displayName: "Equipe" });
 guardar.mockImplementation(async (p: string, bytes: Uint8Array) => { gravadas = JSON.parse(new TextDecoder().decode(bytes)); return p; });
 from.mockImplementation((t: string) => {
  let update = false;
  const result = () => ({ data: t === "layouts_aneel" ? { estrutura: [{ aba: "5A", titulo: "5A", colunas: [{ codigo: "ID", nome: "Identificador Linha" }, { codigo: "CONTA", nome: "Conta" }, { codigo: "VALOR", nome: "Valor" }] }], arquivo_path: "modelo", quadros_fixos: ["5A"] } : t === "formatacao_criticas" ? null : t === "entregas_aneel" ? { id, layout_id: id, distribuidora: "Empresa", abas: ["5A"], escolhas: {} } : antigo.linhas.length ? { id, dados_path: "anterior", chaves_complementacao: [], chaves_por_frente: {}, arquivos: ["anterior.txt"], mapeamento: [] } : null, error: null });
  const q: Record<string, unknown> = {};
  for (const m of ["select", "order", "limit", "is"]) q[m] = vi.fn(() => q);
  q["eq"] = vi.fn((...args: unknown[]) => { filters.push(args); return q; });
  let erroInsert = false;
  q["insert"] = vi.fn((v: Record<string, unknown>) => { inserts.push(v); erroInsert = t === "formatacao_criticas" && falha.criticas; return q; });
  q["delete"] = vi.fn(() => { falha.removidos.push(t); return q; });
  q["update"] = vi.fn(() => { update = true; return q; });
  q["single"] = q["maybeSingle"] = async () => update ? { data: { id }, error: null } : result();
  q["then"] = (resolve: (r: unknown) => unknown) => Promise.resolve(erroInsert ? { data: null, error: { message: "falha simulada" } } : result()).then(resolve); return q;
 });
});
const input = (frente = 0) => ({ layoutId: id, entregaId: id, aba: "5A", frente, distribuidora: "Empresa", nome: "5A", arquivos: ["nova.txt"], juncao: { base: "nova.txt", ligacoes: [] }, mapa: [], linhas: 1, dados: JSON.stringify(frente ? [{ ID_SI: 999, CC: 10, SALDO: 8 }] : [{ ID: 999, CONTA: 10, VALOR: 7 }]) });
describe("críticas da Formatação no salvamento", () => {
 const comCriticas = () => ({ ...input(), criticas: { envio: { id, partes: 1 }, celulas: 0, conjunto: 1, naoExecutadas: [], resumo: { obras: 1, obrasDivergentes: 1, registrosSemObra: null } } });
 it("registra as críticas junto com o processamento, antes de atualizar a entrega", async () => {
  await salvarProcessamento({ data: comCriticas() });
  const i = inserts.findIndex((v) => v["processamento_id"] !== undefined);
  expect(inserts[i]).toMatchObject({ situacao: "registrada", celulas: 0, total: 1, conjunto: [{ codigo: "ROA-C1", identificacao: "926-399" }] });
  expect(filters).toContainEqual(["escolhas", "{}"]);
 });
 it("não salva o processamento quando as críticas não podem ser registradas", async () => {
  falha.criticas = true;
  await expect(salvarProcessamento({ data: comCriticas() })).rejects.toThrow("Não foi possível registrar as críticas da Formatação. Nada foi salvo");
  expect(falha.removidos).toEqual(["processamentos_aneel"]);
  expect(filters).not.toContainEqual(["escolhas", "{}"]);
 });
});
describe("salvar preenchimento com frentes e linhas fixas", () => {
 it("mantém as dimensões do modelo e não declara completas as frentes sem valores", async () => {
  await salvarProcessamento({ data: input() });
  expect(gravadas).toEqual([{ ID: 1, CONTA: 10, __frente: "Movimentação", __chave_fixa: "10", VALOR: 7 }, { ID_SI: 1, CC: 10, __frente: "Saldo Inicial", __chave_fixa: "10" }]);
  expect(inserts[0]?.["cobertura"]).toMatchObject({ total: 6, preenchidas: 5, frentesEsperadas: ["Movimentação", "Saldo Inicial"] });
  expect(filters).toContainEqual(["escolhas", "{}"]);
 });
 it("complementa outra frente com colunas próprias sem perder a anterior", async () => {
  await salvarProcessamento({ data: input() }); antigo.linhas = gravadas;
  await salvarProcessamento({ data: input(1) });
  expect(gravadas.find((l) => l["__frente"] === "Movimentação")?.["VALOR"]).toBe(7);
  expect(gravadas.find((l) => l["__frente"] === "Saldo Inicial")?.["SALDO"]).toBe(8);
  expect(inserts.at(-1)?.["processamento_anterior_id"]).toBe(id);
 });
 it("recusa acesso não autenticado antes de ler o modelo ou guardar dados", async () => {
  user.mockResolvedValue(null); await expect(salvarProcessamento({ data: input() })).rejects.toThrow("Acesso restrito"); expect(from).not.toHaveBeenCalled(); expect(guardar).not.toHaveBeenCalled();
 });
});
it('não aceita inferência sem layout que permita conferir a habilitação',async()=>{
 const {sugerirMapeamentoIA}=await import('./formatacao.functions');
 await expect(sugerirMapeamentoIA({data:{destino:{aba:'AIS',titulo:'AIS',colunas:[]},fontes:[{id:'f',colunas:[],amostra:[]}],documentos:[]}})).rejects.toThrow();
 expect(from).not.toHaveBeenCalled();
});
