import { CloudRain, History, Radio, Waves } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Cenario, Hoje } from './api'
import { dec } from './api'

/** Maio/2024: maior chuva de 3 dias em Pelotas (~130 mm, 27 a 29/04) e pico do canal (3,13 m). */
export const EXEMPLO_2024: Cenario = { nivel_m: 3.13, dique_falha: false, chuva_mm: 130 }

/** Maior soma de chuva prevista em 3 dias seguidos (o simulador trabalha com chuva de até 3 dias). */
const chuva3dias = (h: Hoje) => {
  const v = h.chuva_dias.map((d) => d.mm ?? 0)
  if (!v.length) return Math.round(h.chuva_7d_mm ?? 0)
  let m = 0
  for (let i = 0; i < v.length; i++) m = Math.max(m, v.slice(i, i + 3).reduce((a, b) => a + b, 0))
  return Math.round(m)
}

export const cenarioDeHoje = (h: Hoje): Cenario => ({
  nivel_m: h.nivel_canal?.nivel_m ?? 0,
  dique_falha: false,
  chuva_mm: chuva3dias(h),
})

const CHIPS_CHUVA = [0, 50, 100, 150, 200]
const CHIPS_CANAL: [number, string][] = [
  [0, 'Sem cheia'],
  [2, '2 m'],
  [2.5, '2,5 m'],
  [3.13, '3,13 m (2024)'],
]

export const iguais = (a: Cenario, b: Cenario) => a.nivel_m === b.nivel_m && a.chuva_mm === b.chuva_mm && a.dique_falha === b.dique_falha

function Campo({
  icone,
  rotulo,
  unidade,
  valor,
  passo,
  max,
  onValor,
  chips,
}: {
  icone: React.ReactNode
  rotulo: string
  unidade: string
  valor: number
  passo: number
  max: number
  onValor: (v: number) => void
  chips: [number, string][]
}) {
  const [txt, setTxt] = useState(dec(valor, passo < 1 ? 2 : 0))
  const t = useRef<number | undefined>(undefined)
  useEffect(() => setTxt(passo < 1 ? dec(valor, 2).replace(/,?0+$/, '') || '0' : String(valor)), [valor, passo])

  const digitar = (s: string) => {
    setTxt(s)
    window.clearTimeout(t.current)
    const v = Number(s.replace(',', '.'))
    if (s.trim() !== '' && Number.isFinite(v)) t.current = window.setTimeout(() => onValor(Math.min(max, Math.max(0, v))), 450)
  }

  return (
    <div>
      <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
        {icone} {rotulo}
      </div>
      <div className="mt-1 flex items-center gap-2">
        <input
          value={txt}
          onChange={(e) => digitar(e.target.value)}
          inputMode="decimal"
          className="w-24 rounded-xl border-2 border-slate-300 px-3 py-2 text-xl font-bold tabular-nums outline-none focus:border-escudo"
          aria-label={rotulo}
        />
        <span className="text-lg text-slate-500">{unidade}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {chips.map(([v, r]) => (
          <button
            key={r}
            onClick={() => onValor(v)}
            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
              valor === v ? 'border-escudo bg-escudo text-white' : 'border-slate-300 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {r}
          </button>
        ))}
      </div>
    </div>
  )
}

export default function Simulador({
  cenario,
  onCenario,
  hoje,
  mostrarDique,
}: {
  cenario: Cenario
  onCenario: (c: Cenario) => void
  hoje: Hoje | null
  mostrarDique?: boolean
}) {
  const deHoje = hoje ? cenarioDeHoje(hoje) : null
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-lg font-bold">E se chover?</div>
      <p className="text-sm text-slate-600">Coloque os valores e o resultado aparece. Não sabe? Use o exemplo de 2024.</p>

      <div className="mt-3 grid grid-cols-2 gap-4">
        <Campo
          icone={<CloudRain size={16} />}
          rotulo="Chuva em Pelotas"
          unidade="mm"
          valor={cenario.chuva_mm}
          passo={1}
          max={600}
          onValor={(v) => onCenario({ ...cenario, chuva_mm: Math.round(v) })}
          chips={CHIPS_CHUVA.map((v) => [v, `${v}`])}
        />
        <Campo
          icone={<Waves size={16} />}
          rotulo="Canal São Gonçalo"
          unidade="m"
          valor={cenario.nivel_m}
          passo={0.01}
          max={6}
          onValor={(v) => onCenario({ ...cenario, nivel_m: Math.round(v * 100) / 100 })}
          chips={CHIPS_CANAL}
        />
      </div>
      <p className="mt-2 text-xs text-slate-500">Chuva somada em até 3 dias. O canal sobe com a chuva de todo o estado, que chega pela Lagoa dos Patos.</p>

      {mostrarDique && (
        <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={cenario.dique_falha} onChange={(e) => onCenario({ ...cenario, dique_falha: e.target.checked })} className="h-4 w-4 accent-red-600" />
          <span className={cenario.dique_falha ? 'font-semibold text-red-700' : ''}>E se o dique falhar?</span>
        </label>
      )}

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button
          onClick={() => onCenario(EXEMPLO_2024)}
          className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-bold ${
            iguais(cenario, EXEMPLO_2024) ? 'border-escudo bg-escudo text-white' : 'border-escudo text-escudo hover:bg-sky-50'
          }`}
        >
          <History size={16} /> Usar o exemplo de 2024
        </button>
        {deHoje && (
          <button
            onClick={() => onCenario(deHoje)}
            className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-bold ${
              iguais(cenario, deHoje) ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-emerald-600 text-emerald-700 hover:bg-emerald-50'
            }`}
          >
            <Radio size={16} /> Usar a previsão de hoje ({deHoje.chuva_mm} mm)
          </button>
        )}
      </div>
    </div>
  )
}
