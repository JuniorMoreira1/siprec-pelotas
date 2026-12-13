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

export type Camada = 'cota02' | 'cota24' | 'alagadas' | 'risco' | 'abrigos' | 'ubs'

export const CAMADAS: { id: Camada; rotulo: string; cor: string }[] = [
  { id: 'cota02', rotulo: 'Cota 0–2 m (Decreto 7.072)', cor: '#f97316' },
  { id: 'cota24', rotulo: 'Cota 2–4 m (Decreto 7.072)', cor: '#facc15' },
  { id: 'alagadas', rotulo: 'Alagado em maio/2024', cor: '#2563eb' },
  { id: 'risco', rotulo: 'Mapa de risco 07/05/2024', cor: '#dc2626' },
  { id: 'abrigos', rotulo: 'Escolas em terreno seguro', cor: '#059669' },
  { id: 'ubs', rotulo: 'UBS', cor: '#7c3aed' },
]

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

const corOcupacao = (o: number | null) =>
  o === null ? '#64748b' : o > 1 ? '#b91c1c' : o > 0.8 ? '#d97706' : '#059669'

export default function Mapa({
  visiveis,
  equipamentos,
  diag,
  situacao,
  onClick,
}: {
  visiveis: Set<Camada>
  equipamentos: Equipamento[]
  diag: Diagnostico | null
  situacao?: Situacao | null
  onClick?: (lat: number, lon: number) => void
}) {
  const cotas = useGeo('cotas_decreto')
  const alagadas = useGeo('alagadas_2024')
  const risco = useGeo('risco_0705')
  const abrigos = equipamentos.filter((e) => e.seguro && e.tipo.startsWith('escola'))
  const ubs = equipamentos.filter((e) => e.tipo === 'ubs')

  return (
    <MapContainer center={[-31.765, -52.33]} zoom={13} className="h-full w-full" preferCanvas>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Clique onClick={onClick} />
      <Enquadrar diag={diag} />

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
              <Tooltip permanent direction="top">Abrigo: {diag.abrigo.nome}</Tooltip>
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
            <Tooltip permanent direction="top">{diag.domicilio.endereco}</Tooltip>
          </CircleMarker>
        </>
      )}
    </MapContainer>
  )
}
