import type { FeatureCollection } from 'geojson'
import L from 'leaflet'
import { useEffect, useState } from 'react'
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import type { Diagnostico, Equipamento, Situacao } from './api'
import { NIVEL_INFO, TIPO_EQ, dec, num } from './api'

export type Foco = { lat: number; lon: number; zoom: number; t: number }

export type Camada = 'cota02' | 'cota24' | 'alagadas' | 'arroios' | 'risco' | 'abrigos' | 'ubs'

export const CAMADAS: { id: Camada; rotulo: string; cor: string; forma: 'area' | 'ponto' | 'linha' }[] = [
  { id: 'cota02', rotulo: 'Terreno muito baixo (0 a 2 m)', cor: '#f97316', forma: 'area' },
  { id: 'cota24', rotulo: 'Terreno baixo (2 a 4 m)', cor: '#facc15', forma: 'area' },
  { id: 'alagadas', rotulo: 'Alagou em maio/2024', cor: '#3b82f6', forma: 'area' },
  { id: 'arroios', rotulo: 'Arroios, sangas e canais', cor: '#0284c7', forma: 'linha' },
  { id: 'risco', rotulo: 'Mapa de risco de 07/05/2024', cor: '#dc2626', forma: 'linha' },
  { id: 'abrigos', rotulo: 'Escolas-abrigo seguras', cor: '#059669', forma: 'ponto' },
  { id: 'ubs', rotulo: 'Postos de saúde (UBS)', cor: '#7c3aed', forma: 'ponto' },
]

function Legenda({ visiveis, onAlternar, modo }: { visiveis: Set<Camada>; onAlternar?: (c: Camada) => void; modo: 'morador' | 'defesa' }) {
  const [aberta, setAberta] = useState(() => window.innerWidth >= 768)
  return (
    <div className="absolute bottom-6 left-3 z-[1000] w-64 max-w-[calc(100%-1.5rem)] rounded-xl sm:w-72 bg-white/95 p-3 text-sm shadow-lg">
      <button onClick={() => setAberta((v) => !v)} className="flex w-full items-center justify-between font-bold">
        Legenda do mapa <span className="text-xs text-slate-400">{aberta ? 'ocultar' : 'mostrar'}</span>
      </button>
      {aberta && (
        <div className="mt-2 space-y-1">
          {CAMADAS.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={visiveis.has(c.id)} onChange={() => onAlternar?.(c.id)} className="h-3.5 w-3.5" />
              <span
                className={`inline-block h-3.5 w-3.5 shrink-0 ${c.forma === 'ponto' ? 'rounded-full' : 'rounded-sm'}`}
                style={c.forma === 'linha' ? { border: `2px solid ${c.cor}`, borderRadius: c.id === 'arroios' ? 0 : undefined, height: c.id === 'arroios' ? 3 : undefined } : { background: c.cor, opacity: c.forma === 'area' ? 0.7 : 1 }}
              />
              <span className={visiveis.has(c.id) ? '' : 'text-slate-400'}>{c.rotulo}</span>
            </label>
          ))}
          {modo === 'defesa' && (
            <div className="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span className="inline-block h-3.5 w-3.5 rounded-full bg-emerald-600" />
                <span className="inline-block h-3.5 w-3.5 rounded-full bg-amber-500" />
                <span className="inline-block h-3.5 w-3.5 rounded-full bg-red-700" /> Abrigo: com folga, quase cheio, lotado
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="inline-block h-3.5 w-3.5 rounded-full border-[3px] border-red-700" /> UBS ou escola que vai alagar
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

type GJ = FeatureCollection

function useGeo(nome: string) {
  const [dados, setDados] = useState<GJ | null>(null)
  useEffect(() => {
    fetch(`/data/${nome}.geojson`).then((r) => r.json()).then(setDados).catch(() => setDados(null))
  }, [nome])
  return dados
}

const filtrar = (fc: GJ, faixa: string): GJ => ({ ...fc, features: fc.features.filter((f) => f.properties?.faixa === faixa) })

function Clique({ onClick }: { onClick?: (lat: number, lon: number) => void }) {
  useMapEvents({ click: (e) => onClick?.(e.latlng.lat, e.latlng.lng) })
  return null
}

function Enquadrar({ diag }: { diag: Diagnostico | null }) {
  const map = useMap()
  useEffect(() => {
    if (!diag) return
    const pts: L.LatLngExpression[] = [[diag.domicilio.lat, diag.domicilio.lon]]
    if (diag.abrigo) pts.push([diag.abrigo.lat, diag.abrigo.lon])
    if (diag.ubs) pts.push([diag.ubs.lat, diag.ubs.lon])
    map.flyToBounds(L.latLngBounds(pts).pad(0.35), { duration: 0.8, maxZoom: 16 })
  }, [diag, map])
  return null
}

/** Quando a área do mapa muda de tamanho (layout, celular, A+), o Leaflet precisa recalcular. */
function Redimensionar() {
  const map = useMap()
  useEffect(() => {
    const el = map.getContainer()
    const ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(el)
    return () => ro.disconnect()
  }, [map])
  return null
}

function Focar({ foco }: { foco: Foco | null }) {
  const map = useMap()
  useEffect(() => {
    if (foco) map.flyTo([foco.lat, foco.lon], foco.zoom, { duration: 0.8 })
  }, [foco, map])
  return null
}

const corOcupacao = (o: number | null) =>
  o === null ? '#64748b' : o > 1 ? '#b91c1c' : o > 0.8 ? '#d97706' : '#059669'

export default function Mapa({
  visiveis,
  equipamentos,
  diag,
  situacao,
  modo = 'morador',
  foco = null,
  canaisAlerta = [],
  onClick,
  onAlternar,
}: {
  foco?: Foco | null
  /** Canais em atenção ou com risco de transbordar hoje: destacados no mapa com o nome. */
  canaisAlerta?: { nome: string; nomes_osm: string[]; estado: 'ATENCAO' | 'TRANSBORDA' }[]
  visiveis: Set<Camada>
  equipamentos: Equipamento[]
  diag: Diagnostico | null
  situacao?: Situacao | null
  modo?: 'morador' | 'defesa'
  onClick?: (lat: number, lon: number) => void
  onAlternar?: (c: Camada) => void
}) {
  const cotas = useGeo('cotas_decreto')
  const alagadas = useGeo('alagadas_2024')
  const risco = useGeo('risco_0705')
  const arroios = useGeo('arroios')
  const abrigos = equipamentos.filter((e) => e.seguro && e.tipo.startsWith('escola'))
  const ubs = equipamentos.filter((e) => e.tipo === 'ubs')

  return (
    <div className="relative h-full w-full">
    <Legenda visiveis={visiveis} onAlternar={onAlternar} modo={modo} />
    {modo === 'morador' && !diag && (
      <div className="pointer-events-none absolute left-1/2 top-4 z-[1000] -translate-x-1/2 whitespace-nowrap rounded-full bg-escudo px-4 py-2 text-sm font-semibold text-white shadow-lg">
        Toque na sua casa no mapa
      </div>
    )}
    <MapContainer center={[-31.765, -52.33]} zoom={13} className="h-full w-full" preferCanvas>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Clique onClick={onClick} />
      <Enquadrar diag={diag} />
      <Focar foco={foco} />
      <Redimensionar />

      {cotas && visiveis.has('cota24') && (
        <GeoJSON
          key="c24"
          data={filtrar(cotas, '2-4m')}
          style={{ color: '#ca8a04', weight: 0.5, fillColor: '#facc15', fillOpacity: 0.3 }}
          interactive={false}
        />
      )}
      {cotas && visiveis.has('cota02') && (
        <GeoJSON
          key="c02"
          data={filtrar(cotas, '0-2m')}
          style={{ color: '#ea580c', weight: 0.5, fillColor: '#f97316', fillOpacity: 0.4 }}
          interactive={false}
        />
      )}
      {risco && visiveis.has('risco') && (
        <GeoJSON
          key="risco"
          data={risco}
          style={(f) => ({
            color: '#dc2626',
            weight: 1.5,
            dashArray: f?.properties?.categoria === 'Alerta' ? '4 4' : undefined,
            fillOpacity: 0.05,
          })}
          interactive={false}
        />
      )}
      {arroios && visiveis.has('arroios') && (
        <GeoJSON
          key="arroios"
          data={arroios}
          style={{ color: '#0284c7', weight: 2, opacity: 0.8 }}
          onEachFeature={(f, layer) => layer.bindTooltip(String(f.properties?.nome ?? ''), { sticky: true })}
        />
      )}
      {arroios && modo === 'defesa' && canaisAlerta.length > 0 && (
        <GeoJSON
          key={'alerta-' + canaisAlerta.map((c) => c.nome + c.estado).join()}
          data={
            {
              ...arroios,
              features: arroios.features.filter((f) => canaisAlerta.some((c) => c.nomes_osm.includes(String(f.properties?.nome)))),
            } as GJ
          }
          style={(f) => {
            const c = canaisAlerta.find((x) => x.nomes_osm.includes(String(f?.properties?.nome)))
            return { color: c?.estado === 'TRANSBORDA' ? '#dc2626' : '#f59e0b', weight: 6, opacity: 0.9 }
          }}
          onEachFeature={(() => {
            const rotulados = new Set<string>()
            return (f, layer) => {
              const c = canaisAlerta.find((x) => x.nomes_osm.includes(String(f.properties?.nome)))
              if (!c) return
              const txt = `${c.nome}: ${c.estado === 'TRANSBORDA' ? 'pode transbordar' : 'atenção'}`
              layer.bindTooltip(txt, { permanent: !rotulados.has(c.nome), direction: 'top', className: 'font-semibold' })
              rotulados.add(c.nome)
            }
          })()}
        />
      )}
      {alagadas && visiveis.has('alagadas') && (
        <GeoJSON
          key="alag"
          data={alagadas}
          style={{ color: '#1d4ed8', weight: 1, fillColor: '#3b82f6', fillOpacity: 0.25 }}
          onEachFeature={(f, layer) => {
            const p = f.properties ?? {}
            layer.bindTooltip(`<b>${p.nome}</b>${p.relato ? `<br/><span style="font-size:11px">${p.relato.slice(0, 180)}</span>` : ''}`, {
              sticky: true,
              className: 'max-w-xs whitespace-normal',
            })
          }}
        />
      )}

      {visiveis.has('abrigos') &&
        !situacao &&
        abrigos.map((e) => (
          <CircleMarker key={e.id} center={[e.lat, e.lon]} radius={5} pathOptions={{ color: '#fff', weight: 1, fillColor: '#059669', fillOpacity: 1 }}>
            <Tooltip>
              <b>{e.nome}</b>
              <br />
              {TIPO_EQ[e.tipo]} · terreno a {e.cota_terreno !== null ? dec(e.cota_terreno, 1) : '?'} m
              {e.vagas ? ` · ${num(e.vagas)} vagas` : ''}
            </Tooltip>
          </CircleMarker>
        ))}
      {visiveis.has('ubs') &&
        ubs.map((e) => (
          <CircleMarker
            key={e.id}
            center={[e.lat, e.lon]}
            radius={4}
            pathOptions={{ color: '#fff', weight: 1, fillColor: e.seguro ? '#7c3aed' : '#e11d48', fillOpacity: 1 }}
          >
            <Tooltip>
              <b>{e.nome}</b>
              <br />
              {e.seguro ? 'Terreno seguro' : 'Área exposta'} · terreno a {e.cota_terreno !== null ? dec(e.cota_terreno, 1) : '?'} m
            </Tooltip>
          </CircleMarker>
        ))}

      {situacao?.equipamentos_atingidos.map((e) => (
        <CircleMarker key={`at-${e.id}`} center={[e.lat, e.lon]} radius={8} pathOptions={{ color: '#b91c1c', weight: 3, fillOpacity: 0 }}>
          <Tooltip>
            <b>{e.nome}</b> será atingido: lâmina estimada de {dec(e.lamina_estimada_m)} m
          </Tooltip>
        </CircleMarker>
      ))}
      {situacao?.abrigos.map((a) => (
        <CircleMarker
          key={`ab-${a.id}`}
          center={[a.lat, a.lon]}
          radius={Math.min(26, 5 + Math.sqrt(a.pessoas_estimadas) / 2.2)}
          pathOptions={{ color: '#fff', weight: 1.5, fillColor: corOcupacao(a.ocupacao), fillOpacity: 0.85 }}
        >
          <Tooltip>
            <b>{a.nome}</b>: {num(a.pessoas_estimadas)} pessoas
          </Tooltip>
          <Popup>
            <b>{a.nome}</b>
            <br />
            {num(a.pessoas_estimadas)} pessoas estimadas · capacidade {a.capacidade_estimada ? num(a.capacidade_estimada) : '?'}
            <br />
            Ocupação: {a.ocupacao !== null ? `${Math.round(a.ocupacao * 100)}%` : '—'}
          </Popup>
        </CircleMarker>
      ))}

      {diag && (
        <>
          {diag.abrigo && (
            <Polyline
              positions={[[diag.domicilio.lat, diag.domicilio.lon], [diag.abrigo.lat, diag.abrigo.lon]]}
              pathOptions={{ color: '#059669', weight: 4, dashArray: '8 6' }}
            />
          )}
          {diag.ubs && (
            <Polyline
              positions={[[diag.domicilio.lat, diag.domicilio.lon], [diag.ubs.lat, diag.ubs.lon]]}
              pathOptions={{ color: '#7c3aed', weight: 3, dashArray: '2 6' }}
            />
          )}
          {diag.abrigo && (
            <CircleMarker center={[diag.abrigo.lat, diag.abrigo.lon]} radius={10} pathOptions={{ color: '#fff', weight: 2, fillColor: '#059669', fillOpacity: 1 }}>
              <Tooltip permanent direction="top">Abrigo seguro</Tooltip>
            </CircleMarker>
          )}
          {diag.ubs && (
            <CircleMarker center={[diag.ubs.lat, diag.ubs.lon]} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: '#7c3aed', fillOpacity: 1 }}>
              <Tooltip direction="bottom">{diag.ubs.nome}</Tooltip>
            </CircleMarker>
          )}
          <CircleMarker
            center={[diag.domicilio.lat, diag.domicilio.lon]}
            radius={11}
            pathOptions={{ color: '#fff', weight: 3, fillColor: NIVEL_INFO[diag.nivel_alerta].cor, fillOpacity: 1 }}
          >
            <Tooltip permanent direction="top">Sua casa</Tooltip>
          </CircleMarker>
        </>
      )}
    </MapContainer>
    </div>
  )
}
