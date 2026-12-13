import { AlertTriangle, ArrowLeft, Bot, Building2, CheckCircle2, Circle, CircleCheck, Clock, CloudRain, Cross, Download, History, Loader2, MapPin, Navigation, Phone, Radio, Search, Send, ShieldCheck, SlidersHorizontal, Square, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Cenario, Diagnostico, Hoje, ResultadoBusca } from './api'
import { KIT_OFICIAL, api, dec, metros, num } from './api'
import Simulador, { EXEMPLO_2024, iguais } from './Simulador'

/** Tempo a pé: distância em linha reta × 1,3 (ruas), a 4 km/h (ritmo de idoso). */
function aPe(m: number | null | undefined) {
  const min = Math.max(1, Math.round(((m ?? 0) * 1.3) / 67))
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}

export const CHAVE_PASSAPORTE = 'escudo:passaporte'

const EXEMPLOS: ResultadoBusca[] = [
  { cod_unico: 73823257, endereco: 'Rua Aureo Carlos P Dos Santos, 676', localidade: 'Laranjal', lat: -31.77, lon: -52.24 },
  { cod_unico: 73301378, endereco: 'Rua Doutor Carlos Bordini, 20', localidade: 'Fragata', lat: -31.771, lon: -52.355 },
  { cod_unico: 73817028, endereco: 'Avenida Rio Grande Do Sul, 1235', localidade: 'Laranjal', lat: -31.766, lon: -52.247 },
]

const VEREDITO = {
  CRITICO: {
    titulo: 'Risco crítico',
    cor: 'bg-red-50 border-red-300 text-red-900', destaque: 'text-red-700', botao: 'bg-red-700 hover:bg-red-800',
    icone: <AlertTriangle size={34} />,
    frase: (d: Diagnostico) => `A água pode chegar a cerca de ${dec(d.lamina_estimada_m ?? 0, 1)} m no seu terreno. Prepare-se para sair de casa.`,
  },
  ATENCAO: {
    titulo: 'Atenção',
    cor: 'bg-amber-50 border-amber-300 text-amber-950', destaque: 'text-amber-700', botao: 'bg-amber-600 hover:bg-amber-700',
    icone: <AlertTriangle size={34} />,
    frase: () => 'A água pode chegar perto da sua casa. Prepare-se e saia ao primeiro aviso da Defesa Civil.',
  },
  BAIXO: {
    titulo: 'Risco baixo',
    cor: 'bg-emerald-50 border-emerald-300 text-emerald-950', destaque: 'text-emerald-700', botao: 'bg-marca hover:bg-marca-escuro',
    icone: <ShieldCheck size={34} />,
    frase: () => 'A água não deve chegar à sua casa. Mesmo assim, deixe seu plano pronto e acompanhe os avisos.',
  },
  SEM_DADO: {
    titulo: 'Sem dado do terreno',
    cor: 'bg-slate-50 border-slate-300 text-slate-900', destaque: 'text-slate-700', botao: 'bg-slate-600 hover:bg-slate-700',
    icone: <AlertTriangle size={34} />,
    frase: () => 'Não temos a altura do terreno deste endereço. Siga os avisos da Defesa Civil.',
  },
}

const rotaAPe = (de: { lat: number; lon: number }, para: { lat: number; lon: number }) =>
  `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${de.lat}%2C${de.lon}%3B${para.lat}%2C${para.lon}`

function Busca({ onEscolher, grande }: { onEscolher: (r: ResultadoBusca) => void; grande?: boolean }) {
  const [q, setQ] = useState('')
  const [res, setRes] = useState<ResultadoBusca[]>([])
  const t = useRef<number | undefined>(undefined)

  useEffect(() => {
    window.clearTimeout(t.current)
    if (q.trim().length < 3) {
      setRes([])
      return
    }
    t.current = window.setTimeout(() => {
      api.busca(q).then(setRes).catch(() => setRes([]))
    }, 250)
  }, [q])

  const escolher = (r: ResultadoBusca) => {
    setRes([])
    setQ('')
    onEscolher(r)
  }

  return (
    <div className="relative">
      <div
        className={`flex items-center gap-3 rounded-2xl border-2 border-slate-300 bg-white px-4 focus-within:border-escudo focus-within:ring-4 focus-within:ring-sky-100 ${
          grande ? 'py-4' : 'py-2.5'
        }`}
      >
        <Search size={grande ? 24 : 18} className="text-slate-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Nome da rua e número"
          className={`w-full bg-transparent outline-none ${grande ? 'text-xl' : ''}`}
          aria-label="Buscar endereço"
          autoFocus={grande && window.innerWidth >= 768}
        />
      </div>
      {res.length > 0 && (
        <ul className="absolute z-[1000] mt-2 max-h-80 w-full overflow-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
          {res.map((r) => (
            <li key={r.cod_unico}>
              <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-sky-50" onClick={() => escolher(r)}>
                <MapPin size={18} className="shrink-0 text-slate-400" />
                <div>
                  <div className="font-semibold">{r.endereco}</div>
                  <div className="text-sm text-slate-600">{r.localidade} · Pelotas</div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function CartaoIA({
  texto,
  pensando,
  fonte,
  titulo,
  tecnico,
  children,
}: {
  texto?: string
  pensando: boolean
  fonte?: string
  titulo: string
  /** Mostra o nome do modelo (Defesa Civil). Para o morador, fala só "inteligência artificial". */
  tecnico?: boolean
  children?: React.ReactNode
}) {
  const ehIA = fonte?.startsWith('ia')
  return (
    <div className="rounded-2xl border-2 border-violet-300 bg-gradient-to-br from-violet-50 to-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-lg font-bold text-violet-900">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white">
            <Bot size={18} />
          </div>
          {titulo}
        </div>
        <span className="shrink-0 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">{tecnico ? 'IA · gpt-oss' : 'IA'}</span>
      </div>
      {pensando && !ehIA ? (
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-2 text-sm text-violet-800">
            <Loader2 size={16} className="animate-spin" /> A inteligência artificial está escrevendo…
          </div>
          <div className="h-3 w-full animate-pulse rounded bg-violet-100" />
          <div className="h-3 w-5/6 animate-pulse rounded bg-violet-100" />
          <div className="h-3 w-2/3 animate-pulse rounded bg-violet-100" />
        </div>
      ) : (
        <>
          {texto && <p className="mt-3 text-lg leading-relaxed text-slate-800">{texto}</p>}
          {children}
        </>
      )}
      <p className="mt-3 text-sm text-slate-600">
        {ehIA || pensando
          ? tecnico
            ? 'Escrito por IA (modelo aberto gpt-oss-120b) a partir dos dados oficiais. Os números e o nível de risco vêm de regras técnicas, não da IA.'
            : 'Texto escrito por inteligência artificial a partir dos dados oficiais. O nível de risco vem de regras técnicas.'
          : 'Texto padrão gerado pelas regras técnicas.'}
      </p>
    </div>
  )
}

function Bloco({ numero, titulo, children }: { numero: number; titulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-marca font-bold text-white">{numero}</span>
        <h3 className="text-xl font-bold">{titulo}</h3>
      </div>
      {children}
    </div>
  )
}

/** Lê o resultado em voz alta com a voz do próprio aparelho (gratuito, sem internet). */
function useFala() {
  const [falando, setFalando] = useState(false)
  const disponivel = typeof window !== 'undefined' && 'speechSynthesis' in window
  useEffect(() => () => window.speechSynthesis?.cancel(), [])
  const falar = (texto: string) => {
    if (!disponivel) return
    if (falando) {
      window.speechSynthesis.cancel()
      setFalando(false)
      return
    }
    const u = new SpeechSynthesisUtterance(texto)
    u.lang = 'pt-BR'
    u.rate = 0.95
    const voz = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('pt'))
    if (voz) u.voice = voz
    u.onend = () => setFalando(false)
    u.onerror = () => setFalando(false)
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(u)
    setFalando(true)
  }
  return { falando, falar, disponivel }
}

function BotaoAcao({ href, onClick, icone, children, cor = 'bg-white text-marca ring-1 ring-slate-300 hover:bg-marca-claro' }: {
  href?: string
  onClick?: () => void
  icone: React.ReactNode
  children: React.ReactNode
  cor?: string
}) {
  const cls = `flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-center font-bold ${cor}`
  return href ? (
    <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className={cls}>
      {icone} {children}
    </a>
  ) : (
    <button onClick={onClick} className={cls}>
      {icone} {children}
    </button>
  )
}

export default function Morador({
  diag,
  carregando,
  iaPensando,
  erro,
  cenario,
  ehHoje,
  hoje,
  onCenario,
  onUsarHoje,
  onEscolher,
  onLimpar,
}: {
  diag: Diagnostico | null
  carregando: boolean
  iaPensando: boolean
  erro: string | null
  cenario: Cenario
  ehHoje: boolean
  hoje: Hoje | null
  onCenario: (c: Cenario) => void
  onUsarHoje: () => void
  onEscolher: (r: ResultadoBusca) => void
  onLimpar: () => void
}) {
  const [feitos, setFeitos] = useState<Set<number>>(new Set())
  const { falando, falar, disponivel } = useFala()
  useEffect(() => setFeitos(new Set()), [diag?.domicilio.cod_unico])

  const salvarPlano = () => {
    if (!diag) return
    localStorage.setItem(CHAVE_PASSAPORTE, JSON.stringify({ ...diag, gerado_em: new Date().toISOString() }))
    window.open('/?passaporte=1', '_blank')
  }

  if (!diag && !carregando) {
    return (
      <div className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
        <div>
          <div className="text-sm font-semibold text-slate-500">Endereço</div>
          <h2 className="text-3xl font-extrabold text-slate-900">Onde você mora?</h2>
          <p className="mt-2 text-lg text-slate-700">Digite o nome da sua rua e o número. Mostramos se a sua casa corre risco, o que fazer e para onde ir.</p>
        </div>
        <Busca onEscolher={onEscolher} grande />
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-slate-800 ring-1 ring-amber-200">
          Letra pequena? Toque em <b className="rounded bg-amber-300 px-1.5">A+</b> no alto da tela.
        </p>
        {erro && <div className="rounded-xl bg-red-50 p-3 text-red-800">{erro}</div>}
        <p className="text-slate-700">
          Ou toque na sua casa no mapa<span className="md:hidden"> aqui embaixo</span>.
        </p>
        <div>
          <div className="mb-2 font-semibold text-slate-700">Ou veja um exemplo:</div>
          <div className="flex flex-col gap-2">
            {EXEMPLOS.map((e) => (
              <button
                key={e.cod_unico}
                onClick={() => onEscolher(e)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-left hover:border-escudo hover:bg-sky-50"
              >
                <MapPin size={18} className="shrink-0 text-slate-400" />
                <span className="font-medium">{e.endereco}</span>
                <span className="text-slate-600">· {e.localidade}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (!diag) {
    return (
      <div className="flex items-center justify-center gap-3 p-10 text-lg text-slate-700 md:h-full">
        <Loader2 className="animate-spin" /> Analisando o endereço…
      </div>
    )
  }

  const d = diag.domicilio
  const v = VEREDITO[diag.nivel_alerta]
  // O botão de salvar já está no passo 3: não repetir no checklist.
  const checklist = diag.orientacao.checklist.filter((x) => !/passaporte|salve (este|o) plano/i.test(x))
  const total = checklist.length
  const eh2024 = iguais(cenario, EXEMPLO_2024)
  const semLeitura = ehHoje && !hoje?.nivel_canal

  const contexto = ehHoje
    ? `Com a previsão do tempo de hoje: ${cenario.chuva_mm} mm de chuva nos próximos dias${hoje?.nivel_canal ? `. Canal São Gonçalo a ${dec(hoje.nivel_canal.nivel_m)} m` : ''}.`
    : eh2024
      ? 'Simulação: se acontecer uma cheia como a de maio de 2024.'
      : `Simulação: ${diag.cenario.descricao}.`

  const textoFala = [
    `Sua casa está em ${v.titulo}.`,
    v.frase(diag),
    contexto,
    diag.abrigo
      ? `${diag.abrigo_confirmado ? 'Abrigo confirmado pela Defesa Civil' : 'Possível abrigo, ainda não confirmado pela Defesa Civil'}: ${diag.abrigo.nome}, ${diag.abrigo.endereco}, a ${metros(d.abrigo_dist_m)} daqui.`
      : '',
    diag.ubs ? `Atendimento de saúde: ${diag.ubs.nome}.` : '',
    'O que fazer antes de faltar luz:',
    ...checklist,
    'Em emergência, ligue 199 para a Defesa Civil.',
  ].join(' ')

  const linkPlano = `${window.location.origin}/?passaporte=1&cod=${d.cod_unico}&nivel=${cenario.nivel_m}&chuva=${cenario.chuva_mm}${cenario.dique_falha ? '&dique=falha' : ''}`
  const textoWhats = [
    `*Plano de cheia — ${d.endereco} (${d.localidade})*`,
    `Situação: ${v.titulo.toUpperCase()}. ${v.frase(diag)}`,
    diag.abrigo
      ? `${diag.abrigo_confirmado ? 'Abrigo confirmado pela Defesa Civil' : 'Possível abrigo (aguardando confirmação da Defesa Civil)'}: ${diag.abrigo.nome} — ${diag.abrigo.endereco}`
      : '',
    `Mala de emergência (Defesa Civil RS): ${KIT_OFICIAL.itens.join('; ')}.`,
    diag.ubs ? `Saúde: ${diag.ubs.nome} — ${diag.ubs.endereco}` : '',
    'Emergência: Defesa Civil 199 · Bombeiros 193 · SAMU 192',
    `Plano completo: ${linkPlano}`,
  ]
    .filter(Boolean)
    .join('\n')

  return (
    <div className="flex flex-col gap-4">
      <button onClick={onLimpar} className="flex items-center gap-1 self-start font-semibold text-marca hover:underline">
        <ArrowLeft size={18} /> Consultar outro endereço
      </button>

      <div>
        <div className="flex items-start gap-2 text-xl font-bold leading-tight">
          <MapPin size={22} className="mt-0.5 shrink-0 text-slate-500" /> {d.endereco}
        </div>
        <div className="ml-8 text-slate-600">{d.localidade} · Pelotas</div>
      </div>

      {/* Escolha simples: hoje (real) ou como em 2024 */}
      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1 font-bold" role="tablist" aria-label="Qual situação mostrar">
        <button
          role="tab"
          aria-selected={ehHoje}
          onClick={onUsarHoje}
          disabled={!hoje}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 ${ehHoje ? 'bg-marca-claro text-marca' : 'text-slate-600'}`}
        >
          <Radio size={16} /> Hoje
        </button>
        <button
          role="tab"
          aria-selected={eh2024}
          onClick={() => onCenario(EXEMPLO_2024)}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 ${eh2024 ? 'bg-marca-claro text-marca' : 'text-slate-600'}`}
        >
          <History size={16} /> Se for como em 2024
        </button>
      </div>

      <div className={`rounded-2xl border-2 ${v.cor} p-5`}>
        <div className={`flex items-center gap-3 ${v.destaque}`}>
          {v.icone}
          <div>
            <div className="font-medium text-slate-700">Sua casa está em</div>
            <div className="text-3xl font-extrabold">{v.titulo}</div>
          </div>
        </div>
        <p className="mt-3 text-xl leading-snug">{v.frase(diag)}</p>
        <div className="mt-3 rounded-xl bg-white/80 px-3 py-2 text-slate-800 ring-1 ring-black/5">{contexto}</div>
        {ehHoje && hoje && hoje.vigilancia.estado !== 'NORMAL' && (
          <div className="mt-2 rounded-xl bg-white px-3 py-2 text-slate-900 ring-1 ring-black/5">
            <b>Pelotas hoje: {hoje.vigilancia.estado === 'ALERTA' ? 'Alerta' : 'Em observação'}.</b>{' '}
            {diag && diag.nivel_alerta === 'BAIXO'
              ? 'A cidade tem áreas em risco, mas a sua casa não está entre elas. Acompanhe os avisos.'
              : 'Sua casa está entre as áreas em risco. Siga o plano abaixo.'}
          </div>
        )}
        {semLeitura && <div className="mt-2 text-sm text-slate-700">O nível do Canal São Gonçalo ainda não foi informado hoje pela Defesa Civil.</div>}
        {disponivel && (
          <button
            onClick={() => falar(textoFala)}
            className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-3 text-lg font-bold text-white ${v.botao}`}
          >
            {falando ? <Square size={20} /> : <Volume2 size={22} />} {falando ? 'Parar de ler' : 'Ouvir em voz alta'}
          </button>
        )}
      </div>

      <Bloco numero={1} titulo="Para onde ir">
        {diag.abrigo && (
          <div
            className={`mb-3 flex items-start gap-3 rounded-xl border-2 px-3 py-3 ${
              diag.abrigo_confirmado ? 'border-emerald-400 bg-emerald-50 text-emerald-900' : 'border-amber-400 bg-amber-50 text-amber-950'
            }`}
          >
            {diag.abrigo_confirmado ? <CircleCheck size={28} className="shrink-0 text-emerald-700" /> : <Clock size={28} className="shrink-0 text-amber-700" />}
            <div>
              <div className="text-lg font-extrabold leading-tight">
                {diag.abrigo_confirmado ? 'Abrigo confirmado pela Defesa Civil' : 'Possível abrigo: ainda não confirmado'}
              </div>
              <div className="mt-0.5">
                {diag.abrigo_confirmado
                  ? 'Este é o local que vai receber você.'
                  : 'A Defesa Civil ainda vai confirmar quais escolas abrem. O local pode mudar: confira antes de sair de casa.'}
              </div>
            </div>
          </div>
        )}
        {diag.abrigo && (
          <div className="flex gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Building2 size={24} />
            </div>
            <div>
              <div className="text-xl font-bold leading-tight">{diag.abrigo.nome}</div>
              <div className="text-lg text-slate-700">{diag.abrigo.endereco}</div>
              <div className="mt-1 text-emerald-800">
                {metros(d.abrigo_dist_m)} daqui · cerca de {aPe(d.abrigo_dist_m)} a pé · em terreno alto
              </div>
              {(d.abrigo_dist_m ?? 0) > 1500 && (
                <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
                  <b>Longe para ir a pé?</b> Idosos, pessoas com deficiência ou sem carro podem pedir transporte à Defesa Civil pelo <b>199</b>.
                </div>
              )}
            </div>
          </div>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          {diag.abrigo && (
            <BotaoAcao href={rotaAPe(d, diag.abrigo)} icone={<Navigation size={20} />} cor="bg-emerald-600 text-white hover:bg-emerald-700">
              Como chegar
            </BotaoAcao>
          )}
          <BotaoAcao href="tel:199" icone={<Phone size={20} />} cor="bg-red-600 text-white hover:bg-red-700">
            Ligar 199
          </BotaoAcao>
        </div>
        {diag.ubs && (
          <div className="mt-4 flex gap-3 border-t border-slate-100 pt-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
              <Cross size={24} />
            </div>
            <div>
              <div className="text-sm font-semibold text-violet-700">Atendimento de saúde</div>
              <div className="text-lg font-bold leading-tight">{diag.ubs.nome}</div>
              <div className="text-slate-700">
                {diag.ubs.endereco} · {metros(d.ubs_dist_m)}
              </div>
            </div>
          </div>
        )}
        <p className="mt-3 text-sm text-slate-600">
          {diag.abrigo_confirmado
            ? 'Este abrigo foi confirmado pela Defesa Civil para esta situação.'
            : 'Este é o local seguro mais próximo da sua casa.'}{' '}
          Emergência: 199 Defesa Civil · 193 Bombeiros · 192 SAMU.
        </p>
      </Bloco>

      <Bloco numero={2} titulo="O que fazer antes de faltar luz">
        <div className="mb-3 h-2 rounded-full bg-slate-100">
          <div className="h-2 rounded-full bg-emerald-500 transition-all" style={{ width: `${(100 * feitos.size) / Math.max(1, total)}%` }} />
        </div>
        <ul className="space-y-2">
          {checklist.map((item, i) => (
            <li key={item}>
              <button
                className="flex w-full items-start gap-3 rounded-lg p-1.5 text-left text-lg hover:bg-slate-50"
                onClick={() =>
                  setFeitos((s) => {
                    const n = new Set(s)
                    if (n.has(i)) n.delete(i)
                    else n.add(i)
                    return n
                  })
                }
              >
                {feitos.has(i) ? <CheckCircle2 size={26} className="shrink-0 text-emerald-600" /> : <Circle size={26} className="shrink-0 text-slate-400" />}
                <span className={feitos.has(i) ? 'text-slate-500 line-through' : ''}>{item}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-2 text-slate-600">
          {feitos.size} de {total} feitos
        </div>
              <div className="mt-4 rounded-xl border-2 border-sky-200 bg-sky-50 p-3">
          <div className="font-bold text-slate-900">Mala de emergência: o que levar</div>
          <ul className="mt-1 list-disc pl-5 text-lg text-slate-800">
            {KIT_OFICIAL.itens.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <div className="mt-2 font-bold text-slate-900">Na hora de sair</div>
          <ul className="mt-1 list-disc pl-5 text-lg text-slate-800">
            {KIT_OFICIAL.ao_sair.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <a href={KIT_OFICIAL.link} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm text-sky-800 underline">
            Fonte oficial: {KIT_OFICIAL.fonte}
          </a>
        </div>
</Bloco>

      <Bloco numero={3} titulo="Guarde e compartilhe seu plano">
        <p className="mb-3 text-lg text-slate-700">Quando a luz e a internet caírem, o plano continua no seu celular. Mande também para a sua família.</p>
        <div className="flex flex-col gap-2">
          <BotaoAcao onClick={salvarPlano} icone={<Download size={22} />} cor="bg-marca text-lg text-white shadow hover:bg-marca-escuro">
            Salvar meu plano offline
          </BotaoAcao>
          <BotaoAcao
            href={`https://wa.me/?text=${encodeURIComponent(textoWhats)}`}
            icone={<Send size={20} />}
            cor="bg-[#1f8f4e] text-lg text-white hover:bg-[#18763f]"
          >
            Mandar no WhatsApp
          </BotaoAcao>
        </div>
      </Bloco>

      <CartaoIA titulo="Por que este risco?" texto={diag.orientacao.diagnostico} fonte={diag.orientacao.fonte} pensando={iaPensando} />

      <details className="rounded-2xl border border-slate-200 bg-white p-4">
        <summary className="flex cursor-pointer items-center gap-2 text-lg font-bold text-slate-800">
          <SlidersHorizontal size={18} /> Simular outra chuva
        </summary>
        <p className="mt-2 text-slate-600">
          <CloudRain size={16} className="mr-1 inline" />
          Para quem quer testar: escolha quanto chove e o nível do canal.
        </p>
        <div className="mt-3">
          <Simulador cenario={cenario} onCenario={onCenario} hoje={hoje} />
        </div>
      </details>

      <details className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
        <summary className="cursor-pointer text-base font-semibold text-slate-700">Dados técnicos deste endereço</summary>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-slate-50 p-2">
            <div className="text-slate-600">Altura do terreno</div>
            <div className="text-base font-bold">{d.cota !== null ? `${dec(d.cota)} m` : '—'}</div>
          </div>
          <div className="rounded-lg bg-slate-50 p-2">
            <div className="text-slate-600">Protegido por dique</div>
            <div className="text-base font-bold">{d.dentro_dique === true ? 'Sim' : d.dentro_dique === false ? 'Não' : '—'}</div>
          </div>
          <div className="rounded-lg bg-slate-50 p-2">
            <div className="text-slate-600">Alagou em 2024</div>
            <div className="text-base font-bold">{d.alagado_2024 ? 'Sim' : 'Não'}</div>
          </div>
        </div>
        <div className="mt-3 font-semibold text-slate-700">Regras que definiram o nível</div>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-700">
          {diag.motivos.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
        <div className="mt-2 text-xs text-slate-600">
          {diag.cenario.descricao}. Base: {num(165896)} domicílios do Censo 2022 e relevo de 50 cm da Prefeitura.
        </div>
      </details>
    </div>
  )
}
