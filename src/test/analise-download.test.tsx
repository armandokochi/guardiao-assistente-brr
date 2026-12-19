import type { ComponentType } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { unzipSync } from "fflate";

const chamadas = vi.hoisted(() => ({ preparar: vi.fn(), decidir: vi.fn(), baixar: vi.fn(), obter: vi.fn(), achados: vi.fn(), executar: vi.fn(), confirmar: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }), Link: () => null, getRouteApi: () => ({ useSearch: () => ({}) }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/formatacao.functions", () => ({ listarProcessamentos: vi.fn(async () => []) }));
vi.mock("@/lib/documentos.functions", () => ({ listarDocumentos: vi.fn(async () => []) }));
vi.mock("@/lib/criticas.functions", () => ({ obterConfigCriticas: vi.fn() }));
vi.mock("@/lib/analise.functions", () => ({ obterCriticasFormatacao: vi.fn(async () => ({ registrada: false })), prepararCopiaAnalise: chamadas.preparar, decidirAchado: chamadas.decidir, executarAnalise: chamadas.executar, historicoAprendizado: vi.fn(async () => []), listarAchados: chamadas.achados, obterProcessamento: chamadas.obter }));
vi.mock("@/lib/store", () => ({ useRegras: () => [[]], regrasParaTexto: () => "" }));
vi.mock("@/lib/contexto-trabalho", () => ({ lerContexto: () => ({}), useContextoTrabalho: () => ({ distribuidora: "", entregaId: "", referencia: "", tipoLaudo: "", aba: "" }) }));
vi.mock("@/components/ConfirmarIA", () => ({ useConfirmarIA: () => ({ confirmar: chamadas.confirmar, dialogo: null }) }));
vi.mock("@/lib/preencher-layout", async (importOriginal) => ({ ...await importOriginal<typeof import("@/lib/preencher-layout")>(), baixarBytesLayout: chamadas.baixar }));
import { Route } from "@/routes/analise";

const Analise = Route.options.component as ComponentType;
const layout = [{ aba: "AIS", titulo: "AIS", colunas: [{ nome: "Identificador", codigo: "ID" }, { nome: "Valor", codigo: "VALOR" }] }];
const p = { id: "p1", aba: "AIS", layout_id: "layout-1", nome: "Resultado AIS", linhas: 2 };
const dados = { proc: p, colunas: layout[0]!.colunas, linhas: [{ ID: "001", VALOR: 12.5 }, { ID: "002", VALOR: 7 }] };
const critica = (id: string, status = "pendente", rodada = "atual") => ({ id, rodada, status, linha: 0, coluna: "VALOR", regra_codigo: `REGRA-${id}`, comentario: `Crítica ${id}`, severidade: "Baixa", valor_original: 5, valor_sugerido: 12.5, valor_final: 12.5, origem: "automatica", created_at: "2026-12-14T12:00:00Z" });
let modelo: Uint8Array;
let client: QueryClient;

function abrir(achados = [critica("1")], layoutId: string | null = "layout-1", ultimaAplicacao: { rodada: string; status: string; total: number } | null = achados.length ? { rodada: achados[0]!.rodada, status: "concluida", total: achados.length } : null) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(["processamentos-aneel"], [p]);
  client.setQueryData(["processamento", "p1"], { ...dados, ultimaAplicacao, proc: { ...p, layout_id: layoutId } });
  client.setQueryData(["achados", "p1"], achados);
  client.setQueryData(["documentos"], []);
  render(<QueryClientProvider client={client}><Analise /></QueryClientProvider>);
  return client;
}
beforeEach(() => {
  vi.clearAllMocks();
  chamadas.confirmar.mockResolvedValue(false);
  chamadas.executar.mockResolvedValue({ rodada: "limpa", total: 0, ia: 0, linhasVistasIA: 2, totalLinhas: 2 });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Título oficial"], [], ["Identificador", "Valor"], ["ID", "VALOR"], ["exemplo", 99]]), "AIS");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Outra aba intacta"], [123]]), "ROD");
  modelo = new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
  chamadas.preparar.mockResolvedValue({ layout, url: "/modelo-teste", fonte: { aba: "AIS", url: "/dados-teste" }, quadrosFixos: ["5A"], nome: "AIS_ANEEL_PARCIAL" });
  chamadas.obter.mockResolvedValue({ ...dados, ultimaAplicacao: { rodada: "atual", status: "concluida", total: 1 } });
  chamadas.achados.mockResolvedValue([critica("1", "aceito")]);
  chamadas.decidir.mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => url === "/modelo-teste" ? new Response(modelo as BlobPart) : new Response(JSON.stringify(dados.linhas))));
});
afterEach(() => { cleanup(); client?.clear(); vi.unstubAllGlobals(); });

describe("Baixar parcial após revisão na Análise", () => {
  it("bloqueia enquanto houver críticas pendentes, mesmo ocultas por filtro", () => {
    abrir([critica("1", "aceito"), critica("2")]);
    fireEvent.change(screen.getByRole("combobox", { name: "Filtrar críticas" }), { target: { value: "todos" } });
    fireEvent.click(screen.getByRole("button", { name: "REGRA-1 (1)" }));
    expect(screen.queryByText("Crítica 2")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Baixar parcial" })).toBeDisabled();
    expect(chamadas.preparar).not.toHaveBeenCalled();
  });
  it("libera após aceites e recusas, sem cobrar rodadas anteriores", () => {
    abrir([critica("1", "aceito"), critica("2", "recusado"), critica("3", "pendente", "anterior")]);
    expect(screen.getByRole("button", { name: "Baixar parcial" })).toBeEnabled();
  });
  it("bloqueia quando não há aplicação registrada", () => {
    abrir([]);
    expect(screen.getByRole("button", { name: "Baixar parcial" })).toBeDisabled();
  });
  it("libera ao reabrir uma aplicação limpa, mesmo com pendências históricas", async () => {
    abrir([critica("antiga", "pendente", "anterior")], "layout-1", { rodada: "limpa", status: "concluida", total: 0 });
    expect(screen.getByRole("button", { name: "Baixar parcial" })).toBeEnabled();
    expect(screen.queryByText("Crítica antiga")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Baixar parcial" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Baixar arquivo preparado" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Baixar arquivo preparado" }));
    expect(chamadas.baixar).toHaveBeenCalledOnce();
  });
  it("libera após aplicar regras com zero críticas e reler a conclusão", async () => {
    chamadas.confirmar.mockResolvedValue(true);
    chamadas.obter.mockResolvedValue({ ...dados, ultimaAplicacao: { rodada: "limpa", status: "concluida", total: 0 } });
    chamadas.achados.mockResolvedValue([]);
    abrir([]);
    expect(screen.getByRole("button", { name: "Baixar parcial" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Aplicar regras nesta aba" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Baixar parcial" })).toBeEnabled());
    expect(chamadas.executar).toHaveBeenCalledOnce();
    expect(chamadas.obter).toHaveBeenCalledWith({ data: { id: "p1" } });
    expect(chamadas.decidir).not.toHaveBeenCalled();
  });
  it("bloqueia uma aplicação incompleta mesmo sem pendências", () => {
    abrir([], "layout-1", { rodada: "incompleta", status: "em_andamento", total: 0 });
    expect(screen.getByRole("button", { name: "Baixar parcial" })).toBeDisabled();
  });
  it("bloqueia processamento legado sem layout original", () => {
    abrir([critica("1", "aceito")], null);
    expect(screen.getByRole("button", { name: "Baixar parcial" })).toBeDisabled();
  });
  it("aguarda gravação e releitura antes de liberar a cópia", async () => {
    let concluir!: (v: unknown) => void;
    chamadas.decidir.mockReturnValue(new Promise(resolve => { concluir = resolve; }));
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Aceitar" }));
    expect(screen.getByRole("button", { name: "Baixar parcial" })).toBeDisabled();
    await act(async () => { concluir({ ok: true }); });
    await waitFor(() => expect(screen.getByRole("button", { name: "Baixar parcial" })).toBeEnabled());
    expect(chamadas.decidir).toHaveBeenCalledWith({ data: { id: "1", aceitar: true, valor: undefined } });
    expect(chamadas.obter).toHaveBeenCalled();
  });
  it("prepara e entrega a cópia com valores corrigidos e demais abas intactas", async () => {
    abrir([critica("1", "aceito"), critica("2", "recusado")]);
    fireEvent.click(screen.getByRole("button", { name: "Baixar parcial" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Baixar arquivo preparado" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Baixar arquivo preparado" }));
    expect(chamadas.preparar).toHaveBeenCalledWith({ data: { id: "p1" } });
    expect(chamadas.baixar).toHaveBeenCalledOnce();
    const [bytes, nome] = chamadas.baixar.mock.calls[0]!;
    expect(nome).toBe("AIS_ANEEL_PARCIAL.xlsx");
    const wb = XLSX.read(bytes, { type: "array" });
    expect(wb.Sheets["AIS"]?.["A5"]?.v).toBe("001");
    expect(wb.Sheets["AIS"]?.["A5"]?.t).toBe("s");
    expect(wb.Sheets["AIS"]?.["B5"]?.v).toBe(12.5);
    expect(wb.Sheets["AIS"]?.["B6"]?.v).toBe(7);
    expect(wb.Sheets["ROD"]?.["A2"]?.v).toBe(123);
    const antes = unzipSync(modelo), depois = unzipSync(bytes);
    for (const path of Object.keys(antes).filter(p => p !== "xl/worksheets/sheet1.xml")) expect(depois[path]).toEqual(antes[path]);
    expect(chamadas.decidir).not.toHaveBeenCalled();
  });
  it("invalida o arquivo preparado após novas críticas", async () => {
    abrir([critica("1", "aceito")]);
    fireEvent.click(screen.getByRole("button", { name: "Baixar parcial" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Baixar arquivo preparado" })).toBeEnabled());
    await act(async () => { client.setQueryData(["achados", "p1"], [critica("nova", "pendente", "nova")]); client.setQueryData(["processamento", "p1"], { ...dados, ultimaAplicacao: { rodada: "nova", status: "concluida", total: 1 } }); });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Baixar arquivo preparado" })).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Baixar parcial" })).toBeDisabled();
  });
});