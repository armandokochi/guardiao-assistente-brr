import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { LayoutDashboard, FileSearch, Wand2, FileSpreadsheet, Workflow, PackageCheck, ListChecks, MessagesSquare, ShieldAlert, ShieldCheck, PanelLeftClose, Building2, LibraryBig, PanelLeftOpen, Menu, X, UserRound, Settings2 } from "lucide-react";

import appCss from "../styles.css?url";
import "../styles.css";
import cssEmbutido from "../styles.css?inline";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { $getSessionUser } from "../lib/session";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página não encontrada</h2>
        <div className="mt-6">
          <Link to="/" className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
            Voltar ao painel
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold text-foreground">Esta página não carregou</h1>
        <p className="mt-2 text-sm text-muted-foreground">Ocorreu um erro. Tente novamente.</p>
        <Button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className="mt-6 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Tentar novamente
        </Button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Guardião Auxiliar BRR" },
      { name: "description", content: "Rotinas de apoio com IA para o Guardião Informações BRR." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" },
    ],
  }),
  loader: () => $getSessionUser(),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
        {/* Aparência embutida: não depende de baixar arquivo separado nem some após o carregamento. */}
        <style id="estilo-embutido" dangerouslySetInnerHTML={{ __html: cssEmbutido }} />
      </head>
      <body className="font-sans">
        {children}
        <Scripts />
      </body>
    </html>
  );
}

const MENU = [
  { to: "/", label: "Painel", icon: LayoutDashboard },
  { to: "/analise", label: "Análise de planilhas", icon: FileSearch },
  { to: "/formatacao", label: "Formatação Aneel", icon: Wand2 },
  { to: "/entregas", label: "Entregas Aneel", icon: PackageCheck },
  { to: "/regras", label: "Regras de negócio", icon: ListChecks },
  { to: "/distribuidoras", label: "Distribuidoras", icon: Building2 },
  { to: "/configuracao-administrativa", label: "Configuração administrativa", icon: Settings2 },
  { to: "/layout-aneel", label: "Layout Aneel", icon: FileSpreadsheet },
  { to: "/processamentos", label: "Processamentos", icon: Workflow },
  { to: "/comparar-gabarito", label: "Comparar com gabarito", icon: FileSearch },
  { to: "/documentos-padrao", label: "Documentos padrão", icon: Settings2 },
  { to: "/documentos", label: "Documentos contábeis", icon: LibraryBig },
  { to: "/assistente", label: "Assistente", icon: MessagesSquare },
  { to: "/relatorios", label: "Risco de glosa", icon: ShieldAlert },
] as const;

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const user = Route.useLoaderData();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <QueryClientProvider client={queryClient}>
      {!user ? (
        <div className="flex min-h-screen items-center justify-center bg-background px-4">
          <div className="max-w-md text-center">
            <ShieldCheck className="mx-auto h-10 w-10 text-primary" />
            <h1 className="mt-4 font-display text-xl font-semibold text-foreground">Acesso restrito</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              O Guardião Auxiliar BRR é exclusivo da equipe interna. Entre na sua conta Lovable da empresa e recarregue a página.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex min-h-screen bg-background">
          {mobileOpen && <div className="fixed inset-0 z-30 bg-foreground/20 md:hidden" onClick={() => setMobileOpen(false)} />}
          <aside className={`fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width,transform] md:sticky md:top-0 md:h-screen md:translate-x-0 ${collapsed ? "md:w-[72px]" : "md:w-[232px]"} ${mobileOpen ? "translate-x-0" : "-translate-x-full"} w-[232px]`}>
            <div className="flex h-12 items-center justify-end px-3">
              <Button variant="ghost" size="icon" className="hidden md:inline-flex" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expandir menu" : "Recolher menu"} title={collapsed ? "Expandir menu" : "Recolher menu"}>
                {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
              </Button>
              <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMobileOpen(false)} aria-label="Fechar menu"><X /></Button>
            </div>
            <div className="flex items-center gap-3 border-b border-sidebar-border px-4 pb-5 pt-1">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><ShieldCheck className="h-6 w-6" /></div>
              <div className={collapsed ? "md:hidden" : ""}>
                <p className="text-sm font-semibold text-foreground">Guardião Auxiliar</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">Informações BRR</p>
              </div>
            </div>
            <nav aria-label="Menu principal" className="flex-1 space-y-1 overflow-y-auto p-2">
              {MENU.map((m, index) => (
                <div key={m.to}>
                  {(index === 1 || index === 3) && <p className={`px-3 pb-2 pt-6 text-[10px] font-semibold uppercase text-muted-foreground ${collapsed ? "md:hidden" : ""}`}>{index === 1 ? "Rotinas de apoio" : "Cadastros e consultas"}</p>}
                  <Link to={m.to} onClick={() => setMobileOpen(false)} title={m.label} activeOptions={{ exact: m.to === "/" }} className={`flex min-h-10 items-center gap-3 rounded-md px-3 py-2.5 text-xs font-medium transition-colors hover:bg-sidebar-accent ${collapsed ? "md:justify-center md:px-0" : ""}`} activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground" }}>
                    <m.icon className="h-4 w-4 shrink-0" />
                    <span className={collapsed ? "md:hidden" : ""}>{m.label}</span>
                  </Link>
                </div>
              ))}
            </nav>
            <div className={`border-t border-sidebar-border px-5 py-5 text-[11px] text-muted-foreground ${collapsed ? "md:hidden" : ""}`}>Contabilidade Patrimonial <span className="mt-1 block">Guardião Auxiliar BRR · Piloto</span></div>
          </aside>
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex h-[54px] shrink-0 items-center justify-between border-b border-border bg-card px-4 md:justify-end md:px-6">
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="Abrir menu" onClick={() => setMobileOpen(true)}><Menu /></Button>
              <div className="flex min-w-0 items-center gap-2.5 text-xs text-foreground"><UserRound className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="max-w-64 truncate">{user.displayName ?? user.email}</span></div>
            </header>
            <main className="min-w-0 flex-1 px-4 py-7 sm:px-6 md:px-6 md:py-8"><Outlet /></main>
          </div>
        </div>
      )}
      <Toaster />
    </QueryClientProvider>
  );
}
