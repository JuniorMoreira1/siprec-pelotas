export type Nivel = 'CRITICO' | 'ATENCAO' | 'BAIXO' | 'SEM_DADO'

export interface Cenario {
  nivel_m: number
  dique_falha: boolean
  chuva_mm: number
}

export interface Equipamento {
  id: string
  tipo: 'ubs' | 'escola_estadual' | 'escola_municipal' | 'escola_particular' | 'hospital'
  nome: string
  endereco: string
  vagas: number | null
  telefone: string | null
  cota_terreno: number | null
  faixa_decreto: string | null
  dentro_dique: boolean | null
  alagado_2024: boolean
  seguro: boolean
  micro: string | null
  lat: number
  lon: number
}

export interface Domicilio {
  cod_unico: number
  endereco: string
  localidade: string
  cep: string | null
  precisao: number
  lat: number
  lon: number
  cota: number | null
  faixa_decreto: string | null
  dentro_dique: boolean | null
  alagado_2024: string | null
  tipo_2024: string | null
  risco_0705: string | null
  micro: string | null
  micro_nome: string | null
  macro: string | null
  abrigo_id: string
  abrigo_dist_m: number
  ubs_id: string
  ubs_dist_m: number
}

export interface Diagnostico {
  domicilio: Domicilio
  cenario: Cenario & { descricao: string }
  nivel_alerta: Nivel
  motivos: string[]
  lamina_estimada_m: number | null
  abrigo: Equipamento | null
  /** true quando a Defesa Civil já confirmou quais abrigos vão abrir */
  abrigo_confirmado?: boolean
  ubs: Equipamento | null
  orientacao: { diagnostico: string; checklist: string[]; mensagem_curta: string; fonte: string }
  aviso: string
}

export interface AbrigoCandidato {
  id: string
  nome: string
  endereco: string
  bairro: string | null
  capacidade_estimada: number
  lat: number
  lon: number
  confirmado: boolean
}

export interface Abrigos {
  confirmados: string[]
  atualizado_em: string | null
  candidatos: AbrigoCandidato[]
}

/** Kit de emergência e orientações oficiais: folder "Inundação" da Defesa Civil do RS e Governo do RS. */
export const KIT_OFICIAL = {
  itens: [
    'Documentos importantes embalados em sacos plásticos',
    'Água potável',
    'Muda de roupas',
    'Remédios de uso contínuo',
  ],
  ao_sair: [
    'Se mora em área de risco, saia com antecedência',
    'Ao sair, desligue a chave geral de luz, a água e o gás',
    'Não atravesse água a pé ou de carro',
    'Receba os alertas: envie seu CEP por SMS para 40199',
  ],
  fonte: 'Defesa Civil do RS · folder "Inundação"',
  link: 'https://www.defesacivil.rs.gov.br/material-para-impressao',
}

export interface ResultadoBusca {
  cod_unico: number
  endereco: string
  localidade: string
  lat: number
  lon: number
}

export interface AbrigoDemanda {
  id: string
  nome: string
  tipo: string
  endereco: string
  lat: number
  lon: number
  domicilios: number
  pessoas_estimadas: number
  capacidade_estimada: number | null
  vagas_escolares: number | null
  ocupacao: number | null
}

export interface Situacao {
  cenario: Cenario & { descricao: string }
  domicilios_atingidos: number
  atingidos_pelo_canal: number
  atingidos_pelos_arroios: number
  atingidos_so_canal: number
  atingidos_so_arroios: number
  atingidos_pelos_dois: number
  subida_arroios_m: number
  domicilios_criticos: number
  pessoas_estimadas: number
  pessoas_em_abrigo_publico: number
  domicilios_que_dependem_do_dique: number
  por_microrregiao: { codigo: string; nome: string; domicilios: number; lat: number; lon: number }[]
  equipamentos_atingidos: (Equipamento & { lamina_estimada_m: number; causa: 'canal' | 'arroio' })[]
  abrigos: AbrigoDemanda[]
  abrigos_superlotados: number
  pessoas_sem_vaga: number
  premissas: Record<string, string | number>
}

export interface Boletim {
  resumo: string
  prioridades: string[]
  sms: string
  fonte: string
}

/** Rótulo simples para o nível do Canal São Gonçalo (mesmos limites da vigilância: 1,5 m e 2,0 m). */
export const situacaoCanal = (m: number) =>
  m >= 2 ? { texto: 'alto', cor: 'text-red-700' } : m >= 1.5 ? { texto: 'em atenção', cor: 'text-amber-700' } : { texto: 'normal', cor: 'text-emerald-700' }

export interface ClasseVazao {
  rotulo: 'normal' | 'acima do normal' | 'alta' | 'muito alta'
  pct_dias: number
}

export interface Hoje {
  nivel_canal: { nivel_m: number; medido_em: string; fonte: string; responsavel: string | null } | null
  vazao_guaiba: {
    fonte: string
    ponto: string
    hoje_m3s: number
    pico_previsto_m3s: number
    data_pico: string
    pico_2024_m3s: number
    pct_2024: number
    classe_hoje: ClasseVazao | null
    classe_pico: ClasseVazao | null
    referencia_p95_m3s: number | null
    serie: { data: string; m3s: number }[]
  } | null
  arroio_pelotas: {
    ponto: string
    pico_previsto_m3s: number
    data_pico: string
    pico_2024_m3s: number
    pct_2024: number
    classe_pico: ClasseVazao | null
  } | null
  chuva_3d_mm: number
  canais: { nome: string; nomes_osm: string[]; casas_proximas: number; chuva_limite_mm: number | null; casas_atingidas: number; estado: 'NORMAL' | 'ATENCAO' | 'TRANSBORDA' }[]
  chuva_7d_mm: number | null
  chuva_dias: { data: string; mm: number | null; prob_pct: number | null }[]
  chuva_atualizada_em: string | null
  dias_vento_sul: number | null
  vigilancia: { estado: 'NORMAL' | 'OBSERVACAO' | 'ALERTA'; texto: string; motivos: string[] }
}

export interface Clima {
  chuva_7d_mm: number
  dias_vento_sul: number
  sinal: 'ALTO' | 'MODERADO' | 'NORMAL'
  dias: { data: string; chuva_mm: number; vento_kmh: number; direcao_graus: number; vento_sul: boolean }[]
  observacao: string
}

async function json<T>(r: Response): Promise<T> {
  if (!r.ok) {
    const corpo = await r.json().catch(() => ({}))
    throw new Error(corpo.detail ?? `Erro ${r.status}`)
  }
  return r.json()
}

export const api = {
  busca: (q: string) => fetch(`/api/busca?q=${encodeURIComponent(q)}`).then(json<ResultadoBusca[]>),
  diagnostico: (alvo: { cod_unico?: number; lat?: number; lon?: number }, c: Cenario, usar_ia = true) =>
    fetch('/api/diagnostico', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...alvo, ...c, usar_ia }),
    }).then(json<Diagnostico>),
  situacao: (c: Cenario) =>
    fetch(`/api/situacao?nivel_m=${c.nivel_m}&dique_falha=${c.dique_falha}&chuva_mm=${c.chuva_mm}`).then(json<Situacao>),
  clima: () => fetch('/api/clima').then(json<Clima>),
  boletim: (c: Cenario, hoje = false) =>
    fetch(`/api/boletim?nivel_m=${c.nivel_m}&dique_falha=${c.dique_falha}&chuva_mm=${c.chuva_mm}&hoje=${hoje}`).then(json<Boletim>),
  hoje: () => fetch('/api/hoje').then(json<Hoje>),
  registrarNivel: (nivel_m: number) =>
    fetch('/api/hoje/nivel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nivel_m }),
    }).then(json<Hoje['nivel_canal']>),
  abrigos: () => fetch('/api/abrigos').then(json<Abrigos>),
  confirmarAbrigos: (ids: string[]) =>
    fetch('/api/abrigos/confirmados', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    }).then(json<{ ids: string[]; atualizado_em: string | null }>),
  ia: () => fetch('/api/ia').then(json<{ provedor: string; modelo: string | null }>),
}

export const NIVEL_INFO: Record<Nivel, { rotulo: string; cor: string; fundo: string }> = {
  CRITICO: { rotulo: 'Risco crítico', cor: '#b91c1c', fundo: 'bg-red-600' },
  ATENCAO: { rotulo: 'Atenção', cor: '#b45309', fundo: 'bg-amber-500' },
  BAIXO: { rotulo: 'Risco baixo', cor: '#047857', fundo: 'bg-emerald-600' },
  SEM_DADO: { rotulo: 'Sem dado de terreno', cor: '#475569', fundo: 'bg-slate-500' },
}

export const TIPO_EQ: Record<Equipamento['tipo'], string> = {
  ubs: 'UBS',
  escola_estadual: 'Escola estadual',
  escola_municipal: 'Escola municipal',
  escola_particular: 'Escola particular',
  hospital: 'Hospital',
}

export const metros = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${m} m`)
export const num = (n: number) => n.toLocaleString('pt-BR')
export const dec = (n: number, c = 2) => n.toFixed(c).replace('.', ',')
