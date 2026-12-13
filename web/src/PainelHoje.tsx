import { CloudRain, Eye, Gauge, ShieldCheck, Siren, Waves } from 'lucide-react'
import type { ClasseVazao, Hoje } from './api'
import { dec, num, situacaoCanal } from './api'

const ESTADO = {
  NORMAL: { rotulo: 'Normal', cor: 'bg-emerald-600', claro: 'bg-emerald-50 text-emerald-900', icone: <ShieldCheck size={22} /> },
  OBSERVACAO: { rotulo: 'Em observação', cor: 'bg-amber-500', claro: 'bg-amber-50 text-amber-900', icone: <Eye size={22} /> },
  ALERTA: { rotulo: 'Alerta', cor: 'bg-red-600', claro: 'bg-red-50 text-red-900', icone: <Siren size={22} /> },
}

const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const hojeISO = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
const nomeDia = (iso: string) => {
  const h = hojeISO()
  if (iso === h) return 'Hoje'
  const amanha = new Date(`${h}T12:00:00`)
  amanha.setDate(amanha.getDate() + 1)
  if (iso === amanha.toLocaleDateString('sv-SE')) return 'Amanhã'
  return SEMANA[new Date(`${iso}T12:00:00`).getDay()]
}
const intensidade = (mm: number) =>
  mm >= 50 ? { t: 'muito forte', c: 'bg-red-600' } : mm >= 25 ? { t: 'forte', c: 'bg-amber-500' } : mm >= 5 ? { t: 'moderada', c: 'bg-sky-500' } : mm >= 1 ? { t: 'fraca', c: 'bg-sky-300' } : { t: 'sem chuva', c: 'bg-slate-300' }

/** Chuva prevista dia a dia (Open-Meteo), com a chance de chover. */
function ChuvaDias({ dias }: { dias: Hoje['chuva_dias'] }) {
  const max = Math.max(30, ...dias.map((d) => d.mm ?? 0))
  return (
    <div className="mt-2 grid grid-cols-7 gap-1 text-center">
      {dias.map((d) => {
        const mm = d.mm ?? 0
        return (
          <div key={d.data} className="flex flex-col items-center">
            <div className="text-[11px] font-bold tabular-nums text-slate-700">{Math.round(mm)}</div>
            <div className="flex h-14 w-full items-end justify-center">
              <div className={`w-4/5 rounded-t ${intensidade(mm).c}`} style={{ height: `${Math.max(3, (mm / max) * 100)}%` }} />
            </div>
            <div className={`mt-0.5 text-[11px] ${nomeDia(d.data) === 'Hoje' ? 'font-bold text-slate-900' : 'text-slate-500'}`}>{nomeDia(d.data)}</div>
            <div className="text-[10px] text-slate-400">{dataCurta(d.data)}</div>
            {d.prob_pct !== null && <div className="text-[10px] text-sky-700">{d.prob_pct}%</div>}
          </div>
        )
      })}
    </div>
  )
}

const COR_CLASSE: Record<ClasseVazao['rotulo'], string> = {
  normal: 'bg-emerald-600',
  'acima do normal': 'bg-sky-600',
  alta: 'bg-amber-500',
  'muito alta': 'bg-red-600',
}

/** Gráfico simples da vazão (passado + previsão) com a linha de vazão alta (só 5% dos dias passam dela). */
function Grafico({ v, com2024 }: { v: NonNullable<Hoje['vazao_guaiba']>; com2024?: boolean }) {
  const W = 300
  const H = 70
  const ref = v.referencia_p95_m3s
  const max = Math.max(ref ?? 0, com2024 ? v.pico_2024_m3s : 0, ...v.serie.map((x) => x.m3s)) * 1.1
  const hoje = new Date().toISOString().slice(0, 10)
  const x = (i: number) => (i / Math.max(1, v.serie.length - 1)) * W
  const y = (m: number) => H - (m / max) * H
  const pts = v.serie.map((p, i) => `${x(i).toFixed(1)},${y(p.m3s).toFixed(1)}`).join(' ')
  const iHoje = Math.max(0, v.serie.findIndex((p) => p.data >= hoje))
  return (
    <svg viewBox={`0 -12 ${W} ${H + 26}`} className="mt-2 w-full" role="img" aria-label="Vazão do Jacuí: últimos 7 dias e previsão de 15 dias">
      {com2024 && (
        <>
          <line x1={0} x2={W} y1={y(v.pico_2024_m3s)} y2={y(v.pico_2024_m3s)} stroke="#dc2626" strokeDasharray="4 3" strokeWidth={1.2} />
          <text x={4} y={y(v.pico_2024_m3s) - 3} fontSize={9} fill="#dc2626">
            pico da enchente de maio/2024 ({num(v.pico_2024_m3s)} m³/s)
          </text>
        </>
      )}
      {ref && (
        <>
          <line x1={0} x2={W} y1={y(ref)} y2={y(ref)} stroke="#d97706" strokeDasharray="4 3" strokeWidth={1.2} />
          <text x={4} y={y(ref) - 3} fontSize={9} fill="#b45309">
            vazão alta (só 5% dos dias)
          </text>
        </>
      )}
      <rect x={x(iHoje)} y={0} width={W - x(iHoje)} height={H} fill="#0369a1" opacity={0.06} />
      <polyline points={pts} fill="none" stroke="#0369a1" strokeWidth={2} />
      <line x1={x(iHoje)} x2={x(iHoje)} y1={0} y2={H} stroke="#334155" strokeWidth={1} />
      <text x={x(iHoje) + 3} y={H + 11} fontSize={9} fill="#334155">
        hoje
      </text>
      <text x={W} y={H + 11} textAnchor="end" fontSize={9} fill="#64748b">
        previsão →
      </text>
    </svg>
  )
}

export default function PainelHoje({ hoje, modo = 'morador', semCabecalho }: { hoje: Hoje | null; modo?: 'morador' | 'defesa'; semCabecalho?: boolean }) {
  const defesa = modo === 'defesa'
  if (!hoje) return null
  const e = ESTADO[hoje.vigilancia.estado]
  const v = hoje.vazao_guaiba
  const n = hoje.nivel_canal
  const forte = hoje.chuva_dias.reduce<Hoje['chuva_dias'][number] | null>((m, d) => ((d.mm ?? 0) >= 5 && (d.mm ?? 0) > (m?.mm ?? 0) ? d : m), null)
  const atualizado = hoje.chuva_atualizada_em
    ? new Date(hoje.chuva_atualizada_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : null

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm">
      {!semCabecalho && (
      <div className={`flex items-center gap-3 px-4 py-3 text-white ${e.cor}`}>
        {e.icone}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide opacity-90">
            Situação de hoje em Pelotas · {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })}
          </div>
          <div className="text-xl font-extrabold">{e.rotulo}</div>
        </div>
        {atualizado && <div className="ml-auto text-right text-xs opacity-90">dados atualizados<br />{atualizado}</div>}
      </div>
      )}
      <div className="p-4">
        {semCabecalho ? (
          <p className="font-semibold">Por que o dia está assim{atualizado ? <span className="font-normal text-slate-600"> · dados de {atualizado}</span> : ''}</p>
        ) : (
          <p className="font-medium">{hoje.vigilancia.texto}</p>
        )}
        {hoje.vigilancia.motivos.length > 0 && (
          <ul className="mt-1 list-disc pl-5 text-slate-700">
            {hoje.vigilancia.motivos.filter((m) => defesa || !m.startsWith('Rio Jacuí')).map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
        <div className={`mt-3 grid gap-3 ${defesa ? 'grid-cols-1' : 'md:grid-cols-2'}`}>
          {defesa && (
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Waves size={14} /> Água chegando à Lagoa dos Patos
            </div>
            {v ? (
              <>
                <div className="mt-1 text-sm">
                  Hoje: <b>{num(v.hoje_m3s)} m³/s</b> · previsão de subir até <b>{num(v.pico_previsto_m3s)} m³/s</b> em {dataCurta(v.data_pico)}
                </div>
                {v.classe_pico && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className={`rounded-full px-2 py-0.5 font-bold text-white ${COR_CLASSE[v.classe_pico.rotulo]}`}>vazão {v.classe_pico.rotulo}</span>
                    <span className="text-slate-500">maior que em {v.classe_pico.pct_dias}% dos dias dos últimos 10 anos</span>
                  </div>
                )}
                <div className="mt-2 text-xs text-slate-600">
                  Comparado à enchente de 2024: o pico previsto é <b>{v.pct_2024}%</b> do pico de maio/2024 ({num(v.pico_2024_m3s)} m³/s)
                </div>
                <div className="mt-1 h-2 rounded bg-slate-200">
                  <div
                    className={`h-2 rounded ${v.pct_2024 >= 60 ? 'bg-red-600' : v.pct_2024 >= 30 ? 'bg-amber-500' : 'bg-emerald-600'}`}
                    style={{ width: `${Math.min(100, v.pct_2024)}%` }}
                  />
                </div>
                <div className="mt-1 text-xs text-slate-500">rio Jacuí, principal entrada de água da Lagoa dos Patos · chega a Pelotas em 7 a 10 dias</div>
                <Grafico v={v} com2024 />
              </>
            ) : (
              <div className="mt-1 text-sm text-slate-500">Previsão indisponível agora.</div>
            )}
          </div>
          )}
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <CloudRain size={14} /> Chuva prevista em Pelotas
            </div>
            {forte ? (
              <div className="mt-1 text-sm">
                <b className="text-base">{nomeDia(forte.data)} ({dataCurta(forte.data)}): {Math.round(forte.mm ?? 0)} mm</b>
                <span className="text-slate-600">
                  {' '}· chuva {intensidade(forte.mm ?? 0).t}
                  {forte.prob_pct !== null ? `, ${forte.prob_pct}% de chance` : ''}
                </span>
              </div>
            ) : (
              <div className="mt-1 text-sm font-semibold">Sem chuva relevante prevista</div>
            )}
            {hoje.chuva_dias.length > 0 && <ChuvaDias dias={hoje.chuva_dias} />}
            <div className="mt-1 text-xs text-slate-500">
              Total em 7 dias: <b>{hoje.chuva_7d_mm !== null ? `${dec(hoje.chuva_7d_mm, 0)} mm` : '—'}</b>
              {hoje.dias_vento_sul ? ` · ${hoje.dias_vento_sul} dia(s) com vento sul` : ''}
            </div>
            {hoje.arroio_pelotas && (
              <div className="mt-2 border-t border-slate-200 pt-2 text-xs text-slate-600">
                <b>Arroio Pelotas:</b> vazão prevista de até {dec(hoje.arroio_pelotas.pico_previsto_m3s, 0)} m³/s em {dataCurta(hoje.arroio_pelotas.data_pico)}
                {hoje.arroio_pelotas.classe_pico && <> — <b>{hoje.arroio_pelotas.classe_pico.rotulo}</b> (comparado aos últimos 10 anos)</>}
              </div>
            )}
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Gauge size={14} /> Canais e arroios: risco estimado pela chuva prevista
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2 border-b border-slate-200 pb-1.5 text-sm">
              <span>
                <b>Canal São Gonçalo</b>
                <span className="block text-[11px] text-slate-500">cheia da Lagoa · régua da Defesa Civil</span>
              </span>
              {n ? (
                <span className="text-right">
                  <b className="text-lg">{dec(n.nivel_m)} m</b> <span className={`text-sm font-semibold ${situacaoCanal(n.nivel_m).cor}`}>{situacaoCanal(n.nivel_m).texto}</span>
                  <span className="block text-[11px] text-slate-500">
                    {new Date(n.medido_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </span>
              ) : (
                <span className="text-right text-xs font-semibold text-slate-500">aguardando leitura</span>
              )}
            </div>
            <div className="mt-1.5 text-[11px] text-slate-500">Com a chuva prevista ({hoje.chuva_3d_mm} mm em 3 dias):</div>
            <ul className="mt-1 space-y-1 text-sm">
              {hoje.canais.map((c) => (
                <li key={c.nome} className="flex items-center justify-between gap-2">
                  <span className="leading-tight">
                    {c.nome}
                    <span className="block text-[11px] text-slate-500">
                      {c.chuva_limite_mm !== null ? `transborda com ~${c.chuva_limite_mm} mm` : 'sem transbordo previsto no modelo'}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      c.estado === 'TRANSBORDA' ? 'bg-red-600 text-white' : c.estado === 'ATENCAO' ? 'bg-amber-400 text-amber-950' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {c.estado === 'TRANSBORDA' ? `pode transbordar · ${num(c.casas_atingidas)} casas` : c.estado === 'ATENCAO' ? 'atenção' : 'sem risco previsto'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        {!defesa && (
          <p className="mt-3 text-xs text-slate-500">
            Dados reais, atualizados automaticamente: chuva prevista do{' '}
            <a className="underline" href="https://open-meteo.com/en/docs" target="_blank" rel="noreferrer">Open-Meteo</a> (modelos meteorológicos ECMWF, GFS e outros) e vazão prevista dos rios do{' '}
            <a className="underline" href="https://www.globalfloods.eu/" target="_blank" rel="noreferrer">GloFAS/Copernicus</a>. O nível do canal é registrado pela Defesa Civil. O transbordo dos canais é estimado pelo relevo e pela chuva prevista (calibração inicial, a ajustar com a Defesa Civil).
          </p>
        )}
      </div>
    </div>
  )
}
