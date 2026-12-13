import { Bot, Building2, ClipboardCheck, Download, LineChart, MapPinned, Search, WifiOff } from 'lucide-react'
import type { Hoje } from './api'
import PainelHoje from './PainelHoje'

function Entrega({ icone, titulo, texto }: { icone: React.ReactNode; titulo: string; texto: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-marca-claro text-marca">{icone}</div>
      <div className="text-lg font-bold text-slate-900">{titulo}</div>
      <p className="mt-1 text-slate-600">{texto}</p>
    </div>
  )
}

/** Ilustração simples da orla (Laranjal / Lagoa dos Patos), em SVG, sem foto de terceiros. */
function Orla() {
  return (
    <svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" className="h-full w-full" role="img" aria-label="Ilustração da orla da Lagoa dos Patos">
      <defs>
        <linearGradient id="ceu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9fb3c4" /><stop offset="1" stopColor="#d7e1e8" /></linearGradient>
        <linearGradient id="lagoa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7d98ab" /><stop offset="1" stopColor="#4f6f86" /></linearGradient>
      </defs>
      <rect width="600" height="400" fill="url(#ceu)" />
      <path d="M0 95 C120 70 260 120 380 88 S560 70 600 90 V0 H0Z" fill="#8ea4b6" opacity=".5" />
      <rect y="150" width="600" height="250" fill="url(#lagoa)" />
      <path d="M0 175 Q150 168 300 178 T600 172" stroke="#c9d7e1" strokeWidth="2" fill="none" opacity=".6" />
      <path d="M0 215 Q150 205 300 218 T600 210" stroke="#c9d7e1" strokeWidth="2" fill="none" opacity=".45" />
      <path d="M0 400 V250 C80 230 150 262 230 300 C300 334 360 360 420 400Z" fill="#e8dcc0" />
      <path d="M0 400 V268 C70 250 140 280 205 318 C260 350 300 372 330 400Z" fill="#5f7d4f" />
      {[[30, 282], [72, 296], [112, 312], [150, 330], [188, 352]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <rect x="-14" y="-12" width="28" height="18" fill="#f4efe6" />
          <path d="M-17 -12 L0 -25 L17 -12Z" fill="#b5523b" />
        </g>
      ))}
      {[[50, 262], [130, 300], [210, 330], [260, 360]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="16" fill="#3f5f3a" />
      ))}
    </svg>
  )
}

export default function Inicio({ irPara, hoje }: { irPara: (t: 'morador' | 'defesa') => void; hoje: Hoje | null }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-5 md:px-6 md:py-7">
      <section className="grid overflow-hidden rounded-3xl bg-escudo text-white md:grid-cols-2">
        <div className="flex flex-col justify-center p-7 md:p-10">
          <h1 className="text-4xl font-extrabold leading-tight md:text-5xl">
            Saiba antes.
            <br />
            Prepare-se antes.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-slate-200">
            Consulte o risco de cheia no seu endereço em Pelotas e prepare um plano para usar mesmo sem internet. Na cheia da Lagoa dos Patos, a água leva de{' '}
            <b className="text-white">7 a 10 dias</b> para chegar: o SIPREC usa esse tempo.
          </p>
          <button
            onClick={() => irPara('morador')}
            className="mt-6 flex items-center gap-2 self-start rounded-xl bg-marca-claro px-5 py-3 text-lg font-bold text-marca hover:bg-white"
          >
            <Search size={20} /> Consultar meu endereço
          </button>
        </div>
        <div className="relative hidden min-h-[300px] md:block">
          <Orla />
          <span className="absolute bottom-3 right-3 rounded-full bg-escudo/80 px-2.5 py-0.5 text-xs font-semibold">Orla ilustrativa</span>
        </div>
      </section>

      <section className="mt-4 grid gap-4 md:grid-cols-2">
        <button onClick={() => irPara('morador')} className="group flex gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-marca">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-marca-claro text-marca"><Download size={22} /></span>
          <span>
            <span className="block text-xl font-bold text-escudo">Seu plano sem internet</span>
            <span className="block text-slate-600">Leve com você o checklist, o abrigo e a UBS de referência. Salve no celular ou imprima.</span>
            <span className="mt-2 block font-semibold text-marca group-hover:underline">Conhecer o Passaporte Offline →</span>
          </span>
        </button>
        <button onClick={() => irPara('defesa')} className="group flex gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-marca">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-marca-claro text-marca"><LineChart size={22} /></span>
          <span>
            <span className="block text-xl font-bold text-escudo">Sala de Situação</span>
            <span className="block text-slate-600">Acompanhe o dia, confirme abrigos e dimensione o atendimento da Defesa Civil.</span>
            <span className="mt-2 block font-semibold text-marca group-hover:underline">Abrir a sala →</span>
          </span>
        </button>
      </section>

      <section className="mt-4">
        <PainelHoje hoje={hoje} />
      </section>

      <section className="mt-10">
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
            Modelo de código aberto <b>gpt-oss-120b</b> (pesos abertos, licença Apache 2.0), acessado pelo Groq no plano gratuito. Por ser aberto, também pode rodar no servidor da Prefeitura, sem nuvem. Quem decide o nível de risco e o abrigo são{' '}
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
