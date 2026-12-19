import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
vi.mock("@tanstack/react-start", () => ({ useServerFn: (f: unknown) => f }));
vi.mock("@/lib/dominios.functions", () => ({ listarTabelasDominio: vi.fn(async () => []) }));
vi.mock("@/lib/criticas.functions", () => ({ obterConfigCriticas: vi.fn(async () => ({ config: { negativosPermitidos: ["VL_TOT"], vaziosEsperados: [] }, salva: false })), salvarConfigCriticas: vi.fn(async () => ({})) }));
import { CriticasRoa } from "@/components/CriticasRoa";
import { salvarConfigCriticas } from "@/lib/criticas.functions";
import { criticasRoa, type OpcoesCriticasRoa } from "@/lib/criticas-roa";
const fonte = { arquivo: "movimento.xlsx", colunas: ["chave_primaria", "dsccpm_his_lct", "outro"], linhas: [{ chave_primaria: "ABC", dsccpm_his_lct: "NAT.182" }] };
const colunas = ["IDE_RO_ANALITICO", "CD_ODI", "CD_SUBODI", "DT_LCMTO", "VL_TOT", "TXT_DOC"];
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function tela(fontes = [fonte], abrir = true) { const onChange = vi.fn(); const q = new QueryClient({ defaultOptions: { queries: { retry: false } } }); render(<QueryClientProvider client={q}><CriticasRoa layoutId="c81e3d97-1e5b-44ef-9d7d-4d5d1b5d1e82" aba="ROA" colunas={colunas} fontes={fontes} onChange={onChange} resultado={null} /></QueryClientProvider>); if (abrir) fireEvent.click(screen.getByRole("button", { name: "Maximizar" })); return onChange; }
describe("Referências das críticas: reconhecimento e Salvar explícito", () => {
  it("reutiliza os cabeçalhos do passo 2 na C10 sem segundo envio", async () => {
    const cb = tela();
    await waitFor(() => expect(cb.mock.calls.at(-1)?.[0]).toMatchObject({ arquivosRecebidos: [{ arquivo: fonte.arquivo, colunas: fonte.colunas }] }));
    const op = cb.mock.calls.at(-1)![0] as OpcoesCriticasRoa;
    const resultado = criticasRoa([], colunas, { ...op, arquivosEsperados: [{ arquivo: fonte.arquivo, colunas: fonte.colunas }] });
    expect(resultado.naoExecutadas.some(c => c.codigo === "C10")).toBe(false);
    expect(resultado.achados.filter(c => c.regra_codigo === "ROA-C10")).toHaveLength(0);
    expect(screen.getByRole("region", { name: "Arquivos DE recebidos (C10)" }).querySelector('input[type="file"]')).toBeNull();
  });
  it("reúne cabeçalhos de várias abas sem perder colunas nem duplicar o arquivo", async () => {
    const cb = tela([fonte, { ...fonte, colunas: ["outro", "COLUNA_DA_SEGUNDA_ABA"] }]);
    await waitFor(() => expect(cb.mock.calls.at(-1)?.[0]).toMatchObject({ arquivosRecebidos: [{ arquivo: fonte.arquivo, colunas: [...fonte.colunas, "COLUNA_DA_SEGUNDA_ABA"] }] }));
  });
  it("atualiza os DE após substituição e não mantém cabeçalhos removidos", async () => {
    const onChange = vi.fn();
    const q = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const vista = (fontes: typeof fonte[]) => <QueryClientProvider client={q}><CriticasRoa layoutId={null} aba="ROA" colunas={colunas} fontes={fontes} onChange={onChange} resultado={null} arquivosIgnorados={["origem-51.xlsx"]} /></QueryClientProvider>;
    const r = render(vista([fonte]));
    fireEvent.click(screen.getByRole("button", { name: "Maximizar" }));
    await waitFor(() => expect(onChange.mock.calls.at(-1)?.[0]).toHaveProperty("arquivosRecebidos"));
    r.rerender(vista([{ ...fonte, colunas: ["NOVA"] }]));
    await waitFor(() => expect(onChange.mock.calls.at(-1)?.[0]).toMatchObject({ arquivosRecebidos: [{ arquivo: fonte.arquivo, colunas: ["NOVA"] }] }));
    expect((onChange.mock.calls.at(-1)![0] as OpcoesCriticasRoa).arquivosRecebidos).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Arquivos DE recebidos (C10)" })).toHaveTextContent("origem-51.xlsx");
    r.rerender(vista([]));
    await waitFor(() => expect((onChange.mock.calls.at(-1)![0] as OpcoesCriticasRoa).arquivosRecebidos).toBeUndefined());
    expect(salvarConfigCriticas).not.toHaveBeenCalled();
  });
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
it("começa reduzido, mantém efeitos e preserva edições ao reduzir e maximizar", async () => {
  const cb = tela([fonte], false);
  const maximizar = screen.getByRole("button", { name: "Maximizar" });
  expect(maximizar).toHaveAttribute("aria-expanded", "false");
  const conteudo = document.getElementById(maximizar.getAttribute("aria-controls")!);
  expect(conteudo).not.toBeVisible();
  await waitFor(() => expect(cb.mock.calls.at(-1)?.[0]).toMatchObject({ movimento: fonte }));
  expect(screen.queryByRole("region", { name: "Arquivos DE recebidos (C10)" })).not.toBeInTheDocument();
  fireEvent.click(maximizar);
  const seletor = await screen.findByRole("combobox", { name: "Complemento do movimento (C7)" });
  fireEvent.change(seletor, { target: { value: "outro" } });
  await waitFor(() => expect(cb.mock.calls.at(-1)?.[0]).toMatchObject({ referenciasMovimento: { complemento: "outro" } }));
  fireEvent.click(screen.getByRole("button", { name: "Reduzir" }));
  expect(conteudo).not.toBeVisible();
  expect(seletor).toBeInTheDocument();
  expect(cb.mock.calls.at(-1)?.[0]).toMatchObject({ referenciasMovimento: { complemento: "outro" } });
  fireEvent.click(screen.getByRole("button", { name: "Maximizar" }));
  expect(seletor).toHaveValue("outro");
  expect(conteudo).toBeVisible();
  expect(screen.getByText("Catálogo das críticas do ROA")).toBeVisible();
  expect(salvarConfigCriticas).not.toHaveBeenCalled();
});
it("ROA não oferece catálogo ou seletores de encerramento C8", async () => {
  tela();
  await screen.findByRole("combobox", { name: "Natureza da origem-65 (saldo C1)" });
  expect(screen.queryByText(/C8/)).not.toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: /Data da origem-65/ })).not.toBeInTheDocument();
  expect(salvarConfigCriticas).not.toHaveBeenCalled();
});
