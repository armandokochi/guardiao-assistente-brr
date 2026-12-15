import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ROTULOS_PAPEL, type AplicacaoPerfil, type Perfil, type Reconhecimento } from "@/lib/perfis";
import { descreverRegra } from "@/lib/regras-campo";

/** Cartão exibido após a leitura quando os arquivos combinam com um perfil aprovado. Nada é aplicado sem clique. */
export function CartaoPerfilReconhecido({ perfil, reconhecimento, previa, onAplicar, desabilitado }: { perfil: Perfil; reconhecimento: Reconhecimento; previa: AplicacaoPerfil; onAplicar: () => void; desabilitado?: boolean }) {
  const [detalhes, setDetalhes] = useState(false);
  const arquivos = reconhecimento.arquivos.filter((a) => a.arquivo);
  const baseNome = reconhecimento.arquivos.find((a) => a.papel === "base")?.arquivo?.replace(/\.[^.]+$/, "") ?? "—";
  const titulo = reconhecimento.reconhecido ? "Padrão reconhecido" : "Padrão reconhecido parcialmente";
  return (
    <Card role="region" aria-label={`${titulo}: ${perfil.nome}`} className="my-3 border-primary/40 p-4">
      <h3 className="text-sm font-semibold text-primary">{titulo}: {perfil.nome} v{perfil.versao} — {arquivos.length} arquivos, base {baseNome}, {previa.configurados} de {previa.total} campos</h3>
      <p className="mt-1 text-xs text-muted-foreground">Aplicar preenche base, ligações, filtros e regras. Os campos ficam como "Proposta do perfil" para a revisão final na Prévia e na aprovação; nada é marcado como revisado. Se completo, você continua direto à Prévia.</p>
      {previa.faltas.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs text-warning" aria-label="O que falta">{previa.faltas.slice(0, 20).map((f) => <li key={f}>{f}</li>)}{previa.faltas.length > 20 && <li>… e mais {previa.faltas.length - 20}</li>}</ul>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={onAplicar} disabled={desabilitado}>Aplicar e continuar</Button>
        <Button size="sm" variant="outline" aria-expanded={detalhes} onClick={() => setDetalhes(!detalhes)}>Ver detalhes</Button>
      </div>
      {detalhes && <div className="mt-3 space-y-3 text-xs">
        <p className="text-muted-foreground">Versão {perfil.versao} · {perfil.atualizadoPor} · {new Date(perfil.updatedAt).toLocaleString("pt-BR")} · {perfil.motivo}</p>
        <table className="w-full"><thead><tr className="text-left"><th>Papel</th><th>Padrão</th><th>Arquivo lido</th><th>Situação</th></tr></thead><tbody>{reconhecimento.arquivos.map((a) => <tr key={a.chave} className="border-t border-border"><td>{ROTULOS_PAPEL[a.papel]}</td><td>{a.padraoNome}</td><td>{a.arquivo ?? "—"}</td><td>{a.vazio ? "Vazio" : a.faltam.length ? `Faltam: ${a.faltam.join(", ")}` : a.fonte ? "Reconhecido" : a.obrigatorio ? "Ausente" : "Não enviado (opcional)"}</td></tr>)}</tbody></table>
        <p>Filtros: {(perfil.definicao.juncao.filtros ?? []).map((f) => `${f.acao === "excluir" ? "excluir" : "manter"} ${f.coluna} ${f.operador} ${f.valor ?? ""}`).join("; ") || "nenhum"} · Ligações: {perfil.definicao.juncao.ligacoes.map((l) => `${l.fonte} (${l.chaveBase} → ${l.chaveFonte})`).join("; ")}</p>
        <ul className="space-y-1">{perfil.definicao.campos.map((c) => <li key={c.codigo}><span className="font-medium">{c.codigo}</span> · {c.regra ? descreverRegra(c.regra) : c.origem ? `${c.origem.fonte} › ${c.origem.coluna}` : "—"}</li>)}</ul>
      </div>}
    </Card>
  );
}
