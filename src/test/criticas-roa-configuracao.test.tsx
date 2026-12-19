import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
vi.mock("@tanstack/react-start", () => ({ useServerFn: (f: unknown) => f }));
vi.mock("@/lib/dominios.functions", () => ({ obterPartesTabelaDominio: vi.fn(), prepararLeituraTabelaDominio: vi.fn(), iniciarEnvioTabelaDominio: vi.fn(), assinarParteTabelaDominio: vi.fn(), confirmarParteTabelaDominio: vi.fn(), salvarReferenciaTabelaDominio: vi.fn(), listarTabelasDominio: vi.fn(async () => []) }));
vi.mock("@/lib/criticas.functions", () => ({ obterConfigCriticas: vi.fn(async () => ({ config: { negativosPermitidos: ["VL_TOT"], vaziosEsperados: [] }, salva: false })), salvarConfigCriticas: vi.fn(async () => ({})) }));
import { CriticasRoa } from "@/components/CriticasRoa";
import { salvarConfigCriticas } from "@/lib/criticas.functions";
import { listarTabelasDominio, obterPartesTabelaDominio } from "@/lib/dominios.functions";
import type { TabelaDominio } from "@/lib/dominios";
import { criticasRoa, type OpcoesCriticasRoa } from "@/lib/criticas-roa";
import { tabelaReferencia } from "@/lib/dominios";
import { hashDominio, serializarParteDominio } from "@/lib/dominios-partes";
import { webcrypto } from "node:crypto";
const fonte = { arquivo: "movimento.xlsx", colunas: ["chave_primaria", "dsccpm_his_lct", "outro"], linhas: [{ chave_primaria: "ABC", dsccpm_his_lct: "NAT.182" }] };
const colunas = ["IDE_RO_ANALITICO", "CD_ODI", "CD_SUBODI", "DT_LCMTO", "VL_TOT", "TXT_DOC"];
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); });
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

it("carrega somente a base escolhida e bloqueia críticas até conferir sua parte privada", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const base = tabelaReferencia("materiais", [{ codmat: "001" }], "Materiais");
  const bytes = serializarParteDominio(base.linhas);
  const referencia = { modelo: "materiais" as const, prefixo: "dominios-partes/u/11111111-1111-4111-8111-111111111111", total: 1, partes: [{ hash: await hashDominio(bytes), linhas: 1 }] };
  const tabela: TabelaDominio = { ...base, linhas: [], id: "materiais", versao: 1, atualizadoPor: "Equipe", motivo: "Cadastro", updatedAt: "", referenciaPartes: referencia };
  vi.mocked(listarTabelasDominio).mockResolvedValueOnce([tabela, { ...tabela, id: "outra", nome: "Outra base" }]);
  let liberar!: (r: { referencia: typeof referencia; urls: string[] }) => void;
  vi.mocked(obterPartesTabelaDominio).mockImplementationOnce(() => new Promise(resolve => { liberar = resolve; }));
  vi.stubGlobal("fetch", vi.fn(async () => new Response(bytes as BodyInit)));
  const cb = tela();
  const materiais = screen.getByRole("combobox", { name: "Cadastro de materiais (C5)" });
  await waitFor(() => expect(materiais).toHaveTextContent("Cadastro de materiais (v1) · 1 linhas"));
  expect(obterPartesTabelaDominio).not.toHaveBeenCalled();
  fireEvent.change(materiais, { target: { value: "materiais" } });
  await waitFor(() => expect(cb.mock.calls.at(-1)?.[0]).toHaveProperty("erroReferencia"));
  expect(screen.getByText("Carregando Materiais… Aguarde a leitura completa.")).toBeVisible();
  expect(screen.queryByText("A tabela selecionada não está mais disponível. Selecione outra base.")).not.toBeInTheDocument();
  expect(() => criticasRoa([], [], cb.mock.calls.at(-1)![0] as OpcoesCriticasRoa)).toThrow("Aguarde");
  expect((cb.mock.calls.at(-1)![0] as OpcoesCriticasRoa).materiais).toBeUndefined();
  liberar({ referencia, urls: ["parte"] });
  await waitFor(() => expect(cb.mock.calls.at(-1)?.[0]).toMatchObject({ materiais: { linhas: [{ COD_ITEM: "001" }] } }));
  expect(cb.mock.calls.at(-1)?.[0]).not.toHaveProperty("erroReferencia");
  expect(screen.queryByText("Carregando Materiais… Aguarde a leitura completa.")).not.toBeInTheDocument();
  expect(obterPartesTabelaDominio).toHaveBeenCalledOnce();
  expect(obterPartesTabelaDominio).toHaveBeenCalledWith({ data: { id: "materiais", versao: 1 } });
  expect(salvarConfigCriticas).not.toHaveBeenCalled();
});

it.each(["origem65", "materiais"] as const)("distingue falha de leitura e base removida em %s sem usar dados parciais", async modelo => {
  const base = tabelaReferencia(modelo, modelo === "materiais" ? [{ codmat: "001" }] : [{ codreg_ano: "926", numobra: "399", vallct_lct: -30 }], "Base");
  const tabela: TabelaDominio = { ...base, linhas: [], id: "base", versao: 1, atualizadoPor: "Equipe", motivo: "Cadastro", updatedAt: "", referenciaPartes: { modelo, prefixo: "dominios-partes/u/11111111-1111-4111-8111-111111111111", total: 1, partes: [{ hash: "a".repeat(64), linhas: 1 }] } };
  vi.mocked(listarTabelasDominio).mockResolvedValueOnce([tabela]);
  vi.mocked(obterPartesTabelaDominio).mockRejectedValueOnce(new Error("Falha da leitura privada"));
  const onChange = vi.fn();
  const q = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={q}><CriticasRoa layoutId={null} aba="ROA" colunas={colunas} onChange={onChange} resultado={null} /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Maximizar" }));
  const nome = modelo === "materiais" ? "Materiais" : "Origem-65";
  await screen.findByText(`Falha ao ler ${nome}. Nenhuma parte incompleta foi usada.`);
  expect(screen.queryByText("A tabela selecionada não está mais disponível. Selecione outra base.")).not.toBeInTheDocument();
  expect(() => criticasRoa([], [], onChange.mock.calls.at(-1)![0] as OpcoesCriticasRoa)).toThrow("Falha ao ler");
  expect(onChange.mock.calls.at(-1)?.[0]).not.toHaveProperty(modelo === "materiais" ? "materiais" : "origem65");
  fireEvent.change(screen.getByRole("combobox", { name: modelo === "materiais" ? "Cadastro de materiais (C5)" : "Origem-65 (conciliação C1)" }), { target: { value: "base" } });
  q.setQueryData(["tabelas-dominio"], []);
  await screen.findByText("A tabela selecionada não está mais disponível. Selecione outra base.");
  expect(screen.queryByText(`Falha ao ler ${nome}. Nenhuma parte incompleta foi usada.`)).not.toBeInTheDocument();
  expect(() => criticasRoa([], [], onChange.mock.calls.at(-1)![0] as OpcoesCriticasRoa)).toThrow("não está mais disponível");
  expect(salvarConfigCriticas).not.toHaveBeenCalled();
});
it("ROA não oferece catálogo ou seletores de encerramento C8", async () => {
  tela();
  await screen.findByRole("combobox", { name: "Natureza da origem-65 (saldo C1)" });
  expect(screen.queryByText(/C8/)).not.toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: /Data da origem-65/ })).not.toBeInTheDocument();
  expect(salvarConfigCriticas).not.toHaveBeenCalled();
});
it("usa as tabelas escolhidas na C1/C5, sem truncar valores, editar o cadastro ou salvar automaticamente", async () => {
  const origem: TabelaDominio = {
    id: "origem", nome: "Origem-65", descricao: "", versao: 2, atualizadoPor: "Equipe", motivo: "Cadastro", updatedAt: "",
    colunasChave: ["codreg_ano", "numobra"], colunasResultado: ["vallct_lct", "codntz_lct"],
    linhas: [-10, -20].map(v => ({ valores: { codreg_ano: "926", numobra: "399", vallct_lct: v, codntz_lct: "9" }, status: "validado" })),
  };
  const materiais: TabelaDominio = { ...origem, id: "materiais", nome: "Materiais", versao: 3, colunasChave: ["COD_ITEM"], colunasResultado: ["DESCRICAO"], linhas: Array.from({ length: 151 }, (_, i) => ({ valores: { COD_ITEM: String(i + 1), DESCRICAO: `Item ${i + 1}` }, status: "validado" })) };
  const bases = [origem, materiais];
  const antes = JSON.stringify(bases);
  vi.mocked(listarTabelasDominio).mockResolvedValueOnce(bases);
  const cb = tela();
  const origemSelect = await screen.findByRole("combobox", { name: "Origem-65 (conciliação C1)" });
  const materiaisSelect = screen.getByRole("combobox", { name: "Cadastro de materiais (C5)" });
  await waitFor(() => expect(origemSelect).toHaveTextContent("Origem-65 (v2) · 2 linhas"));
  await waitFor(() => expect(origemSelect).toHaveValue(origem.id));
  expect(materiaisSelect).toHaveValue(materiais.id);
  await waitFor(() => expect(cb.mock.calls.at(-1)?.[0]).toMatchObject({ origem65: { arquivo: "Origem-65 (v2)", linhas: origem.linhas.map(l => l.valores) }, materiais: { arquivo: "Materiais (v3)", linhas: materiais.linhas.map(l => l.valores) } }));
  const op = cb.mock.calls.at(-1)![0] as OpcoesCriticasRoa;
  const linhas = [{ IDE_RO_ANALITICO: 1, CD_ODI: "926", CD_SUBODI: "926-399", VL_TOT: 30, COD_ITEM: "151", CD_NG: "1", DT_LCMTO: "2026-12-01", TXT_DOC: "A" }];
  const resultado = criticasRoa(linhas, [...colunas, "COD_ITEM", "CD_NG"], op);
  expect(resultado.obras).toMatchObject([{ obra: "926-399", origem: 30, diferenca: 0, fechada: true }]);
  expect(resultado.achados.filter(a => a.regra_codigo === "ROA-C5" && a.coluna === "COD_ITEM")).toHaveLength(0);
  const desconhecido = criticasRoa([{ ...linhas[0], COD_ITEM: "999" }], [...colunas, "COD_ITEM", "CD_NG"], op);
  expect(desconhecido.achados.filter(a => a.regra_codigo === "ROA-C5" && a.coluna === "COD_ITEM")).toHaveLength(1);
  expect(op.materiais?.linhas).toHaveLength(151);
  fireEvent.click(screen.getByRole("button", { name: "Reduzir" }));
  expect(cb.mock.calls.at(-1)?.[0]).toMatchObject({ origem65: op.origem65, materiais: op.materiais });
  fireEvent.click(screen.getByRole("button", { name: "Maximizar" }));
  expect(origemSelect).toHaveValue(origem.id);
  expect(materiaisSelect).toHaveValue(materiais.id);
  fireEvent.change(origemSelect, { target: { value: "" } });
  await waitFor(() => expect((cb.mock.calls.at(-1)?.[0] as OpcoesCriticasRoa).origem65).toBeUndefined());
  expect((cb.mock.calls.at(-1)?.[0] as OpcoesCriticasRoa).materiais).toEqual(op.materiais);
  fireEvent.change(materiaisSelect, { target: { value: "" } });
  await waitFor(() => expect((cb.mock.calls.at(-1)?.[0] as OpcoesCriticasRoa).materiais).toBeUndefined());
  expect(JSON.stringify(bases)).toBe(antes);
  expect(salvarConfigCriticas).not.toHaveBeenCalled();
});

it("não seleciona a primeira base quando há mais de uma compatível e preserva a escolha manual", async () => {
  const origem = { ...tabelaReferencia("origem65", [{ codreg_ano: "926", numobra: "399", vallct_lct: -30 }], "Origem"), id: "origem", versao: 1, atualizadoPor: "Equipe", motivo: "Cadastro", updatedAt: "" };
  const material = { ...tabelaReferencia("materiais", [{ codmat: "001" }], "Materiais"), id: "material", versao: 1, atualizadoPor: "Equipe", motivo: "Cadastro", updatedAt: "" };
  vi.mocked(listarTabelasDominio).mockResolvedValueOnce([origem, { ...origem, id: "outra-origem" }, material, { ...material, id: "outro-material" }]);
  const cb = tela();
  const origemSelect = screen.getByRole("combobox", { name: "Origem-65 (conciliação C1)" });
  const materialSelect = screen.getByRole("combobox", { name: "Cadastro de materiais (C5)" });
  await waitFor(() => expect(origemSelect.querySelectorAll("option")).toHaveLength(3));
  expect(origemSelect).toHaveValue("");
  expect(materialSelect).toHaveValue("");
  fireEvent.change(origemSelect, { target: { value: "outra-origem" } });
  fireEvent.change(materialSelect, { target: { value: "outro-material" } });
  await waitFor(() => expect(cb.mock.calls.at(-1)?.[0]).toMatchObject({ origem65: { linhas: origem.linhas.map(l => l.valores) }, materiais: { linhas: material.linhas.map(l => l.valores) } }));
  fireEvent.click(screen.getByRole("button", { name: "Reduzir" }));
  fireEvent.click(screen.getByRole("button", { name: "Maximizar" }));
  expect(origemSelect).toHaveValue("outra-origem");
  expect(materialSelect).toHaveValue("outro-material");
  expect(salvarConfigCriticas).not.toHaveBeenCalled();
});
