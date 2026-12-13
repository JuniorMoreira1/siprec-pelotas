import { Layers, LifeBuoy, MonitorCog } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { Cenario, Diagnostico, Equipamento, ResultadoBusca, Situacao } from './api'
import { api } from './api'
import BarraCenario from './BarraCenario'
import type { Camada } from './Mapa'
import Mapa, { CAMADAS } from './Mapa'
import Morador from './Morador'
import Passaporte from './Passaporte'
import Sala from './Sala'

type Aba = 'morador' | 'defesa'

export default function App() {
  const params = new URLSearchParams(window.location.search)
  if (params.get('passaporte')) return <Passaporte />
  return (
    <Principal
      codInicial={params.get('cod')}
      abaInicial={params.get('aba') === 'defesa' ? 'defesa' : 'morador'}
      cenarioInicial={{
        nivel_m: Number(params.get('nivel') ?? 3.13),
        dique_falha: params.get('dique') === 'falha',
      }}
    />
  )
}

function Principal({ codInicial, abaInicial, cenarioInicial }: { codInicial: string | null; abaInicial: Aba; cenarioInicial: Cenario }) {
  const [aba, setAba] = useState<Aba>(abaInicial)
  const [cenario, setCenario] = useState<Cenario>(cenarioInicial)
  const [equipamentos, setEquipamentos] = useState<Equipamento[]>([])
  const [visiveis, setVisiveis] = useState<Set<Camada>>(new Set(['cota02', 'cota24', 'alagadas', 'abrigos']))
  const [alvo, setAlvo] = useState<{ cod_unico?: number; lat?: number; lon?: number } | null>(
    codInicial ? { cod_unico: Number(codInicial) } : null,
  )
  const [diag, setDiag] = useState<Diagnostico | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [iaPensando, setIaPensando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [situacao, setSituacao] = useState<Situacao | null>(null)
  const [carregandoSala, setCarregandoSala] = useState(false)
  const [painelCamadas, setPainelCamadas] = useState(false)

  useEffect(() => {
    fetch('/data/equipamentos.json').then((r) => r.json()).then(setEquipamentos).catch(() => {})
  }, [])

  // 1) resposta imediata das regras; 2) a IA reescreve a orientação quando ficar pronta.
  useEffect(() => {
    if (!alvo) return
    let vivo = true
    setCarregando(true)
    setErro(null)
    setIaPensando(false)
    api
      .diagnostico(alvo, cenario, false)
      .then((d) => {
        if (!vivo) return
        setDiag(d)
        setIaPensando(true)
        return api.diagnostico({ cod_unico: d.domicilio.cod_unico }, cenario, true).then((comIa) => {
          if (vivo && comIa.orientacao.fonte.startsWith('ia')) setDiag(comIa)
        })
      })
      .catch((e: Error) => {
        if (!vivo) return
        setErro(e.message)
        setDiag(null)
      })
      .finally(() => {
        if (!vivo) return
        setCarregando(false)
        setIaPensando(false)
      })
    return () => {
      vivo = false
    }
  }, [alvo, cenario])

  useEffect(() => {
    if (aba !== 'defesa') return
    setCarregandoSala(true)
    api
      .situacao(cenario)
      .then(setSituacao)
      .catch(() => setSituacao(null))
      .finally(() => setCarregandoSala(false))
  }, [aba, cenario])

  const escolher = useCallback((r: ResultadoBusca) => setAlvo({ cod_unico: r.cod_unico }), [])
  const clicarMapa = useCallback(
    (lat: number, lon: number) => {
      if (aba === 'morador') setAlvo({ lat, lon })
    },
    [aba],
  )

  const alternar = (c: Camada) =>
    setVisiveis((s) => {
      const n = new Set(s)
      if (n.has(c)) n.delete(c)
      else n.add(c)
      return n
    })

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 bg-escudo px-4 py-2 text-white">
        <img src="/favicon.svg" alt="" className="h-8 w-8" />
        <div className="leading-tight">
          <div className="text-lg font-bold">Escudo Pelotas</div>
          <div className="hidden text-xs opacity-80 sm:block">Preparação antecipada para cheias · dados oficiais do município</div>
        </div>
        <nav className="ml-auto flex gap-1 rounded-lg bg-white/10 p-1 text-sm">
          <button
            onClick={() => setAba('morador')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 ${aba === 'morador' ? 'bg-white text-escudo' : 'hover:bg-white/10'}`}
          >
            <LifeBuoy size={16} /> <span className="hidden sm:inline">Morador</span>
          </button>
          <button
            onClick={() => setAba('defesa')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 ${aba === 'defesa' ? 'bg-white text-escudo' : 'hover:bg-white/10'}`}
          >
            <MonitorCog size={16} /> <span className="hidden sm:inline">Defesa Civil</span>
          </button>
        </nav>
      </header>

      <BarraCenario cenario={cenario} onChange={setCenario} />

      <main className="flex min-h-0 flex-1 flex-col-reverse md:flex-row">
        <aside className="h-1/2 w-full shrink-0 border-r border-slate-200 bg-slate-50 md:h-auto md:w-[420px]">
          {aba === 'morador' ? (
            <Morador diag={diag} carregando={carregando && !diag} iaPensando={iaPensando} erro={erro} onEscolher={escolher} />
          ) : (
            <Sala situacao={situacao} carregando={carregandoSala} />
          )}
        </aside>
        <section className="relative min-h-0 flex-1">
          <Mapa
            visiveis={visiveis}
            equipamentos={equipamentos}
            diag={aba === 'morador' ? diag : null}
            situacao={aba === 'defesa' ? situacao : null}
            onClick={clicarMapa}
          />
          <div className="absolute right-3 top-3 z-[1000]">
            <button
              onClick={() => setPainelCamadas((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-medium shadow"
            >
              <Layers size={16} /> Camadas
            </button>
            {painelCamadas && (
              <div className="mt-1 w-64 rounded-lg bg-white p-3 text-sm shadow-lg">
                {CAMADAS.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-2 py-0.5">
                    <input type="checkbox" checked={visiveis.has(c.id)} onChange={() => alternar(c.id)} />
                    <span className="inline-block h-3 w-3 rounded-sm" style={{ background: c.cor }} />
                    {c.rotulo}
                  </label>
                ))}
              </div>
            )}
          </div>
          {aba === 'morador' && !diag && (
            <div className="pointer-events-none absolute bottom-6 left-1/2 z-[1000] -translate-x-1/2 rounded-full bg-white/95 px-4 py-2 text-sm shadow">
              Clique em qualquer casa no mapa para ver o risco
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
