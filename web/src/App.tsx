import { Bot, CalendarDays, CloudRain, Home, LineChart, Map, MapPin, ShieldCheck, ShieldX, Type, Waves } from 'lucide-react'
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

  const abaCls = (t: Tela) =>
    `flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition ${
      tela === t ? 'bg-marca-claro text-marca' : 'text-slate-600 hover:bg-slate-100'
    }`
  const titulo = tela === 'morador'
    ? { h: 'Meu endereço', sub: 'Consulte seu risco e veja como se preparar.' }
    : { h: 'Sala de Situação', sub: 'Acompanhe o dia, simule cenários de cheia e dimensione a resposta.' }
  const mapaTitulo =
    tela === 'morador' ? (diag ? `Mapa ${diag.domicilio.localidade ? `do ${diag.domicilio.localidade}` : 'do endereço'}` : 'Mapa de Pelotas') : 'Pelotas e entorno'

  const nav = (
    <nav className="flex gap-1" aria-label="Seções">
      <button onClick={() => irPara('inicio')} className={abaCls('inicio')}>
        <Home size={16} /> Início
      </button>
      <button onClick={() => irPara('morador')} className={abaCls('morador')}>
        <MapPin size={16} /> Morador
      </button>
      <button onClick={() => irPara('defesa')} className={abaCls('defesa')}>
        <LineChart size={16} /> <span className="hidden sm:inline">Sala de Situação</span>
        <span className="sm:hidden">Sala</span>
      </button>
    </nav>
  )

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5 md:px-6">
          <button onClick={() => irPara('inicio')} className="flex shrink-0 items-center gap-2" aria-label="SIPREC: página inicial">
            <img src="/marca/simbolo.png" alt="" className="h-9 w-9" />
            <span className="text-xl font-extrabold tracking-[0.12em] text-escudo">SIPREC</span>
          </button>
          <div className="mx-auto hidden md:block">{nav}</div>
          <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
            <span className="hidden items-center gap-1 text-sm font-medium text-slate-600 lg:flex">
              <MapPin size={15} /> Pelotas, RS
            </span>
            <button
              onClick={aumentarLetra}
              className="flex items-center gap-1 rounded-full bg-amber-300 px-3 py-1.5 text-sm font-extrabold text-slate-900 hover:bg-amber-200"
              title="Aumentar o tamanho da letra"
              aria-label={`Tamanho da letra: ${letra}%. Toque para mudar.`}
            >
              <Type size={15} /> A+ <span className="hidden lg:inline">Letra maior</span>
              {letra > 100 && <span className="text-xs opacity-80">{letra}%</span>}
            </button>
          </div>
        </div>
        <div className="border-t border-slate-100 px-3 py-1.5 md:hidden">{nav}</div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto">
        {tela === 'inicio' ? (
          <Inicio irPara={irPara} hoje={hoje} />
        ) : (
          <div className="mx-auto max-w-7xl px-4 py-5 md:px-6 md:py-7">
            <h1 className="text-3xl font-extrabold text-escudo md:text-4xl">{titulo.h}</h1>
            <p className="mt-1 text-slate-600">{titulo.sub}</p>

            {/* Barra de contexto: qual cenário está na tela */}
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${ehHoje ? 'bg-marca-claro text-marca' : 'bg-slate-100 text-slate-700'}`}>
                {ehHoje ? 'Previsão real de hoje' : iguais(cenario, EXEMPLO_2024) ? 'Simulação histórica' : 'Simulação'}
              </span>
              <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                <CalendarDays size={15} className="text-slate-500" />
                {ehHoje
                  ? new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })
                  : iguais(cenario, EXEMPLO_2024)
                    ? 'Maio de 2024'
                    : 'Cenário escolhido'}
              </span>
              <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Waves size={15} className="text-slate-500" /> Canal {cenario.nivel_m.toFixed(2).replace('.', ',')} m
              </span>
              <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                <CloudRain size={15} className="text-slate-500" /> Chuva {Math.round(cenario.chuva_mm)} mm
              </span>
              <span className={`flex items-center gap-1.5 font-semibold ${cenario.dique_falha ? 'text-red-700' : 'text-slate-800'}`}>
                {cenario.dique_falha ? <ShieldX size={15} /> : <ShieldCheck size={15} className="text-slate-500" />}
                {cenario.dique_falha ? 'Falha no dique' : 'Dique funcionando'}
              </span>
              {ia && tela === 'defesa' && (
                <span className="ml-auto hidden items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-800 ring-1 ring-violet-200 lg:flex">
                  <Bot size={13} />
                  {ia.modelo ? `IA: ${ia.provedor === 'groq' ? 'gpt-oss-120b (Groq)' : 'Llama 3.2 (local)'}` : 'IA desligada (texto padrão)'}
                </span>
              )}
            </div>

            <button
              onClick={() => mapaRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-marca bg-white px-4 py-2.5 font-bold text-marca md:hidden"
            >
              <Map size={18} /> Ver no mapa
            </button>

            <div className="mt-5 grid gap-5 md:grid-cols-[minmax(360px,460px)_1fr]">
              <div className="min-w-0">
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
              </div>
              <section ref={mapaRef} className="min-w-0">
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white md:sticky md:top-4">
                  <div className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <h2 className="font-bold text-escudo">{mapaTitulo}</h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">Mapa de referência</span>
                  </div>
                  <div className="relative h-[60vh] md:h-[calc(100vh-150px)] md:max-h-[820px]">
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
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}
        <footer className="mx-auto flex max-w-7xl flex-wrap justify-between gap-2 border-t border-slate-200 px-4 py-4 text-xs text-slate-500 md:px-6">
          <span>SIPREC · Sistema Integrado de Prevenção e Resposta a Eventos Climáticos</span>
          <span>Pelotas, Rio Grande do Sul</span>
        </footer>
      </main>
    </div>
  )
}
