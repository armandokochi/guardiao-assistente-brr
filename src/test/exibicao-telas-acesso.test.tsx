import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({ caminho: "/analise", ocultas: ["/analise"] }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...props }: { to: string; children: React.ReactNode }) => <a href={to} {...props}>{children}</a>,
  useHydrated: () => true,
  useRouterState: () => ({ caminho: estado.caminho, secao: undefined }),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: { ocultas: estado.ocultas } }) }));
vi.mock("@/lib/exibicao-telas.functions", () => ({ lerExibicaoTelas: vi.fn() }));
import { PortaoTelaOculta } from "@/components/ExibicaoTelas";

afterEach(cleanup);
describe("Acesso à exibição somente em Entregas", () => {
  it("outra tela oculta direciona a Entregas, não à configuração", () => {
    estado.caminho = "/analise"; estado.ocultas = ["/analise"];
    render(<PortaoTelaOculta><p>Conteúdo</p></PortaoTelaOculta>);
    expect(screen.getByRole("link", { name: "Abrir Entregas Aneel" }).getAttribute("href")).toBe("/entregas");
    expect(screen.queryByRole("link", { name: "Exibição de telas" })).toBeNull();
  });
  it("Entregas oculta mantém o botão para recuperar a configuração", () => {
    estado.caminho = "/entregas"; estado.ocultas = ["/entregas"];
    render(<PortaoTelaOculta><p>Conteúdo</p></PortaoTelaOculta>);
    expect(screen.getByRole("link", { name: "Exibição de telas" }).getAttribute("href")).toBe("/exibicao-telas");
    expect(screen.getByRole("heading", { name: "Esta tela está oculta" })).toBeTruthy();
  });
});