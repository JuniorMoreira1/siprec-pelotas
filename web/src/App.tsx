import { Bot, Home, LifeBuoy, MonitorCog, Type } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Cenario, Diagnostico, Equipamento, Hoje, ResultadoBusca, Situacao } from './api'
import { api } from './api'
import Inicio from './Inicio'
import type { Camada, Foco } from './Mapa'
import Mapa from './Mapa'
import Morador from './Morador'
import { EXEMPLO_2024, cenarioDeHoje, iguais } from './Simulador'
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
        params.get('nivel') || params.get('dique') || params.get('chuva')
          ? {
              nivel_m: Number(params.get('nivel') ?? EXEMPLO_2024.nivel_m),
              dique_falha: params.get('dique') === 'falha',
              chuva_mm: Number(params.get('chuva') ?? EXEMPLO_2024.chuva_mm),
            }
          : null
      }
    />
  )
}

const CAMADAS_MORADOR = new Set<Camada>(['cota02', 'cota24', 'arroios', 'abrigos'])
const CAMADAS_DEFESA = new Set<Camada>(['cota02', 'cota24', 'arroios'])
const SEM_CHEIA: Cenario = { nivel_m: 0, dique_falha: false, chuva_mm: 0 }

/** Tamanho da letra (A+): 100%, 115% ou 130%, guardado no aparelho. */
const ESCALAS = [100, 115, 130]
function useEscala() {
  const [i, setI] = useState(() => Math.max(0, ESCALAS.indexOf(Number(localStorage.getItem('escudo:letra') ?? 100))))
  useEffect(() => {
    document.documentElement.style.fontSize = `${ESCALAS[i]}%`
    localStorage.setItem('escudo:letra', String(ESCALAS[i]))
  }, [i])
  return [ESCALAS[i], () => setI((x) => (x + 1) % ESCALAS.length)] as const
}

function Principal({ codInicial, telaInicial, cenarioInicial }: { codInicial: string | null; telaInicial: Tela; cenarioInicial: Cenario | null }) {
  const [tela, setTela] = useState<Tela>(telaInicial)
  const [cenario, setCenarioBruto] = useState<Cenario>(cenarioInicial ?? SEM_CHEIA)
  const [hoje, setHoje] = useState<Hoje | null>(null)
  const [hojeFalhou, setHojeFalhou] = useState(false)
  const [equipamentos, setEquipamentos] = useState<Equipamento[]>([])
  const [visiveis, setVisiveis] = useState<Set<Camada>>(telaInicial === 'defesa' ? CAMADAS_DEFESA : CAMADAS_MORADOR)
  const [alvo, setAlvo] = useState<{ cod_unico?: number; lat?: number; lon?: number } | null>(codInicial ? { cod_unico: Number(codInicial) } : null)
  const [diag, setDiag] = useState<Diagnostico | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [iaPensando, setIaPensando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [situacao, setSituacao] = useState<Situacao | null>(null)
  // Muda quando a Defesa Civil confirma abrigos: recalcula a Sala e o plano do morador.
  const [versaoAbrigos, setVersaoAbrigos] = useState(0)
  const [carregandoSala, setCarregandoSala] = useState(false)
  const [ia, setIa] = useState<{ provedor: string; modelo: string | null } | null>(null)
  const [foco, setFoco] = useState<Foco | null>(null)
  const [letra, aumentarLetra] = useEscala()
  // Enquanto ninguém mexer no cenário, ele acompanha a previsão real de hoje.
  const seguirHoje = useRef(!cenarioInicial)
  const mapaRef = useRef<HTMLElement>(null)

  const cenarioHoje = hoje ? cenarioDeHoje(hoje) : null
  const ehHoje = !!cenarioHoje && iguais(cenario, cenarioHoje)
  const pronto = !seguirHoje.current || !!hoje || hojeFalhou

  const setCenario = useCallback((c: Cenario) => {
    seguirHoje.current = false
    setCenarioBruto(c)
  }, [])
  const usarHoje = useCallback(() => {
    if (!hoje) return
    seguirHoje.current = true
    setCenarioBruto(cenarioDeHoje(hoje))
  }, [hoje])

  const carregarHoje = useCallback(() => {
    api
      .hoje()
      .then((h) => {
        setHoje(h)
        if (seguirHoje.current) setCenarioBruto(cenarioDeHoje(h))
      })
      .catch(() => setHojeFalhou(true))
  }, [])

  useEffect(() => {
    fetch('/data/equipamentos.json').then((r) => r.json()).then(setEquipamentos).catch(() => {})
    api.ia().then(setIa).catch(() => {})
    carregarHoje()
  }, [carregarHoje])

  // 1) resposta imediata das regras; 2) a IA reescreve a explicação quando ficar pronta.
  useEffect(() => {
    if (!alvo) {
      setDiag(null)
      return
    }
    if (!pronto) return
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
  }, [alvo, cenario, pronto, versaoAbrigos])

  useEffect(() => {
    if (tela !== 'defesa' || !pronto) return
    setCarregandoSala(true)
    api
      .situacao(cenario)
      .then(setSituacao)
      .catch(() => setSituacao(null))
      .finally(() => setCarregandoSala(false))
  }, [tela, cenario, pronto, versaoAbrigos])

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
  const focar = useCallback((lat: number, lon: number, zoom = 15) => {
    setFoco({ lat, lon, zoom, t: Date.now() })
    if (window.innerWidth < 768) mapaRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])
  const alternar = (c: Camada) =>
    setVisiveis((s) => {
      const n = new Set(s)
      if (n.has(c)) n.delete(c)
      else n.add(c)
      return n
    })

  const abaCls = (t: Tela) => `flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 sm:flex-row sm:gap-1.5 sm:px-3 sm:py-1.5 ${tela === t ? 'bg-white text-escudo' : 'hover:bg-white/10'}`

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-2 bg-escudo px-3 py-2.5 text-white sm:gap-3 sm:px-4">
        <button onClick={() => irPara('inicio')} className="flex min-w-0 items-center gap-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow"><img src="/marca/simbolo.png" alt="Logo SIPREC" className="h-full w-full" /></span>
          <span className="flex min-w-0 flex-col text-left leading-tight">
            <span className="text-lg font-extrabold tracking-wide">SIPREC</span>
            <span className="hidden truncate text-[11px] opacity-80 lg:block">Prevenção e resposta a eventos climáticos · Pelotas</span>
          </span>
        </button>
        <nav className="ml-auto flex shrink-0 gap-1 rounded-xl bg-white/10 p-1 text-sm font-semibold">
          <button onClick={() => irPara('inicio')} className={abaCls('inicio')} aria-label="Início">
            <Home size={16} /> <span className="text-xs sm:text-sm">Início</span>
          </button>
          <button onClick={() => irPara('morador')} className={abaCls('morador')} aria-label="Minha casa">
            <LifeBuoy size={16} /> <span className="text-xs sm:text-sm"><span className="hidden sm:inline">Minha </span>casa</span>
          </button>
          <button onClick={() => irPara('defesa')} className={abaCls('defesa')} aria-label="Defesa Civil">
            <MonitorCog size={16} /> <span className="text-xs sm:text-sm">Defesa<span className="hidden sm:inline"> Civil</span></span>
          </button>
        </nav>
        <button
          onClick={aumentarLetra}
          className="flex shrink-0 items-center gap-1 rounded-xl bg-amber-300 px-2.5 py-1.5 text-sm font-extrabold text-slate-900 hover:bg-amber-200"
          title="Aumentar o tamanho da letra"
          aria-label={`Tamanho da letra: ${letra}%. Toque para mudar.`}
        >
          <Type size={16} /> A+ <span className="hidden md:inline">Letra maior</span>
          {letra > 100 && <span className="hidden text-xs opacity-80 sm:inline">{letra}%</span>}
        </button>
        {ia && tela === 'defesa' && (
          <div
            className="hidden items-center gap-1.5 rounded-full bg-violet-500/30 px-3 py-1 text-xs font-semibold ring-1 ring-violet-300/50 xl:flex"
            title="Modelo de IA usado para escrever as explicações e o boletim"
          >
            <Bot size={14} />
            {ia.modelo ? `IA ativa: ${ia.provedor === 'groq' ? 'gpt-oss-120b (Groq)' : 'Llama 3.2 (local)'}` : 'IA desligada (texto padrão)'}
          </div>
        )}
      </header>

      {tela === 'inicio' ? (
        <main className="min-h-0 flex-1">
          <Inicio irPara={irPara} hoje={hoje} />
        </main>
      ) : (
        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
          <aside className="w-full shrink-0 border-slate-200 bg-slate-50 md:h-full md:w-[460px] md:border-r">
            {tela === 'morador' ? (
              <Morador
                diag={diag}
                carregando={carregando || (!!alvo && !pronto)}
                iaPensando={iaPensando}
                erro={erro}
                cenario={cenario}
                ehHoje={ehHoje}
                hoje={hoje}
                onCenario={setCenario}
                onUsarHoje={usarHoje}
                onEscolher={escolher}
                onLimpar={() => setAlvo(null)}
              />
            ) : (
              <Sala
                situacao={situacao}
                carregando={carregandoSala || !pronto}
                cenario={cenario}
                ehHoje={ehHoje}
                hoje={hoje}
                abaInicial={cenarioInicial ? 'simular' : 'hoje'}
                onCenario={setCenario}
                onUsarHoje={usarHoje}
                onNivelRegistrado={carregarHoje}
                onAbrigosConfirmados={() => setVersaoAbrigos((v) => v + 1)}
                onFocar={focar}
              />
            )}
          </aside>
          <section ref={mapaRef} className="relative h-[65vh] shrink-0 md:h-auto md:min-h-0 md:flex-1">
            <Mapa
              visiveis={visiveis}
              equipamentos={equipamentos}
              diag={tela === 'morador' ? diag : null}
              situacao={tela === 'defesa' ? situacao : null}
              modo={tela === 'defesa' ? 'defesa' : 'morador'}
              foco={foco}
              canaisAlerta={tela === 'defesa' && ehHoje && hoje ? hoje.canais.filter((c) => c.estado !== 'NORMAL' && c.nomes_osm.length > 0).map((c) => ({ nome: c.nome, nomes_osm: c.nomes_osm, estado: c.estado as 'ATENCAO' | 'TRANSBORDA' })) : []}
              onClick={clicarMapa}
              onAlternar={alternar}
            />
          </section>
        </main>
      )}
    </div>
  )
}
