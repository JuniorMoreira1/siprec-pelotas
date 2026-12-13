import {
  AlertTriangle,
  Bot,
  Building2,
  Check,
  Copy,
  Eye,
  FileSpreadsheet,
  Gauge,
  Home,
  Link2,
  Loader2,
  Printer,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Siren,
  SlidersHorizontal,
  Users,
  ZoomIn,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AbrigoCandidato, Abrigos, Boletim, Cenario, Hoje, Situacao } from './api'
import { TIPO_EQ, api, dec, num, situacaoCanal } from './api'
import { CartaoIA } from './Morador'
import PainelHoje from './PainelHoje'
import Simulador, { EXEMPLO_2024 } from './Simulador'

type Aba = 'hoje' | 'simular'

const ESTADO = {
  NORMAL: { rotulo: 'Normal', cor: 'bg-emerald-600', icone: <ShieldCheck size={28} /> },
  OBSERVACAO: { rotulo: 'Em observação', cor: 'bg-amber-500', icone: <Eye size={28} /> },
  ALERTA: { rotulo: 'Alerta', cor: 'bg-red-600', icone: <Siren size={28} /> },
}

function Kpi({ icone, rotulo, valor, detalhe, destaque }: { icone: React.ReactNode; rotulo: string; valor: string; detalhe?: string; destaque?: boolean }) {
  return (
    <div className={`rounded-2xl border p-3 ${destaque ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-white'}`}>
      <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-600">
        {icone} {rotulo}
      </div>
      <div className={`mt-0.5 text-2xl font-extrabold tabular-nums ${destaque ? 'text-red-700' : 'text-slate-900'}`}>{valor}</div>
      {detalhe && <div className="text-sm text-slate-600">{detalhe}</div>}
    </div>
  )
}

function Secao({ titulo, children, aberta = true, acao }: { titulo: string; children: React.ReactNode; aberta?: boolean; acao?: React.ReactNode }) {
  return (
    <details open={aberta} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <summary className="cursor-pointer text-lg font-bold">{titulo}</summary>
      <div className="mt-3">{children}</div>
      {acao}
    </details>
  )
}

/** Número principal + indicadores do cenário. */
function Resultado({ s, titulo }: { s: Situacao; titulo: string }) {
  return (
    <>
      <div className={`rounded-2xl p-5 text-white shadow-lg ${s.cenario.dique_falha ? 'bg-gradient-to-br from-red-600 to-red-800' : 'bg-gradient-to-br from-escudo to-sky-800'}`}>
        <div className="font-semibold opacity-90">{titulo}</div>
        <div className="text-sm opacity-80">{s.cenario.descricao}</div>
        {s.domicilios_atingidos === 0 ? (
          <div className="mt-2 text-2xl font-extrabold">Nenhuma casa atingida</div>
        ) : (
          <>
            <div className="mt-1 text-4xl font-extrabold tabular-nums">{num(s.domicilios_atingidos)} casas</div>
            <div className="text-lg">
              atingidas · cerca de <b>{num(s.pessoas_estimadas)}</b> pessoas
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
              {[
                ['só pela cheia do canal', s.atingidos_so_canal],
                ['só pelos arroios (chuva)', s.atingidos_so_arroios],
                ['pelos dois', s.atingidos_pelos_dois],
              ].map(([r, v]) => (
                <div key={r as string} className="rounded-lg bg-white/15 px-3 py-2">
                  <div className="opacity-90 leading-tight">{r}</div>
                  <div className="text-xl font-bold tabular-nums">{num(v as number)}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      {s.domicilios_atingidos > 0 && (
        <div className="grid grid-cols-2 gap-2">
          <Kpi icone={<Home size={15} />} rotulo="Com mais de 50 cm de água" valor={num(s.domicilios_criticos)} detalhe="casas" destaque />
          <Kpi icone={<Users size={15} />} rotulo="Vão precisar de abrigo" valor={num(s.pessoas_em_abrigo_publico)} detalhe="pessoas (estimativa)" />
          <Kpi
            icone={<Building2 size={15} />}
            rotulo="Sem vaga em abrigo"
            valor={num(s.pessoas_sem_vaga)}
            detalhe={`pessoas · ${s.abrigos_superlotados} abrigo(s) lotado(s)`}
            destaque={s.pessoas_sem_vaga > 0}
          />
          <Kpi
            icone={<ShieldAlert size={15} />}
            rotulo="Alagam se o dique falhar"
            valor={s.cenario.dique_falha ? '—' : num(s.domicilios_que_dependem_do_dique)}
            detalhe={s.cenario.dique_falha ? 'o dique já falhou neste cenário' : 'casas a mais'}
          />
        </div>
      )}
    </>
  )
}

function CartaoBoletim({ boletim, gerando }: { boletim: Boletim | null; gerando: boolean }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <CartaoIA titulo="Boletim e o que fazer agora" pensando={gerando} fonte={boletim?.fonte} texto={boletim?.resumo} tecnico>
      {boletim && (
        <>
          <div className="mt-3 text-lg font-bold text-violet-900">Prioridades para as próximas 48 horas</div>
          <ol className="mt-1 list-decimal space-y-1.5 pl-5 text-lg text-slate-800">
            {boletim.prioridades.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ol>
          <div className="mt-3 font-bold text-violet-900">SMS sugerido para a população</div>
          <div className="mt-1 flex items-start gap-2 rounded-xl bg-white p-3 ring-1 ring-violet-200">
            <span className="flex-1">{boletim.sms}</span>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(boletim.sms)
                setCopiado(true)
                window.setTimeout(() => setCopiado(false), 1500)
              }}
              className="flex shrink-0 items-center gap-1 rounded-lg bg-violet-100 px-2.5 py-1.5 text-sm font-semibold text-violet-800"
            >
              {copiado ? <Check size={14} /> : <Copy size={14} />} {copiado ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        </>
      )}
    </CartaoIA>
  )
}

const foraDasMicros = (m: { codigo: string; nome: string }) => m.codigo === '—' || m.nome === 'Sem microrregião'

function Listas({ s, onFocar }: { s: Situacao; onFocar: (lat: number, lon: number, zoom?: number) => void }) {
  const [todos, setTodos] = useState(false)
  const maxMicro = Math.max(1, ...s.por_microrregiao.map((m) => m.domicilios))
  // Casas fora das microrregiões mapeadas pela Prefeitura vão para o fim, com nome claro.
  const ordenados = [
    ...s.por_microrregiao.filter((m) => !foraDasMicros(m)),
    ...s.por_microrregiao.filter(foraDasMicros).map((m) => ({ ...m, nome: 'Área rural ou fora das microrregiões' })),
  ]
  const bairros = todos ? ordenados : ordenados.slice(0, 8)
  const abrigos = s.abrigos.filter((a) => a.pessoas_estimadas > 0)
  return (
    <>
      {s.equipamentos_atingidos.length > 0 && (
        <Secao titulo={`${s.equipamentos_atingidos.length} UBS e escolas a evacuar`}>
          <ul className="space-y-1">
            {[...s.equipamentos_atingidos]
              .sort((a, b) => b.lamina_estimada_m - a.lamina_estimada_m)
              .map((e) => (
                <li key={e.id}>
                  <button onClick={() => onFocar(e.lat, e.lon, 16)} className="flex w-full justify-between gap-2 rounded-lg p-1.5 text-left hover:bg-red-50">
                    <span className="flex items-start gap-1.5">
                      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-red-600" />
                      <span>
                        <b>{e.nome}</b>
                        <span className="block text-sm text-slate-600">
                          {TIPO_EQ[e.tipo]} · água do {e.causa === 'arroio' ? 'arroio' : 'canal'}
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-red-700">{e.lamina_estimada_m < 0.1 ? 'água chega ao local' : `${dec(e.lamina_estimada_m, 1)} m`}</span>
                  </button>
                </li>
              ))}
          </ul>
        </Secao>
      )}

      {s.por_microrregiao.length > 0 && (
        <Secao titulo="Bairros mais atingidos">
          <p className="mb-2 flex items-center gap-1 text-sm text-slate-600">
            <ZoomIn size={14} /> Toque no bairro para ver no mapa.
          </p>
          <ul className="space-y-1">
            {bairros.map((m) => (
              <li key={m.codigo + m.nome}>
                <button onClick={() => onFocar(m.lat, m.lon, 15)} className="w-full rounded-lg p-1.5 text-left hover:bg-sky-50">
                  <div className="flex justify-between">
                    <span className="font-medium">{m.nome}</span>
                    <span className="tabular-nums text-slate-700">{num(m.domicilios)} casas</span>
                  </div>
                  <div className="mt-0.5 h-2 rounded bg-slate-100">
                    <div className="h-2 rounded bg-sky-700" style={{ width: `${(100 * m.domicilios) / maxMicro}%` }} />
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {s.por_microrregiao.length > 8 && (
            <button onClick={() => setTodos((v) => !v)} className="mt-2 font-semibold text-escudo hover:underline">
              {todos ? 'Mostrar menos' : `Ver todos os ${s.por_microrregiao.length} bairros`}
            </button>
          )}
        </Secao>
      )}

      {abrigos.length > 0 && (
        <Secao titulo="Abrigos: quantas pessoas cada um recebe">
          <p className="mb-2 text-sm text-slate-600">Cada família vai para o abrigo seguro mais próximo que ainda tem vaga. Verde: com folga · laranja: quase cheio · vermelho: lotado.</p>
          <ul className="space-y-1">
            {abrigos.map((a) => {
              const o = a.ocupacao ?? 0
              const cor = o > 1 ? 'bg-red-600' : o > 0.8 ? 'bg-amber-500' : 'bg-emerald-600'
              return (
                <li key={a.id}>
                  <button onClick={() => onFocar(a.lat, a.lon, 16)} className="w-full rounded-lg p-1.5 text-left hover:bg-sky-50">
                    <div className="flex justify-between gap-2">
                      <span className="leading-tight">{a.nome}</span>
                      <span className="shrink-0 tabular-nums text-slate-700">
                        {num(a.pessoas_estimadas)} / {a.capacidade_estimada ? num(a.capacidade_estimada) : '?'}
                      </span>
                    </div>
                    <div className="mt-0.5 h-2 rounded bg-slate-100">
                      <div className={`h-2 rounded ${cor}`} style={{ width: `${Math.min(100, o * 100)}%` }} />
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        </Secao>
      )}
    </>
  )
}

// ---------------------------------------------------------------- exportações
const esc = (t: unknown) => String(t ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] as string)

function imprimir(s: Situacao, boletim: Boletim | null) {
  const w = window.open('', '_blank')
  if (!w) return
  const agora = new Date().toLocaleString('pt-BR')
  const linhas = (xs: string[]) => xs.join('')
  w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório — SIPREC Pelotas</title>
<style>body{font-family:system-ui,sans-serif;margin:24px;color:#0f172a;font-size:15px}h1{margin:0}h2{margin-top:22px;border-bottom:2px solid #0c4a6e;padding-bottom:4px}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #cbd5e1;padding:5px 8px;text-align:left}th{background:#f1f5f9}.n{text-align:right}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px}.k{border:1px solid #cbd5e1;border-radius:8px;padding:8px}.k b{font-size:22px;display:block}
@media print{button{display:none}}</style></head><body>
<button onclick="print()" style="float:right;font-size:16px;padding:8px 14px">Imprimir</button>
<h1>SIPREC Pelotas — Relatório de cenário</h1><div>Gerado em ${esc(agora)} · ${esc(s.cenario.descricao)}</div>
<div class="kpis"><div class="k">Casas atingidas<b>${num(s.domicilios_atingidos)}</b></div><div class="k">Pessoas<b>${num(s.pessoas_estimadas)}</b></div>
<div class="k">Precisam de abrigo<b>${num(s.pessoas_em_abrigo_publico)}</b></div><div class="k">Sem vaga<b>${num(s.pessoas_sem_vaga)}</b></div></div>
${boletim ? `<h2>Boletim</h2><p>${esc(boletim.resumo)}</p><ol>${linhas(boletim.prioridades.map((p) => `<li>${esc(p)}</li>`))}</ol><p><b>SMS:</b> ${esc(boletim.sms)}</p>` : ''}
${s.equipamentos_atingidos.length ? `<h2>UBS e escolas a evacuar</h2><table><tr><th>Nome</th><th>Tipo</th><th>Causa</th><th class="n">Água (m)</th></tr>${linhas(
    s.equipamentos_atingidos.map((e) => `<tr><td>${esc(e.nome)}</td><td>${esc(TIPO_EQ[e.tipo])}</td><td>${e.causa}</td><td class="n">${dec(e.lamina_estimada_m, 1)}</td></tr>`),
  )}</table>` : ''}
<h2>Bairros atingidos</h2><table><tr><th>Bairro</th><th class="n">Casas</th></tr>${linhas(s.por_microrregiao.map((m) => `<tr><td>${esc(m.nome)}</td><td class="n">${num(m.domicilios)}</td></tr>`))}</table>
<h2>Abrigos</h2><table><tr><th>Abrigo</th><th class="n">Pessoas</th><th class="n">Capacidade</th></tr>${linhas(
    s.abrigos.filter((a) => a.pessoas_estimadas > 0).map((a) => `<tr><td>${esc(a.nome)}</td><td class="n">${num(a.pessoas_estimadas)}</td><td class="n">${a.capacidade_estimada ? num(a.capacidade_estimada) : '?'}</td></tr>`),
  )}</table>
<p style="font-size:12px;color:#475569;margin-top:20px">Estimativas do SIPREC a partir do relevo, do Censo 2022 e da previsão do tempo. A lista oficial de abrigos é definida pela Defesa Civil.</p>
</body></html>`)
  w.document.close()
}

function baixarCsv(s: Situacao) {
  const q = (t: unknown) => `"${String(t ?? '').replace(/"/g, '""')}"`
  const linhas = [
    ['Cenário', s.cenario.descricao].map(q).join(';'),
    '',
    ['tipo', 'nome', 'casas_ou_pessoas', 'capacidade', 'agua_m', 'lat', 'lon'].join(';'),
    ...s.por_microrregiao.map((m) => ['bairro', m.nome, m.domicilios, '', '', m.lat, m.lon].map(q).join(';')),
    ...s.equipamentos_atingidos.map((e) => ['evacuar_' + e.tipo, e.nome, '', '', String(e.lamina_estimada_m).replace('.', ','), e.lat, e.lon].map(q).join(';')),
    ...s.abrigos.filter((a) => a.pessoas_estimadas > 0).map((a) => ['abrigo', a.nome, a.pessoas_estimadas, a.capacidade_estimada ?? '', '', a.lat, a.lon].map(q).join(';')),
  ]
  const blob = new Blob(['﻿' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `siprec-pelotas-cenario-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

function Acoes({ s, boletim, cenario }: { s: Situacao; boletim: Boletim | null; cenario: Cenario }) {
  const [copiado, setCopiado] = useState(false)
  const link = `${window.location.origin}/?aba=defesa&nivel=${cenario.nivel_m}&chuva=${cenario.chuva_mm}${cenario.dique_falha ? '&dique=falha' : ''}`
  const btn = 'flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl bg-white px-2 py-2 text-sm font-bold text-escudo ring-1 ring-slate-300 hover:bg-sky-50'
  return (
    <div className="grid grid-cols-3 gap-2">
      <button onClick={() => imprimir(s, boletim)} className={btn}>
        <Printer size={20} /> Imprimir
      </button>
      <button onClick={() => baixarCsv(s)} className={btn}>
        <FileSpreadsheet size={20} /> Planilha (CSV)
      </button>
      <button
        onClick={() => {
          navigator.clipboard?.writeText(link)
          setCopiado(true)
          window.setTimeout(() => setCopiado(false), 1500)
        }}
        className={btn}
      >
        {copiado ? <Check size={20} /> : <Link2 size={20} />} {copiado ? 'Link copiado' : 'Copiar link'}
      </button>
    </div>
  )
}

/** A Defesa Civil marca quais abrigos vão abrir. Até lá, a população vê "possível abrigo". */
/** Distância aproximada em metros (suficiente para ordenar escolas perto de um bairro). */
function distM(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const dx = (a.lon - b.lon) * 94_400
  const dy = (a.lat - b.lat) * 110_540
  return Math.hypot(dx, dy)
}

function ConfirmarAbrigos({
  s,
  onConfirmados,
  onFocar,
}: {
  s: Situacao | null
  onConfirmados: () => void
  onFocar: (lat: number, lon: number, zoom?: number) => void
}) {
  const [dados, setDados] = useState<Abrigos | null>(null)
  const [aberto, setAberto] = useState(false)
  const [marcados, setMarcados] = useState<Set<string>>(new Set())
  const [filtro, setFiltro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const carregar = () =>
    api
      .abrigos()
      .then((d) => {
        setDados(d)
        setMarcados(new Set(d.confirmados))
      })
      .catch(() => setDados(null))
  // Recarrega quando o cenário muda (outra leitura da régua, outra chuva).
  useEffect(() => {
    carregar()
  }, [s?.cenario.nivel_m, s?.cenario.chuva_mm])

  const salvar = (ids: string[]) => {
    setSalvando(true)
    api
      .confirmarAbrigos(ids)
      .then(() => carregar())
      .then(() => {
        setAberto(false)
        onConfirmados()
      })
      .finally(() => setSalvando(false))
  }

  if (!dados) return null
  const conf = dados.candidatos.filter((a) => a.confirmado)
  const semVaga = s?.pessoas_sem_vaga ?? 0
  // Faltam vagas nos abrigos confirmados: sugere as escolas seguras mais perto dos bairros mais atingidos.
  const sugestoes: AbrigoCandidato[] = []
  if (conf.length && semVaga > 0 && s) {
    let cobre = 0
    const livres = dados.candidatos.filter((a) => !a.confirmado)
    for (const b of s.por_microrregiao.filter((m) => m.lat != null).slice(0, 4)) {
      for (const a of [...livres].sort((x, y) => distM(x, b) - distM(y, b)).slice(0, 3)) {
        if (cobre >= semVaga || sugestoes.length >= 6) break
        if (!sugestoes.includes(a)) {
          sugestoes.push(a)
          cobre += a.capacidade_estimada
        }
      }
    }
  }
  const borda = semVaga > 0 ? 'border-red-500' : conf.length ? 'border-emerald-500' : 'border-amber-400'

  const vagas = conf.reduce((t, a) => t + a.capacidade_estimada, 0)
  const f = filtro.trim().toLowerCase()
  const lista = dados.candidatos.filter((a) => !f || `${a.nome} ${a.bairro ?? ''} ${a.endereco}`.toLowerCase().includes(f))
  const porBairro = lista.reduce<Record<string, AbrigoCandidato[]>>((acc, a) => {
    ;(acc[a.bairro ?? 'Outros'] ??= []).push(a)
    return acc
  }, {})
  const alternar = (id: string) =>
    setMarcados((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <div className={`rounded-2xl border-2 bg-white p-4 shadow-sm ${borda}`}>
      <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
        <Building2 size={20} /> Abrigos que vão abrir
      </div>
      {conf.length ? (
        <p className="mt-1 text-slate-800">
          <b className="text-emerald-700">{conf.length} abrigo(s) confirmado(s)</b> · cerca de {num(vagas)} vagas. A população já vê o abrigo confirmado mais
          perto de casa.
        </p>
      ) : (
        <p className="mt-1 text-slate-800">
          <b className="text-amber-700">Nenhum abrigo confirmado.</b> A população vê o local seguro mais próximo como <b>possível abrigo</b>, aguardando
          confirmação.
        </p>
      )}
      {semVaga > 0 && (
        <div className="mt-2 rounded-xl bg-red-50 p-3 text-red-900">
          <b>Faltam vagas para cerca de {num(semVaga)} pessoas.</b>{' '}
          {conf.length ? 'Confirme mais abrigos perto dos bairros mais atingidos:' : 'Mesmo abrindo todas as escolas seguras, faltam vagas: prepare locais extras (ginásios, igrejas).'}
          {sugestoes.length > 0 && (
            <>
              <ul className="mt-2 space-y-1">
                {sugestoes.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-2">
                    <span>
                      <b>{a.nome}</b>
                      <span className="block text-sm">
                        {a.bairro ?? 'Pelotas'} · ~{num(a.capacidade_estimada)} vagas
                      </span>
                    </span>
                    <button onClick={() => onFocar(a.lat, a.lon, 16)} className="shrink-0 text-sm font-semibold underline">
                      ver no mapa
                    </button>
                  </li>
                ))}
              </ul>
              <button
                onClick={() => salvar([...conf.map((a) => a.id), ...sugestoes.map((a) => a.id)])}
                disabled={salvando}
                className="mt-2 w-full rounded-xl bg-red-600 px-3 py-2.5 font-bold text-white disabled:opacity-50"
              >
                {salvando ? 'Salvando…' : `Confirmar também estes ${sugestoes.length} abrigos`}
              </button>
            </>
          )}
        </div>
      )}
      {dados.atualizado_em && conf.length > 0 && (
        <div className="text-sm text-slate-600">Atualizado em {new Date(dados.atualizado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</div>
      )}
      <button onClick={() => setAberto((v) => !v)} className="mt-3 w-full rounded-xl bg-escudo px-4 py-2.5 text-lg font-bold text-white">
        {aberto ? 'Fechar lista' : conf.length ? 'Alterar abrigos confirmados' : 'Escolher os abrigos que vão abrir'}
      </button>

      {aberto && (
        <div className="mt-3">
          <p className="text-sm text-slate-600">Escolas em terreno seguro, por bairro. Marque as que a Defesa Civil vai abrir; cada família é encaminhada à confirmada mais próxima com vaga.</p>
          <input
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder="Buscar escola ou bairro"
            className="mt-2 w-full rounded-xl border-2 border-slate-300 px-3 py-2 outline-none focus:border-escudo"
          />
          <div className="mt-2 max-h-80 overflow-y-auto rounded-xl border border-slate-200">
            {Object.entries(porBairro).map(([bairro, itens]) => (
              <div key={bairro}>
                <div className="sticky top-0 bg-slate-100 px-3 py-1 text-sm font-bold text-slate-700">{bairro}</div>
                {itens.map((a) => (
                  <label key={a.id} className="flex cursor-pointer items-start gap-3 border-b border-slate-100 px-3 py-2 hover:bg-sky-50">
                    <input type="checkbox" checked={marcados.has(a.id)} onChange={() => alternar(a.id)} className="mt-1 h-5 w-5 accent-emerald-600" />
                    <span className="flex-1">
                      <span className="font-semibold text-slate-900">{a.nome}</span>
                      <span className="block text-sm text-slate-600">
                        {a.endereco} · ~{num(a.capacidade_estimada)} vagas
                      </span>
                    </span>
                    <button type="button" onClick={(e) => { e.preventDefault(); onFocar(a.lat, a.lon, 16) }} className="text-sm font-semibold text-escudo hover:underline">
                      ver no mapa
                    </button>
                  </label>
                ))}
              </div>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              onClick={() => salvar([...marcados])}
              disabled={salvando || (!marcados.size && !conf.length)}
              className="rounded-xl bg-emerald-600 px-3 py-2.5 font-bold text-white disabled:opacity-50"
            >
              {salvando ? 'Salvando…' : `Confirmar ${marcados.size} abrigo(s)`}
            </button>
            <button
              onClick={() => {
                // Sempre desmarca tudo; se já havia confirmação salva, apaga também (volta a "possível abrigo").
                setMarcados(new Set())
                if (conf.length) salvar([])
              }}
              disabled={salvando || (!conf.length && !marcados.size)}
              className="rounded-xl bg-white px-3 py-2.5 font-bold text-slate-700 ring-1 ring-slate-300 disabled:opacity-40"
            >
              {conf.length ? 'Limpar confirmação' : 'Desmarcar todos'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function RegistrarLeitura({ hoje, onNivelRegistrado }: { hoje: Hoje | null; onNivelRegistrado: () => void }) {
  const [leitura, setLeitura] = useState('')
  const [salvando, setSalvando] = useState(false)
  const n = hoje?.nivel_canal
  const registrar = () => {
    const v = Number(leitura.replace(',', '.'))
    if (!Number.isFinite(v)) return
    setSalvando(true)
    api
      .registrarNivel(v)
      .then(() => {
        setLeitura('')
        onNivelRegistrado()
      })
      .finally(() => setSalvando(false))
  }
  return (
    <div className="rounded-2xl border-2 border-escudo/30 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 text-lg font-bold">
        <Gauge size={20} /> Nível do Canal São Gonçalo hoje
      </div>
      <p className="mt-1 text-slate-700">
        {n ? (
          <>
            Última leitura: <b className="text-xl">{dec(n.nivel_m)} m</b>{' '}
            <b className={situacaoCanal(n.nivel_m).cor}>({situacaoCanal(n.nivel_m).texto})</b> em{' '}
            {new Date(n.medido_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
          </>
        ) : (
          'Ainda não há leitura da régua hoje.'
        )}
      </p>
      <div className="mt-2 flex gap-2">
        <input
          value={leitura}
          onChange={(e) => setLeitura(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && registrar()}
          inputMode="decimal"
          placeholder="ex.: 1,20"
          className="w-32 rounded-xl border-2 border-slate-300 px-3 py-2.5 text-xl font-bold outline-none focus:border-escudo"
          aria-label="Nível do canal em metros"
        />
        <span className="self-center text-lg text-slate-600">m</span>
        <button onClick={registrar} disabled={salvando || !leitura} className="ml-auto rounded-xl bg-escudo px-5 py-2.5 text-lg font-bold text-white disabled:opacity-40">
          {salvando ? 'Salvando…' : 'Registrar'}
        </button>
      </div>
      <p className="mt-2 text-sm text-slate-600">A leitura atualiza o risco de hoje para toda a população.</p>
    </div>
  )
}

export default function Sala({
  situacao,
  carregando,
  cenario,
  ehHoje,
  hoje,
  abaInicial,
  onCenario,
  onUsarHoje,
  onNivelRegistrado,
  onAbrigosConfirmados,
  onFocar,
}: {
  situacao: Situacao | null
  carregando: boolean
  cenario: Cenario
  ehHoje: boolean
  hoje: Hoje | null
  abaInicial: Aba
  onCenario: (c: Cenario) => void
  onUsarHoje: () => void
  onNivelRegistrado: () => void
  onAbrigosConfirmados: () => void
  onFocar: (lat: number, lon: number, zoom?: number) => void
}) {
  const [aba, setAba] = useState<Aba>(abaInicial)
  const [boletim, setBoletim] = useState<Boletim | null>(null)
  const [gerando, setGerando] = useState(false)
  const chave = `${cenario.nivel_m}|${cenario.chuva_mm}|${cenario.dique_falha}`

  // Na aba "Hoje" o cenário é sempre o da previsão real.
  useEffect(() => {
    if (aba === 'hoje' && hoje && !ehHoje) onUsarHoje()
  }, [aba, hoje, ehHoje, onUsarHoje])

  useEffect(() => setBoletim(null), [chave])

  const gerarBoletim = () => {
    setGerando(true)
    api
      .boletim(cenario, ehHoje)
      .then(setBoletim)
      .catch(() => setBoletim(null))
      .finally(() => setGerando(false))
  }

  // Na aba "Hoje" o boletim já vem pronto.
  useEffect(() => {
    if (aba !== 'hoje' || !ehHoje || boletim || gerando || !situacao || carregando) return
    gerarBoletim()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aba, ehHoje, situacao, carregando, boletim])

  const trocar = (a: Aba) => {
    setAba(a)
    if (a === 'simular' && ehHoje) onCenario(EXEMPLO_2024)
  }

  const s = situacao
  const e = hoje ? ESTADO[hoje.vigilancia.estado] : null
  const tabCls = (a: Aba) => `flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 ${aba === a ? 'bg-white text-escudo shadow' : 'text-slate-600'}`

  return (
    <div className="flex flex-col gap-4 p-4 md:h-full md:overflow-y-auto md:p-5 [&>*]:shrink-0">
      <div>
        <h2 className="text-2xl font-extrabold text-slate-900">Sala de Situação</h2>
        <p className="text-slate-700"><b className="text-escudo">SIPREC</b> · Defesa Civil de Pelotas</p>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-200 p-1 font-bold" role="tablist">
        <button role="tab" aria-selected={aba === 'hoje'} onClick={() => trocar('hoje')} className={tabCls('hoje')}>
          <Radio size={16} /> Hoje
        </button>
        <button role="tab" aria-selected={aba === 'simular'} onClick={() => trocar('simular')} className={tabCls('simular')}>
          <SlidersHorizontal size={16} /> Simular cenário
        </button>
      </div>

      {aba === 'hoje' ? (
        <>
          {e && hoje && (
            <div className={`flex items-center gap-3 rounded-2xl p-4 text-white shadow ${e.cor}`}>
              {e.icone}
              <div>
                <div className="text-sm font-semibold uppercase tracking-wide opacity-90">
                  Situação de hoje · {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })}
                </div>
                <div className="text-2xl font-extrabold">{e.rotulo}</div>
                <div className="font-medium">{hoje.vigilancia.texto}</div>
              </div>
            </div>
          )}

          <RegistrarLeitura hoje={hoje} onNivelRegistrado={onNivelRegistrado} />

          <ConfirmarAbrigos s={ehHoje ? s : null} onConfirmados={onAbrigosConfirmados} onFocar={onFocar} />

          {!s || !ehHoje ? (
            <div className="flex items-center gap-2 text-slate-700">
              <Loader2 className="animate-spin" size={18} /> Calculando o impacto de hoje…
            </div>
          ) : (
            <div className={`flex flex-col gap-4 [&>*]:shrink-0 ${carregando ? 'opacity-50' : ''}`}>
              <Resultado s={s} titulo="Impacto previsto com a previsão de hoje" />
              <CartaoBoletim boletim={boletim} gerando={gerando} />
              <Acoes s={s} boletim={boletim} cenario={cenario} />
              <Listas s={s} onFocar={onFocar} />
            </div>
          )}

          <div>
            <h3 className="mb-2 text-lg font-bold text-slate-900">Indicadores do dia</h3>
            <PainelHoje hoje={hoje} modo="defesa" semCabecalho />
          </div>
        </>
      ) : (
        <>
          <Simulador cenario={cenario} onCenario={onCenario} hoje={hoje} mostrarDique />
          {!s ? (
            <div className="flex items-center gap-2 text-slate-700">
              <Loader2 className="animate-spin" size={18} /> Calculando o cenário…
            </div>
          ) : (
            <div className={`flex flex-col gap-4 [&>*]:shrink-0 ${carregando ? 'opacity-50' : ''}`}>
              <Resultado s={s} titulo="Resultado da simulação" />
              {boletim || gerando ? (
                <CartaoBoletim boletim={boletim} gerando={gerando} />
              ) : (
                <button
                  onClick={gerarBoletim}
                  className="flex items-center justify-center gap-2 rounded-2xl bg-violet-600 px-4 py-4 text-lg font-bold text-white shadow-lg hover:bg-violet-700"
                >
                  <Bot size={22} /> Gerar boletim com IA
                </button>
              )}
              <Acoes s={s} boletim={boletim} cenario={cenario} />
              <Listas s={s} onFocar={onFocar} />
              <p className="text-sm text-slate-600">
                Estimativas: {String(s.premissas.moradores_por_domicilio).replace('.', ',')} moradores por casa; {Math.round(Number(s.premissas.taxa_abrigo_publico) * 100)}% buscam
                abrigo público (proporção de 2024); capacidade do abrigo = metade das vagas escolares.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
