import L from 'leaflet'
import { Printer, Smartphone } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { CircleMarker, MapContainer, Polyline, TileLayer } from 'react-leaflet'
import type { Cenario, Diagnostico } from './api'
import { KIT_OFICIAL, NIVEL_INFO, api, dec, metros } from './api'
import { CHAVE_PASSAPORTE } from './Morador'
import { cenarioDeHoje } from './Simulador'

const TELEFONES = [
  ['Defesa Civil', '199'],
  ['Bombeiros', '193'],
  ['SAMU', '192'],
]

type Salvo = Diagnostico & { gerado_em: string }

function lerSalvo(): Salvo | null {
  const bruto = localStorage.getItem(CHAVE_PASSAPORTE)
  return bruto ? (JSON.parse(bruto) as Salvo) : null
}

export default function Passaporte() {
  const params = new URLSearchParams(window.location.search)
  const cod = params.get('cod')
  const [p, setP] = useState<Salvo | null>(lerSalvo)
  const [buscando, setBuscando] = useState(!!cod)

  // Com ?cod= e internet, atualiza o passaporte; sem internet, mantém o que está salvo.
  useEffect(() => {
    if (!cod) return
    // Sem cenário no link, o passaporte usa a previsão real de hoje.
    const temCenario = params.get('nivel') !== null || params.get('chuva') !== null
    const cenario: Promise<Cenario> = temCenario
      ? Promise.resolve({ nivel_m: Number(params.get('nivel') ?? 0), dique_falha: params.get('dique') === 'falha', chuva_mm: Number(params.get('chuva') ?? 0) })
      : api.hoje().then(cenarioDeHoje).catch(() => ({ nivel_m: 0, dique_falha: false, chuva_mm: 0 }))
    cenario
      .then((cen) => api.diagnostico({ cod_unico: Number(cod) }, cen))
      .then((d) => {
        const novo = { ...d, gerado_em: new Date().toISOString() }
        localStorage.setItem(CHAVE_PASSAPORTE, JSON.stringify(novo))
        setP(novo)
      })
      .catch(() => {})
      .finally(() => setBuscando(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cod])

  if (!p) {
    return <div className="p-8">{buscando ? 'Gerando passaporte…' : 'Nenhum passaporte salvo neste aparelho. Abra o SIPREC e gere o seu.'}</div>
  }
  const d = p.domicilio
  const info = NIVEL_INFO[p.nivel_alerta]
  const link = `${window.location.origin}/?passaporte=1&cod=${d.cod_unico}&nivel=${p.cenario.nivel_m}&chuva=${p.cenario.chuva_mm ?? 0}${p.cenario.dique_falha ? "&dique=falha" : ""}`
  const pontos: L.LatLngExpression[] = [[d.lat, d.lon]]
  if (p.abrigo) pontos.push([p.abrigo.lat, p.abrigo.lon])
  const limites = L.latLngBounds(pontos).pad(0.3)

  return (
    <div className="mx-auto max-w-3xl bg-white p-6 print:p-0">
      <div className="nao-imprimir mb-4 flex flex-wrap gap-2">
        <button onClick={() => window.print()} className="flex items-center gap-2 rounded-xl bg-marca px-4 py-2 font-semibold text-white hover:bg-marca-escuro">
          <Printer size={16} /> Imprimir ou salvar PDF
        </button>
        <div className="flex items-center gap-2 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">
          <Smartphone size={16} /> Este passaporte fica salvo no aparelho e abre sem internet.
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border-2 border-slate-800">
        <div className="flex items-center justify-between bg-escudo px-5 py-3 text-white">
          <div>
            <div className="text-xs uppercase tracking-widest opacity-80">SIPREC Pelotas · Passaporte de Preparação</div>
            <div className="text-xl font-bold">{d.endereco}</div>
            <div className="text-sm opacity-90">{d.localidade} · Pelotas/RS</div>
          </div>
          <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-white p-1"><img src="/marca/simbolo.png" alt="Logo SIPREC" className="h-full w-full" /></span>
        </div>

        <div className="grid grid-cols-[1fr_auto] gap-4 p-5">
          <div className="space-y-3">
            <div className="rounded-lg px-4 py-2 text-white" style={{ background: info.cor }}>
              <div className="text-xs uppercase opacity-90">{p.cenario.descricao}</div>
              <div className="text-2xl font-extrabold">{info.rotulo}</div>
              {p.lamina_estimada_m !== null && p.lamina_estimada_m > 0 && <div className="text-sm">Água estimada: ~{dec(p.lamina_estimada_m)} m</div>}
            </div>
            <p className="text-sm leading-relaxed">{p.orientacao.diagnostico}</p>
          </div>
          <div className="text-center">
            <QRCodeSVG value={link} size={112} />
            <div className="mt-1 w-28 text-[10px] leading-tight text-slate-500">Escaneie para ver o plano atualizado</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 px-5">
          <div className="rounded-lg border-2 border-emerald-600 p-3">
            <div className="text-xs font-bold uppercase text-emerald-700">
              {p.abrigo_confirmado ? 'Abrigo confirmado pela Defesa Civil' : 'Possível abrigo (aguardando confirmação)'}
            </div>
            <div className="font-bold">{p.abrigo?.nome ?? '—'}</div>
            <div className="text-sm">{p.abrigo?.endereco}</div>
            <div className="text-xs text-slate-600">{metros(d.abrigo_dist_m)} em linha reta</div>
          </div>
          <div className="rounded-lg border-2 border-violet-600 p-3">
            <div className="text-xs font-bold uppercase text-violet-700">Atendimento de saúde</div>
            <div className="font-bold">{p.ubs?.nome ?? '—'}</div>
            <div className="text-sm">{p.ubs?.endereco}</div>
            <div className="text-xs text-slate-600">{metros(d.ubs_dist_m)} em linha reta</div>
          </div>
        </div>

        <div className="mx-5 mt-4 h-56 overflow-hidden rounded-lg border border-slate-300">
          <MapContainer bounds={limites} zoomControl={false} dragging={false} scrollWheelZoom={false} doubleClickZoom={false} attributionControl={false} className="h-full w-full">
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            {p.abrigo && <Polyline positions={[[d.lat, d.lon], [p.abrigo.lat, p.abrigo.lon]]} pathOptions={{ color: '#059669', weight: 4, dashArray: '8 6' }} />}
            {p.abrigo && <CircleMarker center={[p.abrigo.lat, p.abrigo.lon]} radius={9} pathOptions={{ color: '#fff', weight: 2, fillColor: '#059669', fillOpacity: 1 }} />}
            <CircleMarker center={[d.lat, d.lon]} radius={9} pathOptions={{ color: '#fff', weight: 2, fillColor: info.cor, fillOpacity: 1 }} />
          </MapContainer>
        </div>

        <div className="grid grid-cols-[1.4fr_1fr] gap-4 p-5">
          <div>
            <div className="mb-1 text-sm font-bold">Faça antes de faltar luz</div>
            <ol className="space-y-1 text-sm">
              {p.orientacao.checklist.filter((c) => !/passaporte/i.test(c)).map((c) => (
                <li key={c} className="flex gap-2">
                  <span className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded border-2 border-slate-500" />
                  {c}
                </li>
              ))}
            </ol>
            <div className="mb-1 mt-3 text-sm font-bold">Mala de emergência</div>
            <div className="text-sm">{KIT_OFICIAL.itens.join(' · ')}.</div>
            <div className="mt-1 text-sm">{KIT_OFICIAL.ao_sair.join(' · ')}.</div>
            <div className="mt-1 text-[10px] text-slate-500">Fonte: {KIT_OFICIAL.fonte}</div>
          </div>
          <div>
            <div className="mb-1 text-sm font-bold">Telefones</div>
            <table className="w-full text-sm">
              <tbody>
                {TELEFONES.map(([n, t]) => (
                  <tr key={n}>
                    <td className="pr-2">{n}</td>
                    <td className="text-right font-bold tabular-nums">{t}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 rounded bg-slate-100 p-2 text-xs">
              Terreno: <b>{d.cota !== null ? `${dec(d.cota)} m` : '—'}</b> · <b>{d.dentro_dique === true ? 'Protegida pelo dique' : d.dentro_dique === false ? 'Fora da proteção do dique' : 'Dique: sem informação'}</b> · Maio/2024:{' '}
              <b>{d.alagado_2024 ? 'alagou' : 'não alagou'}</b>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 px-5 py-2 text-[10px] text-slate-500">
          Gerado em {new Date(p.gerado_em).toLocaleString('pt-BR')}. Siga sempre os avisos oficiais da Defesa Civil. Abrigo indicado por estar em terreno
          seguro; confirme a abertura com a Defesa Civil. Dados: IBGE Censo 2022, MDT Prefeitura de Pelotas (2015), Decreto 7.072/2025.
        </div>
      </div>
    </div>
  )
}
