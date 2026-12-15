import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
vi.mock("@tanstack/react-start", () => ({ useServerFn: (f: unknown) => f }));
vi.mock("@/lib/formatacao.functions", () => ({ configurarQuadrosFixos: vi.fn(async () => ({})) }));
vi.mock("@/lib/configuracao-administrativa", () => ({ abasPermitidas: () => [{ aba: "5A", colunas: [{}] }, { aba: "ROA", colunas: [{}] }] }));
import { LinhasFixasModelo } from "@/components/LinhasFixasModelo";
import { configurarQuadrosFixos } from "@/lib/formatacao.functions";
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const tela = (quadros_fixos: string[] | null) => render(<QueryClientProvider client={new QueryClient()}><LinhasFixasModelo layout={{ id: "L1", estrutura: [], abas_habilitadas: null, quadros_fixos } as never} /></QueryClientProvider>);
describe("Linhas fixas do modelo na Configuração administrativa", () => {
  it("sem configuração salva, só o 5A vem marcado", () => {
    tela(null);
    expect(screen.getByLabelText("Preservar linhas fixas de 5A")).toBeChecked();
    expect(screen.getByLabelText("Preservar linhas fixas de ROA")).not.toBeChecked();
  });
  it("marcar um quadro grava a lista com ele somado aos atuais", async () => {
    tela(["5A"]);
    fireEvent.click(screen.getByLabelText("Preservar linhas fixas de ROA"));
    await waitFor(() => expect(configurarQuadrosFixos).toHaveBeenCalledWith({ data: { id: "L1", quadros: ["5A", "ROA"] } }));
  });
  it("desmarcar remove só aquele quadro", async () => {
    tela(["5A", "ROA"]);
    fireEvent.click(screen.getByLabelText("Preservar linhas fixas de 5A"));
    await waitFor(() => expect(configurarQuadrosFixos).toHaveBeenCalledWith({ data: { id: "L1", quadros: ["ROA"] } }));
  });
});
