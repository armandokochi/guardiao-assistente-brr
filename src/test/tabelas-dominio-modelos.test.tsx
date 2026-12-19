import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { webcrypto } from "node:crypto";
import { Blob } from "node:buffer";
vi.mock("@/lib/erros-ui", () => ({ avisarErro: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (f: unknown) => f }));
vi.mock("@/components/SeletorDocumentos", () => ({ useDocumentos: () => ({ data: [{ id: "d", nome: "Materiais", arquivo_nome: "materiais.xlsx" }] }) }));
vi.mock("@/lib/dominios.functions", () => ({ listarTabelasDominio: vi.fn(async () => []), listarVersoesDominio: vi.fn(async () => []), salvarTabelaDominio: vi.fn(), importarTabelaDominio: vi.fn(), prepararLeituraTabelaDominio: vi.fn(), iniciarEnvioTabelaDominio: vi.fn(), assinarParteTabelaDominio: vi.fn(), confirmarParteTabelaDominio: vi.fn(), salvarReferenciaTabelaDominio: vi.fn(), obterPartesTabelaDominio: vi.fn() }));
import { avisarErro } from "@/lib/erros-ui";
import { TabelasDominio } from "@/components/TabelasDominio";
import { assinarParteTabelaDominio, confirmarParteTabelaDominio, iniciarEnvioTabelaDominio, prepararLeituraTabelaDominio, salvarReferenciaTabelaDominio, salvarTabelaDominio } from "@/lib/dominios.functions";
import * as XLSX from "xlsx";
import { salvarReferenciaSchema } from "@/lib/dominios";
const original = XLSX.write({ SheetNames: ["Materiais"], Sheets: { Materiais: XLSX.utils.json_to_sheet(Array.from({ length: 5001 }, (_, i) => ({ codmat: String(i + 1) }))) } }, { type: "array", bookType: "xlsx" });
beforeEach(() => {
  vi.clearAllMocks(); vi.stubGlobal("crypto", webcrypto); vi.stubGlobal("Blob", Blob);
  vi.mocked(prepararLeituraTabelaDominio).mockResolvedValue({ url: "https://private.test/original", arquivo: "materiais.xlsx", fonte: "Materiais" });
  vi.mocked(iniciarEnvioTabelaDominio).mockResolvedValue({ prefixo: "dominios-partes/u/11111111-1111-4111-8111-111111111111" });
  vi.mocked(assinarParteTabelaDominio).mockResolvedValue({ url: "https://private.test/upload" });
  vi.mocked(confirmarParteTabelaDominio).mockResolvedValue({ confirmado: true });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("original") ? new Response(original) : new Response("{}")));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
async function ler() {
  render(<QueryClientProvider client={new QueryClient()}><TabelasDominio /></QueryClientProvider>);
  fireEvent.click(screen.getByText("Importar de Documentos contábeis ou de planilha"));
  fireEvent.change(screen.getByRole("combobox", { name: "Modelo de leitura" }), { target: { value: "materiais" } });
  fireEvent.change(screen.getByRole("combobox", { name: "Documento para importar" }), { target: { value: "d" } });
  fireEvent.click(screen.getByRole("button", { name: "Ler documento" }));
  await waitFor(() => { const erro = vi.mocked(avisarErro).mock.calls[0]?.[0]; if (erro) throw erro; expect(screen.getByText(/5001 linhas · 0 premissa/)).toBeInTheDocument(); });
}
it("leitura de mais de 5 mil linhas fica como proposta e só salva após clique", async () => {
  await ler();
  expect(iniciarEnvioTabelaDominio).not.toHaveBeenCalled();
  expect(salvarReferenciaTabelaDominio).not.toHaveBeenCalled();
  vi.mocked(salvarReferenciaTabelaDominio).mockImplementation(async opts => { const data = salvarReferenciaSchema.parse(opts?.data); return { id: "t", nome: data.nome, descricao: data.descricao, colunasChave: data.colunasChave, colunasResultado: data.colunasResultado, linhas: [], versao: 1, atualizadoPor: "Equipe", motivo: data.motivo, updatedAt: "", referenciaPartes: data.referencia }; });
  fireEvent.click(screen.getByRole("button", { name: "Salvar nova versão" }));
  await waitFor(() => expect(salvarReferenciaTabelaDominio).toHaveBeenCalledOnce());
  expect(confirmarParteTabelaDominio).toHaveBeenCalledTimes(3);
  const data = salvarReferenciaSchema.parse(vi.mocked(salvarReferenciaTabelaDominio).mock.calls[0]![0]?.data);
  expect(data.referencia.total).toBe(5001);
  expect(data.referencia.partes.map(p => p.linhas)).toEqual([2000, 2000, 1001]);
  expect(data).not.toHaveProperty("linhas");
  expect(salvarTabelaDominio).not.toHaveBeenCalled();
});
it("falha de confirmação preserva proposta e não publica versão parcial", async () => {
  await ler();
  vi.mocked(confirmarParteTabelaDominio).mockRejectedValueOnce(new Error("Parte incompleta"));
  fireEvent.click(screen.getByRole("button", { name: "Salvar nova versão" }));
  await waitFor(() => expect(confirmarParteTabelaDominio).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.getByRole("button", { name: "Salvar nova versão" })).toBeEnabled());
  expect(confirmarParteTabelaDominio).toHaveBeenCalledOnce();
  expect(salvarReferenciaTabelaDominio).not.toHaveBeenCalled();
  expect(screen.getByText(/5001 linhas · 0 premissa/)).toBeInTheDocument();
});