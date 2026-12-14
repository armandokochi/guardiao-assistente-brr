import type { ConferenciaRgo as Conf } from "@/lib/rgo-roa";

const n = (v: number) => v.toLocaleString("pt-BR");

/** Conferência informativa do movimento contra a relação geral de obras (RGO). */
export function ConferenciaRgo({ conf }: { conf: Conf }) {
  return (
    <section aria-label="Conferência com a relação geral de obras" className="mt-3 rounded-md border border-border p-3 text-xs">
      <p className="font-medium">Relação geral de obras (opcional) · {conf.arquivoRgo}</p>
      {conf.semColunas.length ? <p className="mt-1 text-destructive">Conferência não executada: faltam as colunas {conf.semColunas.join(", ")}.</p> : <>
        <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div><dt className="text-muted-foreground">Obras no movimento</dt><dd className="font-semibold">{n(conf.obrasMovimento)}</dd></div>
          <div><dt className="text-muted-foreground">Encontradas na RGO</dt><dd className="font-semibold">{n(conf.encontradas)}</dd></div>
          <div><dt className="text-muted-foreground">Não encontradas</dt><dd className="font-semibold">{n(conf.naoEncontradas)}</dd></div>
          <div><dt className="text-muted-foreground">Divergências</dt><dd className="font-semibold">codcps {n(conf.divergencias.codcps)} · codas {n(conf.divergencias.codas)}</dd></div>
        </dl>
        <p className="mt-2 text-muted-foreground">Ligação por codreg_ano + codobra. CD_ODI usa o codcps da RGO quando a obra existe; {conf.naoEncontradas > 0 ? `${n(conf.naoEncontradas)} obra(s) sem RGO usam o codcps do movimento (aviso informativo, não bloqueia).` : "todas as obras foram encontradas."}</p>
        {conf.duplicadasRgo > 0 && <p className="mt-1 text-destructive">{n(conf.duplicadasRgo)} chave(s) repetida(s) na RGO: vale a primeira ocorrência.</p>}
        {conf.amostra.length > 0 && <>
          <p className="mt-2 text-destructive">Divergências: o valor do movimento foi mantido. Nada é substituído sem decisão explícita.</p>
          <table className="mt-1 w-full"><thead><tr className="text-left"><th>Obra</th><th>Coluna</th><th>Movimento</th><th>RGO</th></tr></thead>
            <tbody>{conf.amostra.map((d) => <tr key={`${d.chave}-${d.coluna}`}><td>{d.chave}</td><td>{d.coluna}</td><td>{d.movimento || "(vazio)"}</td><td>{d.rgo || "(vazio)"}</td></tr>)}</tbody></table>
        </>}
      </>}
    </section>
  );
}
