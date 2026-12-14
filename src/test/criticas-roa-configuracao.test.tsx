import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
vi.mock("@tanstack/react-start", () => ({ useServerFn: (f: unknown) => f }));
vi.mock("@/lib/dominios.functions", () => ({ listarTabelasDominio: vi.fn(async () => []) }));
vi.mock("@/lib/criticas.functions", () => ({ obterConfigCriticas: vi.fn(async () => ({ config: { negativosPermitidos: ["VL_TOT"], vaziosEsperados: [] }, salva: false })), salvarConfigCriticas: vi.fn(async () => ({})) }));
import { CriticasRoa } from "@/components/CriticasRoa";
import { salvarConfigCriticas } from "@/lib/criticas.functions";
import type { OpcoesCriticasRoa } from "@/lib/criticas-roa";
const fonte = { arquivo: "movimento.xlsx", colunas: ["chave_primaria", "dsccpm_his_lct", "outro"], linhas: [{ chave_primaria: "ABC", dsccpm_his_lct: "NAT.182" }] };
const colunas = ["IDE_RO_ANALITICO", "CD_ODI", "CD_SUBODI", "DT_LCMTO", "VL_TOT", "TXT_DOC"];
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function tela(fontes = [fonte]) { const onChange = vi.fn(); const q = new QueryClient({ defaultOptions: { queries: { retry: false } } }); render(<QueryClientProvider client={q}><CriticasRoa layoutId="c81e3d97-1e5b-44ef-9d7d-4d5d1b5d1e82" aba="ROA" colunas={colunas} fontes={fontes} onChange={onChange} resultado={null} /></QueryClientProvider>); return onChange; }
describe("Referências das críticas: reconhecimento e Salvar explícito", () => {
  it("reconhece movimento/chave/complemento e mudanças só persistem ao clicar Salvar", async () => {
    const cb = tela();
    const seletor = await screen.findByRole("combobox", { name: "Complemento do movimento (C7)" });
    await waitFor(() => expect(cb.mock.calls.at(-1)?.[0]).toMatchObject({ movimento: fonte, referenciasMovimento: { chave: "chave_primaria", chaveRoa: "TXT_DOC", complemento: "dsccpm_his_lct" } }));
    fireEvent.change(seletor, { target: { value: "outro" } });
    await waitFor(() => expect(cb.mock.calls.at(-1)?.[0]).toMatchObject({ referenciasMovimento: { complemento: "outro" } }));
    expect(salvarConfigCriticas).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Salvar configuração" }));
    await waitFor(() => expect(salvarConfigCriticas).toHaveBeenCalledOnce());
    expect(salvarConfigCriticas).toHaveBeenCalledWith({ data: { layoutId: "c81e3d97-1e5b-44ef-9d7d-4d5d1b5d1e82", aba: "ROA", config: { negativosPermitidos: ["VL_TOT"], vaziosEsperados: [], referenciasRoa: { complemento: "outro" } } } });
  });
  it("movimento ambíguo não escolhe o primeiro; seleção manual resolve por arquivo", async () => {
    const outra = { ...fonte, arquivo: "outro.xlsx" };
    const cb = tela([fonte, outra]);
    const seletor = await screen.findByRole("combobox", { name: "Arquivo do movimento (C7)" });
    await waitFor(() => expect((cb.mock.calls.at(-1)?.[0] as OpcoesCriticasRoa).movimento).toBeUndefined());
    fireEvent.change(seletor, { target: { value: "outro.xlsx" } });
    await waitFor(() => expect((cb.mock.calls.at(-1)?.[0] as OpcoesCriticasRoa).movimento).toEqual(outra));
    expect(salvarConfigCriticas).not.toHaveBeenCalled();
  });
});
