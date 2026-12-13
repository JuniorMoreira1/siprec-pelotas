import { Building2, ClipboardCheck, Download, MapPinned, Search, WifiOff } from 'lucide-react'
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

export default function Inicio({ irPara, hoje }: { irPara: (t: 'morador') => void; hoje: Hoje | null }) {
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

      <section className="mt-4">
        <button onClick={() => irPara('morador')} className="group flex w-full gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-marca">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-marca-claro text-marca"><Download size={24} /></span>
          <span>
            <span className="block text-xl font-bold text-escudo">Guarde seu plano de emergência no celular</span>
            <span className="block text-slate-600">Para onde ir, o que levar e quem chamar. Funciona mesmo sem luz e sem internet, e pode ser impresso.</span>
            <span className="mt-2 block font-semibold text-marca group-hover:underline">Fazer meu plano →</span>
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
          <Entrega icone={<WifiOff size={22} />} titulo="Plano no celular" texto="Fica salvo no celular e pode ser impresso. Funciona sem luz e sem internet." />
        </div>

        <div className="mt-10 text-sm text-slate-500">
          <b>Dados oficiais:</b> Censo 2022 (IBGE) · Modelo Digital de Terreno 50 cm (Prefeitura) · Decreto 7.072/2025 (áreas baixas) · áreas alagadas e mapa de
          risco de maio/2024 · UBS e escolas · previsão Open-Meteo · mapa OpenStreetMap.
        </div>
      </section>
    </div>
  )
}
