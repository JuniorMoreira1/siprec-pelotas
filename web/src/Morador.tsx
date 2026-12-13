import { Building2, CheckSquare, Cross, FileDown, Loader2, MapPin, Search, Sparkles, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Diagnostico, ResultadoBusca } from './api'
import { NIVEL_INFO, TIPO_EQ, api, dec, metros, num } from './api'

export const CHAVE_PASSAPORTE = 'escudo:passaporte'

function Busca({ onEscolher }: { onEscolher: (r: ResultadoBusca) => void }) {
  const [q, setQ] = useState('')
  const [res, setRes] = useState<ResultadoBusca[]>([])
  const [aberto, setAberto] = useState(false)
  const t = useRef<number | undefined>(undefined)
  const escolhido = useRef(false)

  useEffect(() => {
    window.clearTimeout(t.current)
    if (escolhido.current) {
      escolhido.current = false
      return
    }
    if (q.trim().length < 3) {
      setRes([])
      return
    }
    t.current = window.setTimeout(() => {
      api.busca(q).then((r) => {
        setRes(r)
        setAberto(true)
      }).catch(() => setRes([]))
    }, 250)
  }, [q])

  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 focus-within:border-sky-600 focus-within:ring-2 focus-within:ring-sky-100">
        <Search size={18} className="text-slate-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => setAberto(true)}
          placeholder="Digite rua e número (ex.: Carlos Bordini 20)"
          className="w-full bg-transparent outline-none"
          aria-label="Buscar endereço"
        />
      </div>
      {aberto && res.length > 0 && (
        <ul className="absolute z-[1000] mt-1 max-h-72 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {res.map((r) => (
            <li key={r.cod_unico}>
              <button
                className="w-full px-3 py-2 text-left hover:bg-sky-50"
                onClick={() => {
                  onEscolher(r)
                  setAberto(false)
                  setRes([])
                  escolhido.current = true
                  setQ(r.endereco)
                }}
              >
                <div className="font-medium">{r.endereco}</div>
                <div className="text-xs text-slate-500">{r.localidade} · Pelotas</div>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1.5 text-xs text-slate-500">Ou clique no mapa. Base: 165.896 domicílios do Censo 2022 (IBGE).</p>
    </div>
  )
}

function CartaoLocal({ icone, titulo, nome, detalhe, cor }: { icone: React.ReactNode; titulo: string; nome: string; detalhe: string; cor: string }) {
  return (
    <div className="flex gap-3 rounded-lg border border-slate-200 bg-white p-3">
      <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white ${cor}`}>{icone}</div>
      <div className="min-w-0">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</div>
        <div className="font-semibold leading-tight">{nome}</div>
        <div className="text-sm text-slate-600">{detalhe}</div>
      </div>
    </div>
  )
}

export default function Morador({
  diag,
  carregando,
  iaPensando,
  erro,
  onEscolher,
}: {
  diag: Diagnostico | null
  carregando: boolean
  iaPensando: boolean
  erro: string | null
  onEscolher: (r: ResultadoBusca) => void
}) {
  const [feitos, setFeitos] = useState<Set<number>>(new Set())
  useEffect(() => setFeitos(new Set()), [diag?.domicilio.cod_unico])

  const abrirPassaporte = () => {
    if (!diag) return
    localStorage.setItem(CHAVE_PASSAPORTE, JSON.stringify({ ...diag, gerado_em: new Date().toISOString() }))
    window.open('/?passaporte=1', '_blank')
  }

  const info = diag ? NIVEL_INFO[diag.nivel_alerta] : null
  const d = diag?.domicilio

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 [&>*]:shrink-0">
      <div>
        <h2 className="text-lg font-bold text-escudo">Minha casa está em risco?</h2>
        <p className="text-sm text-slate-600">Descubra o risco do seu endereço, o que fazer antes de faltar luz e para onde ir.</p>
      </div>
      <Busca onEscolher={onEscolher} />

      {carregando && (
        <div className="flex items-center gap-2 text-slate-600">
          <Loader2 className="animate-spin" size={18} /> Analisando o endereço…
        </div>
      )}
      {erro && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{erro}</div>}

      {diag && d && info && !carregando && (
        <>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className={`${info.fundo} px-4 py-3 text-white`}>
              <div className="text-xs uppercase tracking-wider opacity-90">{diag.cenario.descricao}</div>
              <div className="text-2xl font-extrabold">{info.rotulo}</div>
              {diag.lamina_estimada_m !== null && diag.lamina_estimada_m > 0 && (
                <div className="text-sm">Água estimada no terreno: ~{dec(diag.lamina_estimada_m)} m</div>
              )}
            </div>
            <div className="space-y-2 p-4">
              <div className="flex items-start gap-2">
                <MapPin size={18} className="mt-0.5 shrink-0 text-slate-500" />
                <div>
                  <div className="font-semibold">{d.endereco}</div>
                  <div className="text-sm text-slate-500">
                    {d.localidade}
                    {d.micro_nome ? ` · microrregião ${d.micro_nome}` : ''}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-md bg-slate-50 p-2">
                  <div className="text-slate-500">Terreno</div>
                  <div className="text-base font-bold">{d.cota !== null ? `${dec(d.cota)} m` : '—'}</div>
                </div>
                <div className="rounded-md bg-slate-50 p-2">
                  <div className="text-slate-500">Dique</div>
                  <div className="text-base font-bold">{d.dentro_dique === true ? 'Dentro' : d.dentro_dique === false ? 'Fora' : '—'}</div>
                </div>
                <div className="rounded-md bg-slate-50 p-2">
                  <div className="text-slate-500">Maio/2024</div>
                  <div className="text-base font-bold">{d.alagado_2024 ? 'Alagou' : 'Não'}</div>
                </div>
              </div>
              <div className="rounded-lg bg-sky-50 p-3 text-sm leading-relaxed">
                <div className="mb-1 flex items-center gap-1 text-xs font-semibold text-sky-800">
                  <Sparkles size={14} className={iaPensando ? 'animate-pulse' : ''} />{' '}
                  {diag.orientacao.fonte.startsWith('ia')
                    ? 'Orientação gerada por IA (modelo aberto Llama, rodando localmente)'
                    : iaPensando
                      ? 'Orientação padrão · a IA está personalizando o texto…'
                      : 'Orientação'}
                </div>
                {diag.orientacao.diagnostico}
              </div>
              <details className="text-sm text-slate-600">
                <summary className="cursor-pointer font-medium text-slate-700">Por que este nível? (regras técnicas)</summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {diag.motivos.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </details>
            </div>
          </div>

          <div className="space-y-2">
            {diag.abrigo && (
              <CartaoLocal
                icone={<Building2 size={16} />}
                cor="bg-emerald-600"
                titulo="Abrigo em terreno seguro"
                nome={diag.abrigo.nome}
                detalhe={`${diag.abrigo.endereco} · ${metros(d.abrigo_dist_m)} em linha reta · terreno a ${dec(diag.abrigo.cota_terreno ?? 0, 1)} m${
                  diag.abrigo.vagas ? ` · ${num(diag.abrigo.vagas)} vagas escolares` : ''
                }`}
              />
            )}
            {diag.ubs && (
              <CartaoLocal
                icone={<Cross size={16} />}
                cor="bg-violet-600"
                titulo="UBS segura de referência"
                nome={diag.ubs.nome}
                detalhe={`${diag.ubs.endereco} · ${metros(d.ubs_dist_m)} · ${TIPO_EQ[diag.ubs.tipo]}`}
              />
            )}
            <p className="text-xs text-slate-500">{diag.aviso}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-2 font-semibold">Faça antes de faltar luz</h3>
            <ul className="space-y-1.5">
              {diag.orientacao.checklist.map((item, i) => (
                <li key={item}>
                  <button
                    className="flex w-full items-start gap-2 text-left text-sm"
                    onClick={() =>
                      setFeitos((s) => {
                        const n = new Set(s)
                        if (n.has(i)) n.delete(i)
                        else n.add(i)
                        return n
                      })
                    }
                  >
                    {feitos.has(i) ? <CheckSquare size={18} className="shrink-0 text-emerald-600" /> : <Square size={18} className="shrink-0 text-slate-400" />}
                    <span className={feitos.has(i) ? 'text-slate-400 line-through' : ''}>{item}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <button
            onClick={abrirPassaporte}
            className="flex items-center justify-center gap-2 rounded-lg bg-escudo px-4 py-3 font-semibold text-white shadow hover:bg-sky-900"
          >
            <FileDown size={18} /> Gerar Passaporte Offline
          </button>
        </>
      )}

      {!diag && !carregando && !erro && (
        <div className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
          <b>Por que agora?</b> Na Lagoa dos Patos a cheia leva de 7 a 10 dias para chegar a Pelotas. É o tempo de se preparar com luz e internet, e de guardar
          o plano no celular para quando a rede cair.
        </div>
      )}
    </div>
  )
}
