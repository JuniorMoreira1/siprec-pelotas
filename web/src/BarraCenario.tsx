import { CloudRain, Waves } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Cenario, Clima } from './api'
import { api, dec } from './api'

const PRESETS: { rotulo: string; c: Cenario }[] = [
  { rotulo: 'Cheia moderada · 2,0 m', c: { nivel_m: 2.0, dique_falha: false } },
  { rotulo: 'Maio/2024 · 3,13 m', c: { nivel_m: 3.13, dique_falha: false } },
  { rotulo: '2024 + falha no dique', c: { nivel_m: 3.13, dique_falha: true } },
]

export default function BarraCenario({ cenario, onChange }: { cenario: Cenario; onChange: (c: Cenario) => void }) {
  const [nivel, setNivel] = useState(cenario.nivel_m)
  const [clima, setClima] = useState<Clima | null>(null)
  useEffect(() => setNivel(cenario.nivel_m), [cenario.nivel_m])
  useEffect(() => {
    api.clima().then(setClima).catch(() => setClima(null))
  }, [])

  const corSinal = clima?.sinal === 'ALTO' ? 'bg-red-100 text-red-800' : clima?.sinal === 'MODERADO' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-slate-200 bg-white px-4 py-2 text-sm">
      <div className="flex items-center gap-2 font-semibold text-escudo">
        <Waves size={18} /> Cenário
      </div>
      <label className="flex items-center gap-2">
        <span className="whitespace-nowrap text-slate-600">Canal São Gonçalo</span>
        <input
          type="range"
          min={1}
          max={4}
          step={0.05}
          value={nivel}
          onChange={(e) => setNivel(Number(e.target.value))}
          onPointerUp={() => onChange({ ...cenario, nivel_m: nivel })}
          onKeyUp={() => onChange({ ...cenario, nivel_m: nivel })}
          className="w-40 accent-sky-700"
          aria-label="Nível do Canal São Gonçalo em metros"
        />
        <span className="w-16 font-mono font-semibold tabular-nums">{dec(nivel)} m</span>
      </label>
      <label className="flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          checked={cenario.dique_falha}
          onChange={(e) => onChange({ ...cenario, dique_falha: e.target.checked })}
          className="h-4 w-4 accent-red-600"
        />
        <span className={cenario.dique_falha ? 'font-semibold text-red-700' : 'text-slate-600'}>Falha no dique</span>
      </label>
      <div className="flex flex-wrap gap-1">
        {PRESETS.map((p) => (
          <button
            key={p.rotulo}
            onClick={() => onChange(p.c)}
            className={`rounded-full border px-2.5 py-0.5 text-xs ${
              p.c.nivel_m === cenario.nivel_m && p.c.dique_falha === cenario.dique_falha
                ? 'border-escudo bg-escudo text-white'
                : 'border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {p.rotulo}
          </button>
        ))}
      </div>
      {clima && (
        <div className={`ml-auto flex items-center gap-2 rounded-md px-2.5 py-1 text-xs ${corSinal}`} title={clima.observacao}>
          <CloudRain size={14} />
          <span>
            Previsão 7 dias (Open-Meteo): <b>{dec(clima.chuva_7d_mm, 0)} mm</b> de chuva · {clima.dias_vento_sul} dia(s) com vento sul · sinal{' '}
            <b>{clima.sinal.toLowerCase()}</b>
          </span>
        </div>
      )}
    </div>
  )
}
