import { AlertTriangle, Building2, Home, Loader2, ShieldAlert, Users } from 'lucide-react'
import type { Situacao } from './api'
import { TIPO_EQ, dec, num } from './api'

function Kpi({ icone, rotulo, valor, detalhe, destaque }: { icone: React.ReactNode; rotulo: string; valor: string; detalhe?: string; destaque?: boolean }) {
  return (
    <div className={`rounded-xl border p-3 ${destaque ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-white'}`}>
      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
        {icone} {rotulo}
      </div>
      <div className={`text-2xl font-extrabold tabular-nums ${destaque ? 'text-red-700' : 'text-slate-900'}`}>{valor}</div>
      {detalhe && <div className="text-xs text-slate-500">{detalhe}</div>}
    </div>
  )
}

export default function Sala({ situacao, carregando }: { situacao: Situacao | null; carregando: boolean }) {
  if (!situacao) {
    return (
      <div className="flex items-center gap-2 p-4 text-slate-600">
        <Loader2 className="animate-spin" size={18} /> Calculando cenário…
      </div>
    )
  }
  const s = situacao
  const maxMicro = Math.max(1, ...s.por_microrregiao.map((m) => m.domicilios))

  return (
    <div className={`flex h-full flex-col gap-4 overflow-y-auto p-4 [&>*]:shrink-0 ${carregando ? 'opacity-60' : ''}`}>
      <div>
        <h2 className="text-lg font-bold text-escudo">Sala de Situação</h2>
        <p className="text-sm text-slate-600">{s.cenario.descricao}. Os números se atualizam ao mudar o cenário.</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Kpi icone={<Home size={14} />} rotulo="Domicílios atingidos" valor={num(s.domicilios_atingidos)} detalhe={`${num(s.domicilios_criticos)} com mais de 50 cm de água`} destaque />
        <Kpi icone={<Users size={14} />} rotulo="Pessoas atingidas (est.)" valor={num(s.pessoas_estimadas)} detalhe={`${num(s.pessoas_em_abrigo_publico)} devem buscar abrigo público`} />
        <Kpi
          icone={<ShieldAlert size={14} />}
          rotulo="Protegidos só pelo dique"
          valor={s.cenario.dique_falha ? '—' : num(s.domicilios_que_dependem_do_dique)}
          detalhe={s.cenario.dique_falha ? 'Cenário já considera a falha' : 'Abaixo do nível, atrás do dique'}
        />
        <Kpi
          icone={<Building2 size={14} />}
          rotulo="Pessoas sem vaga em abrigo"
          valor={num(s.pessoas_sem_vaga)}
          detalhe={`${s.abrigos_superlotados} abrigo(s) acima da capacidade`}
          destaque={s.pessoas_sem_vaga > 0}
        />
      </div>

      {s.equipamentos_atingidos.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-white p-3">
          <h3 className="mb-2 flex items-center gap-1.5 font-semibold text-red-800">
            <AlertTriangle size={16} /> {s.equipamentos_atingidos.length} equipamento(s) a evacuar ou proteger
          </h3>
          <ul className="space-y-1 text-sm">
            {s.equipamentos_atingidos
              .sort((a, b) => b.lamina_estimada_m - a.lamina_estimada_m)
              .map((e) => (
                <li key={e.id} className="flex justify-between gap-2">
                  <span>
                    <b>{e.nome}</b> <span className="text-slate-500">· {TIPO_EQ[e.tipo]}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-red-700">{dec(e.lamina_estimada_m)} m</span>
                </li>
              ))}
          </ul>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <h3 className="mb-2 font-semibold">Onde estão os domicílios atingidos</h3>
        <ul className="space-y-1.5">
          {s.por_microrregiao.slice(0, 10).map((m) => (
            <li key={m.codigo + m.nome} className="text-sm">
              <div className="flex justify-between">
                <span>{m.nome}</span>
                <span className="tabular-nums text-slate-600">{num(m.domicilios)}</span>
              </div>
              <div className="h-1.5 rounded bg-slate-100">
                <div className="h-1.5 rounded bg-sky-700" style={{ width: `${(100 * m.domicilios) / maxMicro}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <h3 className="mb-1 font-semibold">Abrigos: demanda × capacidade</h3>
        <p className="mb-2 text-xs text-slate-500">
          Cada domicílio vai para o abrigo seguro mais próximo com vaga. Verde até 80%, laranja até 100%, vermelho acima da capacidade.
        </p>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-500">
            <tr>
              <th className="font-medium">Abrigo</th>
              <th className="text-right font-medium">Pessoas</th>
              <th className="text-right font-medium">Cap.</th>
              <th className="w-20 font-medium" />
            </tr>
          </thead>
          <tbody>
            {s.abrigos.slice(0, 15).map((a) => {
              const o = a.ocupacao ?? 0
              const cor = o > 1 ? 'bg-red-600' : o > 0.8 ? 'bg-amber-500' : 'bg-emerald-600'
              return (
                <tr key={a.id} className="border-t border-slate-100">
                  <td className="py-1 pr-2 leading-tight">{a.nome}</td>
                  <td className="text-right tabular-nums">{num(a.pessoas_estimadas)}</td>
                  <td className="text-right tabular-nums text-slate-500">{a.capacidade_estimada ? num(a.capacidade_estimada) : '—'}</td>
                  <td className="pl-2">
                    <div className="h-2 rounded bg-slate-100">
                      <div className={`h-2 rounded ${cor}`} style={{ width: `${Math.min(100, o * 100)}%` }} />
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <details className="text-xs text-slate-500">
        <summary className="cursor-pointer font-medium">Premissas do cálculo</summary>
        <ul className="mt-1 list-disc space-y-0.5 pl-4">
          <li>{String(s.premissas.modelo)}</li>
          <li>{String(s.premissas.moradores_por_domicilio).replace('.', ',')} moradores por domicílio (estimativa).</li>
          <li>
            {Math.round(Number(s.premissas.taxa_abrigo_publico) * 100)}% dos atingidos buscam abrigo público (em 2024: cerca de 683 em abrigos para 2 mil fora de casa).
          </li>
          <li>Capacidade do abrigo: metade das vagas escolares; {String(s.premissas.capacidade_padrao_sem_cadastro)} pessoas quando a escola não informa vagas.</li>
          <li>{String(s.premissas.alocacao)}</li>
        </ul>
      </details>
    </div>
  )
}
