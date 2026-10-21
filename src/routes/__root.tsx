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
import { useEffect, type ReactNode } from "react";
import { LayoutDashboard, FileSearch, Wand2, ListChecks, MessagesSquare, ShieldAlert, ShieldCheck } from "lucide-react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { $getSessionUser } from "../lib/session";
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
        <button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className="mt-6 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Tentar novamente
        </button>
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
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Serif:wght@500;600&display=swap" },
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
  { to: "/regras", label: "Regras de negócio", icon: ListChecks },
  { to: "/assistente", label: "Assistente", icon: MessagesSquare },
  { to: "/relatorios", label: "Risco de glosa", icon: ShieldAlert },
] as const;

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const user = Route.useLoaderData();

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
          <aside className="flex w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground">
            <div className="flex items-center gap-2 border-b border-sidebar-border px-5 py-5">
              <ShieldCheck className="h-6 w-6 text-sidebar-primary" />
              <div>
                <p className="font-display text-base font-semibold leading-tight text-sidebar-accent-foreground">Guardião Auxiliar</p>
                <p className="text-xs text-sidebar-foreground/70">Informações BRR</p>
              </div>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {MENU.map((m) => (
                <Link
                  key={m.to}
                  to={m.to}
                  activeOptions={{ exact: m.to === "/" }}
                  className="flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors hover:bg-sidebar-accent"
                  activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground font-medium" }}
                >
                  <m.icon className="h-4 w-4" />
                  {m.label}
                </Link>
              ))}
            </nav>
            <div className="border-t border-sidebar-border px-5 py-4 text-xs text-sidebar-foreground/70">{user.displayName ?? user.email}</div>
          </aside>
          <main className="flex-1 overflow-x-hidden p-8">
            <Outlet />
          </main>
        </div>
      )}
      <Toaster />
    </QueryClientProvider>
  );
}
