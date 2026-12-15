import { afterEach, describe, expect, it, vi } from "vitest";
import { calcularValidacao, validarEmSegundoPlano, type EntradaValidacao } from "@/lib/validacao-formatacao";
import { consolidar } from "@/lib/formatacao";
import { criticasRoa } from "@/lib/criticas-roa";

const campos = ["CD_ODI", "CD_SUBODI", "VL_TOT", "DT_LCMTO", "CD_NG", "COD_ITEM"];
const entrada: EntradaValidacao = {
  fontes: [{ id: "base", arquivo: "movimento.xlsx", aba: "DE", colunas: campos, linhas: [
    { CD_ODI: "1", CD_SUBODI: "1-1", VL_TOT: 10, DT_LCMTO: null, CD_NG: "1", COD_ITEM: null },
    { CD_ODI: "1", CD_SUBODI: "1-1", VL_TOT: 20, DT_LCMTO: 45300, CD_NG: "3", COD_ITEM: "123" },
  ] }],
  juncao: { base: "base", ligacoes: [] },
  mapa: campos.map(codigo => ({ codigo, origem: { fonte: "base", coluna: codigo }, semValorSaida: "N/A" })),
  destino: { aba: "ROA", titulo: "ROA", colunas: campos.map(codigo => ({ codigo, nome: codigo })) },
  dominios: [], roa: true, opcoes: {},
};
afterEach(() => vi.unstubAllGlobals());

describe("validação independente da prévia", () => {
  it("calcula todas as linhas com os motores atuais e mantém nulo original para as críticas", () => {
    const progresso = vi.fn();
    const r = calcularValidacao(entrada, progresso);
    const original = consolidar(entrada.fontes, entrada.juncao, entrada.mapa, entrada.destino);
    expect(r.saida.linhas).toEqual(original.linhas);
    expect(r.saida.linhas).toHaveLength(2);
    expect(r.saida.linhas[0]?.["COD_ITEM"]).toBeNull();
    expect(r.resultado).toEqual(criticasRoa(original.linhas, campos));
    expect(r.resultado?.achados.some(a => a.regra_codigo === "ROA-DATA")).toBe(true);
    expect(progresso.mock.calls.map(([etapa]) => etapa)).toEqual(["Preparando os dados para validação…", "Executando críticas sobre todas as linhas…"]);
  });
  it("falha de preparação não retorna resultado aprovado nem críticas fictícias", () => {
    expect(() => calcularValidacao({ ...entrada, juncao: { base: "ausente", ligacoes: [] } })).toThrow("Escolha a planilha base");
  });
  it("preserva resultado sem inventar críticas próprias para outras abas", () => {
    const r = calcularValidacao({ ...entrada, roa: false });
    expect(r.saida.linhas).toHaveLength(2);
    expect(r.resultado).toBeNull();
  });
});

class WorkerSimulado {
  static ultimo: WorkerSimulado;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() { WorkerSimulado.ultimo = this; }
}
describe("execução isolada em segundo plano", () => {
  it("handler real do worker mantém paridade com os motores e reporta falha sem conclusão", async () => {
    const enviar = vi.fn();
    const escopo = { postMessage: enviar, onmessage: null as ((e: { data: EntradaValidacao }) => void) | null };
    vi.stubGlobal("self", escopo);
    await import("@/lib/validacao-formatacao.worker");
    escopo.onmessage?.({ data: entrada });
    expect(enviar.mock.calls.map(([mensagem]) => mensagem)).toEqual([
      { progresso: "Preparando os dados para validação…" },
      { progresso: "Executando críticas sobre todas as linhas…" },
      { concluido: calcularValidacao(entrada) },
    ]);
    enviar.mockClear();
    escopo.onmessage?.({ data: { ...entrada, juncao: { base: "ausente", ligacoes: [] } } });
    expect(enviar.mock.calls.some(([mensagem]) => "concluido" in mensagem)).toBe(false);
    expect(enviar).toHaveBeenLastCalledWith({ erro: "Escolha a planilha base da junção." });
  });
  it("envia o trabalho, recebe progresso e encerra após resultado completo", async () => {
    vi.stubGlobal("Worker", WorkerSimulado);
    const progresso = vi.fn();
    const promessa = validarEmSegundoPlano(entrada, progresso, new AbortController().signal);
    const worker = WorkerSimulado.ultimo;
    expect(worker.postMessage).toHaveBeenCalledWith(entrada);
    worker.onmessage?.({ data: { progresso: "Executando críticas sobre todas as linhas…" } });
    expect(progresso).toHaveBeenCalledOnce();
    expect(worker.terminate).not.toHaveBeenCalled();
    const resultado = calcularValidacao(entrada);
    worker.onmessage?.({ data: { concluido: resultado } });
    expect(await promessa).toEqual(resultado);
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
  it("cancelamento encerra o trabalho e rejeita o resultado desatualizado", async () => {
    vi.stubGlobal("Worker", WorkerSimulado);
    const controle = new AbortController();
    const promessa = validarEmSegundoPlano(entrada, vi.fn(), controle.signal);
    controle.abort();
    WorkerSimulado.ultimo.onmessage?.({ data: { concluido: calcularValidacao(entrada) } });
    await expect(promessa).rejects.toMatchObject({ name: "AbortError" });
    expect(WorkerSimulado.ultimo.terminate).toHaveBeenCalled();
  });
  it("erro do worker é exibível e não repete o cálculo na página", async () => {
    vi.stubGlobal("Worker", WorkerSimulado);
    const promessa = validarEmSegundoPlano(entrada, vi.fn(), new AbortController().signal);
    WorkerSimulado.ultimo.onerror?.();
    await expect(promessa).rejects.toThrow("Não foi possível executar a validação em segundo plano");
    expect(WorkerSimulado.ultimo.postMessage).toHaveBeenCalledOnce();
    expect(WorkerSimulado.ultimo.terminate).toHaveBeenCalledOnce();
  });
});