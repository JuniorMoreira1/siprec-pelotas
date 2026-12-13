import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Building2,
  CheckCircle2,
  Circle,
  Cross,
  Download,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Cenario, Diagnostico, ResultadoBusca } from './api'
import { api, dec, metros, num } from './api'

export const CHAVE_PASSAPORTE = 'escudo:passaporte'

export type Preset = { id: string; rotulo: string; detalhe: string; c: Cenario }

export const PRESETS: Preset[] = [
  { id: 'moderada', rotulo: 'Cheia moderada', detalhe: 'canal a 2,0 m', c: { nivel_m: 2.0, dique_falha: false } },
  { id: '2024', rotulo: 'Cheia igual a maio/2024', detalhe: 'canal a 3,13 m', c: { nivel_m: 3.13, dique_falha: false } },
  { id: 'falha', rotulo: 'Maio/2024 com falha no dique', detalhe: 'pior cenário', c: { nivel_m: 3.13, dique_falha: true } },
]

const EXEMPLOS: ResultadoBusca[] = [
  { cod_unico: 73823257, endereco: 'Rua Aureo Carlos P Dos Santos, 676', localidade: 'Laranjal', lat: -31.77, lon: -52.24 },
  { cod_unico: 73301378, endereco: 'Rua Doutor Carlos Bordini, 20', localidade: 'Fragata', lat: -31.771, lon: -52.355 },
  { cod_unico: 73817028, endereco: 'Avenida Rio Grande Do Sul, 1235', localidade: 'Laranjal', lat: -31.766, lon: -52.247 },
]

const VEREDITO = {
  CRITICO: {
    titulo: 'Risco crítico',
    cor: 'from-red-600 to-red-700',
    icone: <AlertTriangle size={34} />,
    frase: (d: Diagnostico) => `A água pode chegar a cerca de ${dec(d.lamina_estimada_m ?? 0, 1)} m no seu terreno. Prepare-se para sair de casa.`,
  },
  ATENCAO: {
    titulo: 'Atenção',
    cor: 'from-amber-500 to-orange-600',
    icone: <AlertTriangle size={34} />,
    frase: () => 'A água pode chegar perto da sua casa. Prepare-se e saia ao primeiro aviso da Defesa Civil.',
  },
  BAIXO: {
    titulo: 'Risco baixo',
    cor: 'from-emerald-600 to-emerald-700',
    icone: <ShieldCheck size={34} />,
    frase: () => 'Neste cenário a água não deve chegar à sua casa. Mesmo assim, acompanhe os avisos.',
  },
  SEM_DADO: {
    titulo: 'Sem dado do terreno',
    cor: 'from-slate-500 to-slate-600',
    icone: <AlertTriangle size={34} />,
    frase: () => 'Não temos a altura do terreno deste endereço. Siga os avisos da Defesa Civil.',
  },
}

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
          autoFocus={grande}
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
                  <div className="text-sm text-slate-500">{r.localidade} · Pelotas</div>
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
  children,
}: {
  texto?: string
  pensando: boolean
  fonte?: string
  titulo: string
  children?: React.ReactNode
}) {
  const ehIA = fonte?.startsWith('ia')
  return (
    <div className="rounded-2xl border-2 border-violet-300 bg-gradient-to-br from-violet-50 to-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-violet-900">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600 text-white">
            <Bot size={18} />
          </div>
          {titulo}
        </div>
        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">IA · gpt-oss</span>
      </div>
      {pensando && !ehIA ? (
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-2 text-sm text-violet-800">
            <Loader2 size={16} className="animate-spin" /> A IA está escrevendo… (leva alguns segundos)
          </div>
          <div className="h-3 w-full animate-pulse rounded bg-violet-100" />
          <div className="h-3 w-5/6 animate-pulse rounded bg-violet-100" />
          <div className="h-3 w-2/3 animate-pulse rounded bg-violet-100" />
        </div>
      ) : (
        <>
          {texto && <p className="mt-3 leading-relaxed text-slate-800">{texto}</p>}
          {children}
        </>
      )}
      <p className="mt-3 text-xs text-slate-500">
        {ehIA || pensando
          ? 'Escrito por IA (modelo aberto gpt-oss-120b) a partir dos dados oficiais. Os números e o nível de risco vêm de regras técnicas, não da IA.'
          : 'IA indisponível no momento: texto padrão gerado pelas regras técnicas.'}
      </p>
    </div>
  )
}

function Bloco({ numero, titulo, children }: { numero: number; titulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-escudo text-sm font-bold text-white">{numero}</span>
        <h3 className="text-lg font-bold">{titulo}</h3>
      </div>
      {children}
    </div>
  )
}

export default function Morador({
  diag,
  carregando,
  iaPensando,
  erro,
  cenario,
  onCenario,
  onEscolher,
  onLimpar,
  presets,
}: {
  presets: Preset[]
  diag: Diagnostico | null
  carregando: boolean
  iaPensando: boolean
  erro: string | null
  cenario: Cenario
  onCenario: (c: Cenario) => void
  onEscolher: (r: ResultadoBusca) => void
  onLimpar: () => void
}) {
  const [feitos, setFeitos] = useState<Set<number>>(new Set())
  useEffect(() => setFeitos(new Set()), [diag?.domicilio.cod_unico])

  const salvarPlano = () => {
    if (!diag) return
    localStorage.setItem(CHAVE_PASSAPORTE, JSON.stringify({ ...diag, gerado_em: new Date().toISOString() }))
    window.open('/?passaporte=1', '_blank')
  }

  const presetAtual = presets.find((p) => p.c.nivel_m === cenario.nivel_m && p.c.dique_falha === cenario.dique_falha)

  if (!diag && !carregando) {
    return (
      <div className="flex h-full flex-col gap-6 overflow-y-auto p-6 [&>*]:shrink-0">
        <div>
          <div className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Passo 1 de 3</div>
          <h2 className="mt-1 text-3xl font-extrabold text-slate-900">Onde você mora?</h2>
          <p className="mt-2 text-slate-600">Digite o endereço ou toque na sua casa no mapa. Em seguida mostramos o risco, o que fazer e para onde ir.</p>
        </div>
        <Busca onEscolher={onEscolher} grande />
        {erro && <div className="rounded-xl bg-red-50 p-3 text-red-800">{erro}</div>}
        <div>
          <div className="mb-2 text-sm font-semibold text-slate-500">Experimente um exemplo:</div>
          <div className="flex flex-col gap-2">
            {EXEMPLOS.map((e) => (
              <button
                key={e.cod_unico}
                onClick={() => onEscolher(e)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left hover:border-escudo hover:bg-sky-50"
              >
                <MapPin size={16} className="text-slate-400" />
                <span className="font-medium">{e.endereco}</span>
                <span className="text-sm text-slate-500">· {e.localidade}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center text-sm">
          {['Seu endereço', 'Seu risco, explicado pela IA', 'Seu plano offline'].map((t, i) => (
            <div key={t} className={`rounded-xl p-3 ${i === 0 ? 'bg-escudo text-white' : 'bg-slate-100 text-slate-600'}`}>
              <div className="text-lg font-extrabold">{i + 1}</div>
              {t}
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (!diag) {
    return (
      <div className="flex h-full items-center justify-center gap-3 text-lg text-slate-600">
        <Loader2 className="animate-spin" /> Analisando o endereço…
      </div>
    )
  }

  const d = diag.domicilio
  const v = VEREDITO[diag.nivel_alerta]
  const total = diag.orientacao.checklist.length

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 md:p-5 [&>*]:shrink-0">
      <button onClick={onLimpar} className="flex items-center gap-1 self-start text-sm font-semibold text-escudo hover:underline">
        <ArrowLeft size={16} /> Consultar outro endereço
      </button>

      <div>
        <div className="flex items-center gap-2 text-xl font-bold">
          <MapPin size={20} className="text-slate-400" /> {d.endereco}
        </div>
        <div className="ml-7 text-slate-500">{d.localidade} · Pelotas</div>
      </div>

      <div className={`rounded-2xl bg-gradient-to-br ${v.cor} p-5 text-white shadow-lg`}>
        <div className="flex items-center gap-3">
          {v.icone}
          <div>
            <div className="text-sm font-medium opacity-90">Sua casa está em</div>
            <div className="text-3xl font-extrabold uppercase tracking-wide">{v.titulo}</div>
          </div>
        </div>
        <p className="mt-3 text-lg leading-snug">{v.frase(diag)}</p>
        <label className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-black/15 px-3 py-2 text-sm">
          <span className="opacity-90">Simulação:</span>
          <select
            value={presetAtual?.id ?? ''}
            onChange={(e) => {
              const p = presets.find((x) => x.id === e.target.value)
              if (p) onCenario(p.c)
            }}
            className="rounded-md bg-white/95 px-2 py-1 font-semibold text-slate-900"
          >
            {!presetAtual && <option value="">Canal a {dec(cenario.nivel_m)} m</option>}
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.rotulo} ({p.detalhe})
              </option>
            ))}
          </select>
        </label>
      </div>

      <CartaoIA titulo="Por que este risco?" texto={diag.orientacao.diagnostico} fonte={diag.orientacao.fonte} pensando={iaPensando} />

      <Bloco numero={1} titulo="Para onde ir">
        {diag.abrigo && (
          <div className="flex gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Building2 size={22} />
            </div>
            <div>
              <div className="text-lg font-bold leading-tight">{diag.abrigo.nome}</div>
              <div className="text-slate-600">{diag.abrigo.endereco}</div>
              <div className="mt-1 text-sm text-emerald-700">
                {metros(d.abrigo_dist_m)} daqui · terreno seguro ({dec(diag.abrigo.cota_terreno ?? 0, 1)} m) · com vaga neste cenário
              </div>
            </div>
          </div>
        )}
        {diag.ubs && (
          <div className="mt-3 flex gap-3 border-t border-slate-100 pt-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
              <Cross size={22} />
            </div>
            <div>
              <div className="text-sm font-semibold text-violet-700">Atendimento de saúde</div>
              <div className="font-bold leading-tight">{diag.ubs.nome}</div>
              <div className="text-sm text-slate-600">
                {diag.ubs.endereco} · {metros(d.ubs_dist_m)}
              </div>
            </div>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">A lista oficial de abrigos é confirmada pela Defesa Civil no momento do alerta.</p>
      </Bloco>

      <Bloco numero={2} titulo="O que fazer antes de faltar luz">
        <div className="mb-3 h-2 rounded-full bg-slate-100">
          <div className="h-2 rounded-full bg-emerald-500 transition-all" style={{ width: `${(100 * feitos.size) / Math.max(1, total)}%` }} />
        </div>
        <ul className="space-y-2">
          {diag.orientacao.checklist.map((item, i) => (
            <li key={item}>
              <button
                className="flex w-full items-start gap-3 rounded-lg p-1 text-left hover:bg-slate-50"
                onClick={() =>
                  setFeitos((s) => {
                    const n = new Set(s)
                    if (n.has(i)) n.delete(i)
                    else n.add(i)
                    return n
                  })
                }
              >
                {feitos.has(i) ? <CheckCircle2 size={22} className="shrink-0 text-emerald-600" /> : <Circle size={22} className="shrink-0 text-slate-300" />}
                <span className={feitos.has(i) ? 'text-slate-400 line-through' : ''}>{item}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-2 text-sm text-slate-500">
          {feitos.size} de {total} feitos
        </div>
      </Bloco>

      <Bloco numero={3} titulo="Salve seu plano">
        <p className="mb-3 text-slate-600">Quando a luz e a internet caírem, o plano continua no seu celular. Você também pode imprimir.</p>
        <button
          onClick={salvarPlano}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-escudo px-4 py-4 text-lg font-bold text-white shadow-lg hover:bg-sky-900"
        >
          <Download size={22} /> Salvar meu plano offline
        </button>
      </Bloco>

      <details className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
        <summary className="cursor-pointer font-semibold text-slate-700">Dados técnicos deste endereço</summary>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-slate-50 p-2">
            <div className="text-slate-500">Altura do terreno</div>
            <div className="text-base font-bold">{d.cota !== null ? `${dec(d.cota)} m` : '—'}</div>
          </div>
          <div className="rounded-lg bg-slate-50 p-2">
            <div className="text-slate-500">Protegido por dique</div>
            <div className="text-base font-bold">{d.dentro_dique === true ? 'Sim' : d.dentro_dique === false ? 'Não' : '—'}</div>
          </div>
          <div className="rounded-lg bg-slate-50 p-2">
            <div className="text-slate-500">Alagou em 2024</div>
            <div className="text-base font-bold">{d.alagado_2024 ? 'Sim' : 'Não'}</div>
          </div>
        </div>
        <div className="mt-3 font-semibold text-slate-700">Regras que definiram o nível</div>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-600">
          {diag.motivos.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
        <div className="mt-2 text-xs text-slate-500">
          {diag.cenario.descricao}. Base: {num(165896)} domicílios do Censo 2022 e relevo de 50 cm da Prefeitura.
        </div>
      </details>
    </div>
  )
}
