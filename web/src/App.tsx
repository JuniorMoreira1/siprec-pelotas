import { Bot, Home, LifeBuoy, MonitorCog } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { Cenario, Diagnostico, Equipamento, Hoje, ResultadoBusca, Situacao } from './api'
import { api } from './api'
import Inicio from './Inicio'
import type { Camada } from './Mapa'
import Mapa from './Mapa'
import type { Preset } from './Morador'
import Morador, { PRESETS } from './Morador'
import Passaporte from './Passaporte'
import Sala from './Sala'

type Tela = 'inicio' | 'morador' | 'defesa'

export default function App() {
  const params = new URLSearchParams(window.location.search)
  if (params.get('passaporte')) return <Passaporte />
  const aba = params.get('aba')
  return (
    <Principal
      codInicial={params.get('cod')}
      telaInicial={aba === 'defesa' ? 'defesa' : aba === 'morador' || params.get('cod') ? 'morador' : 'inicio'}
      cenarioInicial={
        params.get('nivel') || params.get('dique')
          ? { nivel_m: Number(params.get('nivel') ?? 3.13), dique_falha: params.get('dique') === 'falha' }
          : null
      }
    />
  )
}

const CAMADAS_MORADOR = new Set<Camada>(['cota02', 'cota24', 'alagadas', 'abrigos'])
const CAMADAS_DEFESA = new Set<Camada>(['cota02', 'cota24', 'alagadas'])

function Principal({ codInicial, telaInicial, cenarioInicial }: { codInicial: string | null; telaInicial: Tela; cenarioInicial: Cenario | null }) {
  const [tela, setTela] = useState<Tela>(telaInicial)
  const [cenario, setCenario] = useState<Cenario>(cenarioInicial ?? PRESETS[1].c)
  const [hoje, setHoje] = useState<Hoje | null>(null)
  const [equipamentos, setEquipamentos] = useState<Equipamento[]>([])
  const [visiveis, setVisiveis] = useState<Set<Camada>>(telaInicial === 'defesa' ? CAMADAS_DEFESA : CAMADAS_MORADOR)
  const [alvo, setAlvo] = useState<{ cod_unico?: number; lat?: number; lon?: number } | null>(codInicial ? { cod_unico: Number(codInicial) } : null)
  const [diag, setDiag] = useState<Diagnostico | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [iaPensando, setIaPensando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [situacao, setSituacao] = useState<Situacao | null>(null)
  const [carregandoSala, setCarregandoSala] = useState(false)
  const [ia, setIa] = useState<{ provedor: string; modelo: string | null } | null>(null)

  useEffect(() => {
    fetch('/data/equipamentos.json').then((r) => r.json()).then(setEquipamentos).catch(() => {})
    api.ia().then(setIa).catch(() => {})
    carregarHoje(!cenarioInicial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Com leitura registrada pela Defesa Civil, o cenário padrão passa a ser o de hoje.
  function carregarHoje(aplicarCenario: boolean) {
    api
      .hoje()
      .then((h) => {
        setHoje(h)
        if (aplicarCenario && h.nivel_canal) setCenario({ nivel_m: h.nivel_canal.nivel_m, dique_falha: false })
      })
      .catch(() => {})
  }

  const presets: Preset[] = hoje?.nivel_canal
    ? [
        {
          id: 'hoje',
          rotulo: 'Hoje',
          detalhe: `canal medido a ${hoje.nivel_canal.nivel_m.toFixed(2).replace('.', ',')} m`,
          c: { nivel_m: hoje.nivel_canal.nivel_m, dique_falha: false },
        },
        ...PRESETS,
      ]
    : PRESETS

  // 1) resposta imediata das regras; 2) a IA reescreve a explicação quando ficar pronta.
  useEffect(() => {
    if (!alvo) {
      setDiag(null)
      return
    }
    let vivo = true
    setCarregando(true)
    setErro(null)
    setIaPensando(false)
    api
      .diagnostico(alvo, cenario, false)
      .then((d) => {
        if (!vivo) return
        setDiag(d)
        setCarregando(false)
        setIaPensando(true)
        return api.diagnostico({ cod_unico: d.domicilio.cod_unico }, cenario, true).then((comIa) => {
          if (vivo && comIa.orientacao.fonte.startsWith('ia')) setDiag(comIa)
        })
      })
      .catch((e: Error) => {
        if (!vivo) return
        setErro(e.message)
        setDiag(null)
        setAlvo(null)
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
    if (tela !== 'defesa') return
    setCarregandoSala(true)
    api
      .situacao(cenario)
      .then(setSituacao)
      .catch(() => setSituacao(null))
      .finally(() => setCarregandoSala(false))
  }, [tela, cenario])

  const irPara = (t: Tela) => {
    setTela(t)
    setVisiveis(t === 'defesa' ? CAMADAS_DEFESA : CAMADAS_MORADOR)
  }
  const escolher = useCallback((r: ResultadoBusca) => setAlvo({ cod_unico: r.cod_unico }), [])
  const clicarMapa = useCallback(
    (lat: number, lon: number) => {
      if (tela === 'morador') setAlvo({ lat, lon })
    },
    [tela],
  )
  const alternar = (c: Camada) =>
    setVisiveis((s) => {
      const n = new Set(s)
      if (n.has(c)) n.delete(c)
      else n.add(c)
      return n
    })

  const abaCls = (t: Tela) => `flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${tela === t ? 'bg-white text-escudo' : 'hover:bg-white/10'}`

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 bg-escudo px-4 py-2.5 text-white">
        <button onClick={() => irPara('inicio')} className="flex items-center gap-2">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          <span className="text-lg font-extrabold">Escudo Pelotas</span>
        </button>
        <nav className="ml-auto flex gap-1 rounded-xl bg-white/10 p-1 text-sm font-semibold">
          <button onClick={() => irPara('inicio')} className={abaCls('inicio')}>
            <Home size={16} /> <span className="hidden sm:inline">Início</span>
          </button>
          <button onClick={() => irPara('morador')} className={abaCls('morador')}>
            <LifeBuoy size={16} /> <span className="hidden sm:inline">Minha casa</span>
          </button>
          <button onClick={() => irPara('defesa')} className={abaCls('defesa')}>
            <MonitorCog size={16} /> <span className="hidden sm:inline">Defesa Civil</span>
          </button>
        </nav>
        {ia && (
          <div
            className="hidden items-center gap-1.5 rounded-full bg-violet-500/30 px-3 py-1 text-xs font-semibold ring-1 ring-violet-300/50 lg:flex"
            title="Modelo de IA usado para escrever as explicações e o boletim"
          >
            <Bot size={14} />
            {ia.modelo ? `IA ativa: ${ia.provedor === 'groq' ? 'Llama 3.3 70B (Groq)' : 'Llama 3.2 (local)'}` : 'IA desligada (texto padrão)'}
          </div>
        )}
      </header>

      {tela === 'inicio' ? (
        <main className="min-h-0 flex-1">
          <Inicio irPara={irPara} hoje={hoje} />
        </main>
      ) : (
        <main className="flex min-h-0 flex-1 flex-col-reverse md:flex-row">
          <aside className="h-3/5 w-full shrink-0 border-r border-slate-200 bg-slate-50 md:h-auto md:w-[460px]">
            {tela === 'morador' ? (
              <Morador
                diag={diag}
                carregando={carregando}
                iaPensando={iaPensando}
                erro={erro}
                cenario={cenario}
                onCenario={setCenario}
                onEscolher={escolher}
                onLimpar={() => setAlvo(null)}
                presets={presets}
              />
            ) : (
              <Sala situacao={situacao} carregando={carregandoSala} cenario={cenario} onCenario={setCenario} presets={presets} hoje={hoje} onNivelRegistrado={() => carregarHoje(true)} />
            )}
          </aside>
          <section className="relative min-h-0 flex-1">
            <Mapa
              visiveis={visiveis}
              equipamentos={equipamentos}
              diag={tela === 'morador' ? diag : null}
              situacao={tela === 'defesa' ? situacao : null}
              modo={tela === 'defesa' ? 'defesa' : 'morador'}
              onClick={clicarMapa}
              onAlternar={alternar}
            />
          </section>
        </main>
      )}
    </div>
  )
}
