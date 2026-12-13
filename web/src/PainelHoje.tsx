import { CloudRain, Eye, Gauge, ShieldCheck, Siren, Waves } from 'lucide-react'
import type { Hoje } from './api'
import { dec, num } from './api'

const ESTADO = {
  NORMAL: { rotulo: 'Normal', cor: 'bg-emerald-600', claro: 'bg-emerald-50 text-emerald-900', icone: <ShieldCheck size={22} /> },
  OBSERVACAO: { rotulo: 'Em observação', cor: 'bg-amber-500', claro: 'bg-amber-50 text-amber-900', icone: <Eye size={22} /> },
  ALERTA: { rotulo: 'Alerta', cor: 'bg-red-600', claro: 'bg-red-50 text-red-900', icone: <Siren size={22} /> },
}

const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/** Gráfico simples da vazão (passado + previsão) com a linha do pico de 2024. */
function Grafico({ v }: { v: NonNullable<Hoje['vazao_guaiba']> }) {
  const W = 300
  const H = 70
  const max = Math.max(v.pico_2024_m3s, ...v.serie.map((x) => x.m3s))
  const hoje = new Date().toISOString().slice(0, 10)
  const x = (i: number) => (i / Math.max(1, v.serie.length - 1)) * W
  const y = (m: number) => H - (m / max) * H
  const pts = v.serie.map((p, i) => `${x(i).toFixed(1)},${y(p.m3s).toFixed(1)}`).join(' ')
  const iHoje = Math.max(0, v.serie.findIndex((p) => p.data >= hoje))
  return (
    <svg viewBox={`0 0 ${W} ${H + 14}`} className="mt-2 w-full" role="img" aria-label="Vazão do Jacuí: últimos 7 dias e previsão de 15 dias">
      <line x1={0} x2={W} y1={y(v.pico_2024_m3s)} y2={y(v.pico_2024_m3s)} stroke="#dc2626" strokeDasharray="4 3" strokeWidth={1.2} />
      <text x={W} y={y(v.pico_2024_m3s) - 3} textAnchor="end" fontSize={9} fill="#dc2626">
        pico de maio/2024
      </text>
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

export default function PainelHoje({ hoje, compacto }: { hoje: Hoje | null; compacto?: boolean }) {
  if (!hoje) return null
  const e = ESTADO[hoje.vigilancia.estado]
  const v = hoje.vazao_guaiba
  const n = hoje.nivel_canal

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm">
      <div className={`flex items-center gap-3 px-4 py-3 text-white ${e.cor}`}>
        {e.icone}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide opacity-90">Situação de hoje em Pelotas</div>
          <div className="text-xl font-extrabold">{e.rotulo}</div>
        </div>
      </div>
      <div className="p-4">
        <p className="font-medium">{hoje.vigilancia.texto}</p>
        <div className={`mt-3 grid gap-3 ${compacto ? 'grid-cols-1' : 'md:grid-cols-3'}`}>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Waves size={14} /> Água chegando à Lagoa dos Patos
            </div>
            {v ? (
              <>
                <div className="mt-1 text-sm">
                  Pico previsto: <b>{num(v.pico_previsto_m3s)} m³/s</b> em {dataCurta(v.data_pico)}
                </div>
                <div className="mt-1 h-2 rounded bg-slate-200">
                  <div
                    className={`h-2 rounded ${v.pct_2024 >= 60 ? 'bg-red-600' : v.pct_2024 >= 30 ? 'bg-amber-500' : 'bg-emerald-600'}`}
                    style={{ width: `${Math.min(100, v.pct_2024)}%` }}
                  />
                </div>
                <div className="mt-0.5 text-xs text-slate-500">{v.pct_2024}% do pico de maio/2024 · rio Jacuí</div>
                {!compacto && <Grafico v={v} />}
              </>
            ) : (
              <div className="mt-1 text-sm text-slate-500">Previsão indisponível agora.</div>
            )}
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <CloudRain size={14} /> Chuva e arroios de Pelotas
            </div>
            <div className="mt-1 text-2xl font-extrabold">{hoje.chuva_7d_mm !== null ? `${dec(hoje.chuva_7d_mm, 0)} mm` : '—'}</div>
            <div className="text-xs text-slate-500">próximos 7 dias · {hoje.dias_vento_sul ?? 0} dia(s) com vento sul</div>
            {hoje.arroio_pelotas && (
              <div className="mt-2 border-t border-slate-200 pt-2 text-xs text-slate-600">
                <b>Arroio Pelotas</b> (chuva local): até {hoje.arroio_pelotas.pct_2024}% do pico de 2024
                <div className="mt-1 h-1.5 rounded bg-slate-200">
                  <div
                    className={`h-1.5 rounded ${hoje.arroio_pelotas.pct_2024 >= 70 ? 'bg-red-600' : hoje.arroio_pelotas.pct_2024 >= 40 ? 'bg-amber-500' : 'bg-emerald-600'}`}
                    style={{ width: `${Math.min(100, hoje.arroio_pelotas.pct_2024)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Gauge size={14} /> Canal São Gonçalo
            </div>
            {n ? (
              <>
                <div className="mt-1 text-2xl font-extrabold">{dec(n.nivel_m)} m</div>
                <div className="text-xs text-slate-500">
                  leitura da régua · {new Date(n.medido_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                </div>
              </>
            ) : (
              <>
                <div className="mt-1 text-sm font-semibold text-slate-600">Aguardando leitura</div>
                <div className="text-xs text-slate-500">a Defesa Civil registra o nível da régua na Sala de Situação</div>
              </>
            )}
          </div>
        </div>
        {!compacto && (
          <p className="mt-3 text-xs text-slate-500">
            Fontes: vazão prevista do GloFAS/Copernicus e chuva do Open-Meteo, atualizadas automaticamente; nível do canal registrado pela Defesa Civil.
          </p>
        )}
      </div>
    </div>
  )
}
