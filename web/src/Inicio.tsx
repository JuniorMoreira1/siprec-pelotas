import { Bot, Building2, ClipboardCheck, CloudRain, Home, MapPinned, MonitorCog, ShieldCheck, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Clima } from './api'
import { api, dec } from './api'

function Entrega({ icone, titulo, texto }: { icone: React.ReactNode; titulo: string; texto: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 text-escudo">{icone}</div>
      <div className="text-lg font-bold text-slate-900">{titulo}</div>
      <p className="mt-1 text-slate-600">{texto}</p>
    </div>
  )
}

export default function Inicio({ irPara }: { irPara: (t: 'morador' | 'defesa') => void }) {
  const [clima, setClima] = useState<Clima | null>(null)
  useEffect(() => {
    api.clima().then(setClima).catch(() => {})
  }, [])

  return (
    <div className="h-full overflow-y-auto">
      <section className="bg-gradient-to-br from-escudo via-sky-900 to-sky-700 px-6 py-12 text-white md:py-16">
        <div className="mx-auto max-w-5xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm">
            <ShieldCheck size={16} /> Preparação para cheias em Pelotas
          </div>
          <h1 className="text-4xl font-extrabold leading-tight md:text-5xl">
            Saiba antes.
            <br />
            Prepare-se antes.
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-sky-100 md:text-xl">
            Na cheia da Lagoa dos Patos, a água leva de <b className="text-white">7 a 10 dias</b> para chegar a Pelotas. O Escudo Pelotas usa esse tempo
            para dizer a cada família <b className="text-white">se a casa corre risco, o que fazer e para onde ir</b>, e para a Defesa Civil se planejar.
          </p>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <button
              onClick={() => irPara('morador')}
              className="group rounded-2xl bg-white p-6 text-left text-slate-900 shadow-xl transition hover:-translate-y-0.5"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Home size={26} />
                </div>
                <div>
                  <div className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Para o morador</div>
                  <div className="text-2xl font-extrabold">Minha casa corre risco?</div>
                </div>
              </div>
              <p className="mt-3 text-slate-600">Digite o endereço e receba um plano: risco, o que fazer e abrigo seguro. Salve e use sem internet.</p>
              <div className="mt-4 font-semibold text-escudo group-hover:underline">Consultar meu endereço →</div>
            </button>
            <button
              onClick={() => irPara('defesa')}
              className="group rounded-2xl bg-white/10 p-6 text-left ring-1 ring-white/30 transition hover:-translate-y-0.5 hover:bg-white/15"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
                  <MonitorCog size={26} />
                </div>
                <div>
                  <div className="text-sm font-semibold uppercase tracking-wide text-sky-200">Para a Defesa Civil</div>
                  <div className="text-2xl font-extrabold">Sala de Situação</div>
                </div>
              </div>
              <p className="mt-3 text-sky-100">Simule a cheia e veja quantas casas serão atingidas, o que evacuar e onde vão faltar vagas de abrigo.</p>
              <div className="mt-4 font-semibold group-hover:underline">Abrir a sala →</div>
            </button>
          </div>

          {clima && (
            <div className="mt-6 inline-flex items-center gap-2 rounded-lg bg-black/20 px-3 py-2 text-sm text-sky-100">
              <CloudRain size={16} /> Previsão para os próximos 7 dias: {dec(clima.chuva_7d_mm, 0)} mm de chuva em Pelotas · sinal{' '}
              <b className="text-white">{clima.sinal.toLowerCase()}</b> (Open-Meteo)
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 py-10">
        <h2 className="text-2xl font-extrabold text-slate-900">O que o sistema entrega</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Entrega icone={<MapPinned size={22} />} titulo="Risco da sua casa" texto="Para cada um dos 165.896 domicílios de Pelotas, com base no relevo e na cheia de 2024." />
          <Entrega icone={<ClipboardCheck size={22} />} titulo="O que fazer" texto="Lista do que fazer antes de faltar luz, adaptada ao que aconteceu no seu bairro." />
          <Entrega icone={<Building2 size={22} />} titulo="Para onde ir" texto="Escola em terreno seguro e com vaga, e a UBS que vai atender você." />
          <Entrega icone={<WifiOff size={22} />} titulo="Plano offline" texto="Seu plano fica salvo no celular e pode ser impresso. Funciona sem internet." />
        </div>

        <div className="mt-10 rounded-3xl border-2 border-violet-200 bg-gradient-to-br from-violet-50 to-white p-6 md:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-600 text-white">
              <Bot size={26} />
            </div>
            <div>
              <div className="text-sm font-semibold uppercase tracking-wide text-violet-700">Onde está a inteligência artificial</div>
              <h2 className="text-2xl font-extrabold text-slate-900">A IA traduz dados técnicos em orientação</h2>
            </div>
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl bg-white p-5 shadow-sm">
              <div className="font-bold text-violet-800">Para o morador</div>
              <p className="mt-1 text-slate-700">Explica, em linguagem simples, por que a <b>sua</b> casa tem aquele risco: altura do terreno, dique e o que aconteceu ali em 2024.</p>
            </div>
            <div className="rounded-2xl bg-white p-5 shadow-sm">
              <div className="font-bold text-violet-800">Para a Defesa Civil</div>
              <p className="mt-1 text-slate-700">Escreve o boletim do cenário: resumo, 3 prioridades para as próximas 48 horas e o texto do SMS de alerta.</p>
            </div>
          </div>
          <p className="mt-4 text-sm text-slate-600">
            Modelo de código aberto <b>Llama</b>, rodando no próprio servidor, sem enviar dados para fora. Quem decide o nível de risco e o abrigo são{' '}
            <b>regras técnicas auditáveis</b>; a IA explica e comunica.
          </p>
        </div>

        <div className="mt-10 text-sm text-slate-500">
          <b>Dados oficiais:</b> Censo 2022 (IBGE) · Modelo Digital de Terreno 50 cm (Prefeitura) · Decreto 7.072/2025 (áreas baixas) · áreas alagadas e mapa de
          risco de maio/2024 · UBS e escolas · previsão Open-Meteo · mapa OpenStreetMap.
        </div>
      </section>
    </div>
  )
}
