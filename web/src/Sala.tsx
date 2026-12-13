import { AlertTriangle, Bot, Building2, Copy, Gauge, Home, Loader2, ShieldAlert, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Boletim, Cenario, Hoje, Situacao } from './api'
import { TIPO_EQ, api, dec, num } from './api'
import type { Preset } from './Morador'
import { CartaoIA } from './Morador'
import PainelHoje from './PainelHoje'

function Kpi({ icone, rotulo, valor, detalhe, destaque }: { icone: React.ReactNode; rotulo: string; valor: string; detalhe?: string; destaque?: boolean }) {
  return (
    <div className={`rounded-2xl border p-3 ${destaque ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-white'}`}>
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
        {icone} {rotulo}
      </div>
      <div className={`mt-0.5 text-2xl font-extrabold tabular-nums ${destaque ? 'text-red-700' : 'text-slate-900'}`}>{valor}</div>
      {detalhe && <div className="text-xs text-slate-500">{detalhe}</div>}
    </div>
  )
}

function Secao({ titulo, children, aberta = false }: { titulo: string; children: React.ReactNode; aberta?: boolean }) {
  return (
    <details open={aberta} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <summary className="cursor-pointer text-base font-bold">{titulo}</summary>
      <div className="mt-3">{children}</div>
    </details>
  )
}

export default function Sala({
  situacao,
  carregando,
  cenario,
  onCenario,
  presets,
  hoje,
  onNivelRegistrado,
}: {
  presets: Preset[]
  hoje: Hoje | null
  onNivelRegistrado: () => void
  situacao: Situacao | null
  carregando: boolean
  cenario: Cenario
  onCenario: (c: Cenario) => void
}) {
  const [nivel, setNivel] = useState(cenario.nivel_m)
  const [leitura, setLeitura] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [boletim, setBoletim] = useState<Boletim | null>(null)
  const [gerando, setGerando] = useState(false)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => setNivel(cenario.nivel_m), [cenario.nivel_m])
  useEffect(() => setBoletim(null), [cenario.nivel_m, cenario.dique_falha])
  const registrar = () => {
    const v = Number(leitura.replace(',', '.'))
    if (!Number.isFinite(v)) return
    setSalvando(true)
    api
      .registrarNivel(v)
      .then(() => {
        setLeitura('')
        onNivelRegistrado()
      })
      .finally(() => setSalvando(false))
  }

  const gerarBoletim = () => {
    setGerando(true)
    api
      .boletim(cenario)
      .then(setBoletim)
      .catch(() => setBoletim(null))
      .finally(() => setGerando(false))
  }

  const s = situacao
  const maxMicro = s ? Math.max(1, ...s.por_microrregiao.map((m) => m.domicilios)) : 1

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 md:p-5 [&>*]:shrink-0">
      <div>
        <h2 className="text-2xl font-extrabold text-slate-900">Sala de Situação</h2>
        <p className="text-slate-600">Simule a cheia e veja o impacto antes que ela aconteça.</p>
      </div>

      <PainelHoje hoje={hoje} compacto />

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 font-bold">
          <Gauge size={18} /> Registrar a leitura de hoje
        </div>
        <p className="mt-1 text-sm text-slate-600">Nível do Canal São Gonçalo lido na régua. Vira o cenário "Hoje" para toda a população.</p>
        <div className="mt-2 flex gap-2">
          <input
            value={leitura}
            onChange={(e) => setLeitura(e.target.value)}
            inputMode="decimal"
            placeholder="ex.: 1,20"
            className="w-28 rounded-xl border-2 border-slate-300 px-3 py-2 outline-none focus:border-escudo"
            aria-label="Nível do canal em metros"
          />
          <span className="self-center text-slate-500">m</span>
          <button
            onClick={registrar}
            disabled={salvando || !leitura}
            className="ml-auto rounded-xl bg-escudo px-4 py-2 font-semibold text-white disabled:opacity-40"
          >
            {salvando ? 'Salvando…' : 'Registrar'}
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-2 font-bold">Escolha o cenário</div>
        <div className="grid gap-2">
          {presets.map((p) => {
            const ativo = p.c.nivel_m === cenario.nivel_m && p.c.dique_falha === cenario.dique_falha
            return (
              <button
                key={p.id}
                onClick={() => onCenario(p.c)}
                className={`flex items-center justify-between rounded-xl border-2 px-3 py-2 text-left ${
                  ativo ? (p.c.dique_falha ? 'border-red-600 bg-red-50' : 'border-escudo bg-sky-50') : 'border-slate-200 hover:border-slate-400'
                }`}
              >
                <span className="font-semibold">{p.rotulo}</span>
                <span className="text-sm text-slate-500">{p.detalhe}</span>
              </button>
            )
          })}
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold text-slate-600">Ajuste fino</summary>
          <label className="mt-2 flex items-center gap-2">
            <span className="whitespace-nowrap">Nível do canal</span>
            <input
              type="range"
              min={1}
              max={4}
              step={0.05}
              value={nivel}
              onChange={(e) => setNivel(Number(e.target.value))}
              onPointerUp={() => onCenario({ ...cenario, nivel_m: nivel })}
              onKeyUp={() => onCenario({ ...cenario, nivel_m: nivel })}
              className="flex-1 accent-sky-700"
            />
            <b className="w-14 tabular-nums">{dec(nivel)} m</b>
          </label>
          <label className="mt-2 flex items-center gap-2">
            <input type="checkbox" checked={cenario.dique_falha} onChange={(e) => onCenario({ ...cenario, dique_falha: e.target.checked })} />
            Considerar falha no dique
          </label>
        </details>
      </div>

      {!s ? (
        <div className="flex items-center gap-2 text-slate-600">
          <Loader2 className="animate-spin" size={18} /> Calculando o cenário…
        </div>
      ) : (
        <div className={`flex flex-col gap-4 [&>*]:shrink-0 ${carregando ? 'opacity-50' : ''}`}>
          <div className={`rounded-2xl p-5 text-white shadow-lg ${s.cenario.dique_falha ? 'bg-gradient-to-br from-red-600 to-red-800' : 'bg-gradient-to-br from-escudo to-sky-800'}`}>
            <div className="text-sm opacity-90">{s.cenario.descricao}</div>
            <div className="mt-1 text-4xl font-extrabold tabular-nums">{num(s.domicilios_atingidos)} casas</div>
            <div className="text-lg">
              atingidas · cerca de <b>{num(s.pessoas_estimadas)}</b> pessoas
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Kpi icone={<Home size={14} />} rotulo="Com mais de 50 cm de água" valor={num(s.domicilios_criticos)} destaque />
            <Kpi icone={<Users size={14} />} rotulo="Vão precisar de abrigo" valor={num(s.pessoas_em_abrigo_publico)} detalhe="pessoas (estimativa)" />
            <Kpi
              icone={<Building2 size={14} />}
              rotulo="Sem vaga em abrigo"
              valor={num(s.pessoas_sem_vaga)}
              detalhe={`${s.abrigos_superlotados} abrigo(s) lotados`}
              destaque={s.pessoas_sem_vaga > 0}
            />
            <Kpi
              icone={<ShieldAlert size={14} />}
              rotulo="Protegidas só pelo dique"
              valor={s.cenario.dique_falha ? '—' : num(s.domicilios_que_dependem_do_dique)}
              detalhe={s.cenario.dique_falha ? 'o dique já falhou neste cenário' : 'casas'}
            />
          </div>

          {boletim || gerando ? (
            <CartaoIA titulo="Boletim do cenário" pensando={gerando} fonte={boletim?.fonte} texto={boletim?.resumo}>
              {boletim && (
                <>
                  <div className="mt-3 font-semibold text-violet-900">Prioridades para as próximas 48 horas</div>
                  <ol className="mt-1 list-decimal space-y-1 pl-5 text-slate-800">
                    {boletim.prioridades.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ol>
                  <div className="mt-3 font-semibold text-violet-900">SMS sugerido para a população</div>
                  <div className="mt-1 flex items-start gap-2 rounded-xl bg-white p-3 text-sm ring-1 ring-violet-200">
                    <span className="flex-1">{boletim.sms}</span>
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(boletim.sms)
                        setCopiado(true)
                        window.setTimeout(() => setCopiado(false), 1500)
                      }}
                      className="flex items-center gap-1 rounded-md bg-violet-100 px-2 py-1 text-xs font-semibold text-violet-800"
                    >
                      <Copy size={12} /> {copiado ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                </>
              )}
            </CartaoIA>
          ) : (
            <button
              onClick={gerarBoletim}
              className="flex items-center justify-center gap-2 rounded-2xl bg-violet-600 px-4 py-4 text-lg font-bold text-white shadow-lg hover:bg-violet-700"
            >
              <Bot size={22} /> Gerar boletim com IA
            </button>
          )}

          {s.equipamentos_atingidos.length > 0 && (
            <Secao titulo={`${s.equipamentos_atingidos.length} UBS e escolas a evacuar`} aberta>
              <ul className="space-y-1.5 text-sm">
                {[...s.equipamentos_atingidos]
                  .sort((a, b) => b.lamina_estimada_m - a.lamina_estimada_m)
                  .slice(0, 8)
                  .map((e) => (
                    <li key={e.id} className="flex justify-between gap-2">
                      <span className="flex items-start gap-1.5">
                        <AlertTriangle size={14} className="mt-0.5 shrink-0 text-red-600" />
                        <span>
                          <b>{e.nome}</b> <span className="text-slate-500">· {TIPO_EQ[e.tipo]}</span>
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-red-700">{dec(e.lamina_estimada_m, 1)} m</span>
                    </li>
                  ))}
              </ul>
            </Secao>
          )}

          <Secao titulo="Bairros mais atingidos">
            <ul className="space-y-1.5">
              {s.por_microrregiao.slice(0, 8).map((m) => (
                <li key={m.codigo + m.nome} className="text-sm">
                  <div className="flex justify-between">
                    <span>{m.nome}</span>
                    <span className="tabular-nums text-slate-600">{num(m.domicilios)} casas</span>
                  </div>
                  <div className="h-2 rounded bg-slate-100">
                    <div className="h-2 rounded bg-sky-700" style={{ width: `${(100 * m.domicilios) / maxMicro}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Secao>

          <Secao titulo="Abrigos: quantas pessoas cada um recebe">
            <p className="mb-2 text-xs text-slate-500">Cada família vai para o abrigo seguro mais próximo que ainda tem vaga. No mapa: verde tem folga, laranja está quase cheio e vermelho está lotado.</p>
            <ul className="space-y-2 text-sm">
              {s.abrigos.slice(0, 10).map((a) => {
                const o = a.ocupacao ?? 0
                const cor = o > 1 ? 'bg-red-600' : o > 0.8 ? 'bg-amber-500' : 'bg-emerald-600'
                return (
                  <li key={a.id}>
                    <div className="flex justify-between gap-2">
                      <span className="leading-tight">{a.nome}</span>
                      <span className="shrink-0 tabular-nums text-slate-600">
                        {num(a.pessoas_estimadas)} / {a.capacidade_estimada ? num(a.capacidade_estimada) : '?'}
                      </span>
                    </div>
                    <div className="mt-0.5 h-2 rounded bg-slate-100">
                      <div className={`h-2 rounded ${cor}`} style={{ width: `${Math.min(100, o * 100)}%` }} />
                    </div>
                  </li>
                )
              })}
            </ul>
          </Secao>

          <p className="text-xs text-slate-500">
            Estimativas: {String(s.premissas.moradores_por_domicilio).replace('.', ',')} moradores por casa; {Math.round(Number(s.premissas.taxa_abrigo_publico) * 100)}% buscam
            abrigo público (proporção de 2024); capacidade do abrigo = metade das vagas escolares.
          </p>
        </div>
      )}
    </div>
  )
}
