import { describe, expect, it, beforeEach } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { avisarErro, explicarErro, limparAlertas, PRESERVADO } from "@/lib/erros-ui";
import { Alertas } from "@/components/Alertas";
import { EstadoErro, EstadoVazio } from "@/components/Estados";
import { GLOSSARIO } from "@/components/Glossario";
import { PASSOS } from "@/lib/passos-formatacao";

describe("explicarErro", () => {
  it("falha de rede vira causa de conexão com ação de repetir", () => {
    const x = explicarErro(new TypeError("Failed to fetch"));
    expect(x.causa).toMatch(/falha de rede/);
    expect(x.acao).toContain(PRESERVADO);
  });
  it("arquivo inválido orienta a verificar o arquivo", () => {
    expect(explicarErro("Não foi possível ler o arquivo x.pdf").acao).toMatch(/Verifique o arquivo/);
  });
  it("cabeçalho diferente orienta a conferir o modelo", () => {
    const x = explicarErro("O cabeçalho da planilha difere do layout.");
    expect(x.causa).toContain("cabeçalho");
    expect(x.acao).toMatch(/cabeçalho segue o modelo/);
  });
  it("configuração inválida não é confundida com erro de arquivo", () => {
    expect(explicarErro("Configuração inválida na planilha").acao).not.toContain("Verifique o arquivo");
    expect(explicarErro("Falha ao gerar planilha", "Confira as ligações.").acao).toContain("Confira as ligações.");
  });
  it("mensagem desconhecida mantém a causa e sempre traz ação", () => {
    const x = explicarErro("Algo específico");
    expect(x.causa).toBe("Algo específico");
    expect(x.acao).toContain(PRESERVADO);
  });
});

describe("Erros específicos da IA", () => {
  it("formato da IA não recebe orientação de arquivo", () => {
    const x = explicarErro("Resposta da IA fora do formato (2 campos recuperados, 1 pendente).");
    expect(x.acao).not.toContain("Verifique o arquivo"); expect(x.acao).toContain("campos recuperados");
  });
  it("créditos insuficientes e tempo esgotado têm ações distintas", () => {
    expect(explicarErro("Créditos de IA esgotados").acao).toContain("Adicione créditos");
    expect(explicarErro("Tempo esgotado na IA").acao).toContain("pode ter sido cobrada");
  });
});
describe("Alertas persistentes", () => {
  beforeEach(() => limparAlertas());
  it("mostra detalhes técnicos recolhíveis sem mudar a causa", () => {
    render(<Alertas />);
    act(() => avisarErro("Resposta da IA fora do formato", undefined, "Prompt: 1200 caracteres; A: too_big"));
    expect(screen.getByText("Por que a IA falhou")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Prompt: 1200 caracteres");
  });
  it("erro 402 de créditos mantém um alerta com causa, ação e preservação do estado", () => {
    render(<Alertas />);
    act(() => avisarErro(new Error("402: Créditos de IA insuficientes")));
    expect(screen.getByRole("alert")).toHaveTextContent("402: Créditos de IA insuficientes");
    expect(screen.getByRole("alert")).toHaveTextContent("Adicione créditos de IA");
    expect(screen.getByRole("alert")).toHaveTextContent("Não houve repetição automática");
    expect(screen.getByRole("alert")).toHaveTextContent(PRESERVADO);
  });
  it("não somem sozinhos e saem só ao dispensar", () => {
    render(<Alertas />);
    act(() => avisarErro(new TypeError("Failed to fetch")));
    expect(screen.getByRole("alert")).toHaveTextContent("O que fazer:");
    act(() => avisarErro(new TypeError("Failed to fetch")));
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Dispensar alerta" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("Estados e microcopy", () => {
  it("vazio traz ação e erro traz causa e recuperação", () => {
    render(<><EstadoVazio mensagem="Nada" acao={<button>Abrir entrega</button>} /><EstadoErro titulo="Falhou" erro="Failed to fetch" /></>);
    expect(screen.getByRole("button", { name: "Abrir entrega" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Causa:");
  });
  it("passos usam os termos padronizados", () => {
    expect(PASSOS).toContain("Arquivos (DE)");
    expect(PASSOS).toContain("Configuração (DE × PARA)");
    expect(PASSOS).toContain("Aprovar e salvar");
    expect(PASSOS).toContain("Baixar cópia do layout");
  });
  it("glossário tem os 10 termos", () => {
    expect(Object.keys(GLOSSARIO)).toEqual(["DE", "PARA", "Extração", "Frente", "TUC", "ODI", "NG/CA", "Natureza", "Premissa", "Gabarito"]);
  });
});
