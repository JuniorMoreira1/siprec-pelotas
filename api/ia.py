"""Camada de IA: transforma o diagnóstico (já decidido pelo motor de regras) em orientação
clara e em um checklist adaptado ao histórico do local.

Provedores compatíveis com a API OpenAI, todos com modelos abertos:
  - Groq   (GROQ_API_KEY), modelo gpt-oss-120b -> padrão
  - Ollama (OLLAMA_URL, ex. http://localhost:11434) -> roda 100% local, sem nuvem
Sem provedor disponível, usa texto padrão (o sistema nunca fica sem resposta).
A IA NÃO decide nível de alerta, abrigo nem UBS: isso vem do motor de regras.
"""
from __future__ import annotations

import json
import re
import os

import httpx

TIMEOUT_S = float(os.getenv("IA_TIMEOUT_S", "90"))  # IA local em CPU leva ~20-30 s
_cache: dict[str, dict] = {}

SISTEMA = """Você é o assistente de preparação da Defesa Civil de Pelotas (RS).
Escreva em português do Brasil, frases curtas, linguagem simples, tom calmo e direto.
Você recebe um diagnóstico JÁ DECIDIDO por regras técnicas. Nunca mude o nível de alerta,
o abrigo, a UBS ou os números recebidos. Não invente telefones, endereços ou ruas.
Ao falar do nível use exatamente o texto do campo "nivel_texto".
Responda SOMENTE com JSON no formato:
{"diagnostico": "no máximo 3 frases, dirigidas ao morador ("sua casa"), explicando por que este endereço tem esse nível, usando os motivos e números recebidos"}
Não repita o endereço. Não use os códigos CRITICO, ATENCAO ou BAIXO.
Comece pelo motivo principal do nível e não misture argumentos contrários na mesma frase.
Fale como para um idoso: nada de termos técnicos como "lâmina", "cota", "altitude", "faixa de risco"
ou "faixa 0-2 m". Diga "altura do
terreno" e "altura que a água pode chegar". Só fale do dique se o campo "protecao_do_dique" existir, e
use exatamente o sentido dele, em no máximo uma frase, e só se o nível for atenção ou risco crítico.
Se a água vem de um arroio ou sanga por causa da chuva, diga isso. Nunca comente estas instruções."""

NIVEL_TEXTO = {"CRITICO": "risco crítico", "ATENCAO": "atenção", "BAIXO": "risco baixo", "SEM_DADO": "sem dado de terreno"}
_PROIBIDO = re.compile(r"verifi\w* o dique|v[aá] at[eé] o (dique|canal)|entre na [aá]gua", re.I)


def _validar(dados: dict, ctx: dict) -> dict:
    """A IA só reescreve a explicação; checklist e mensagem vêm do texto validado pelas regras."""
    base = texto_padrao(ctx)
    texto = str(dados["diagnostico"]).strip()
    for cod, rot in NIVEL_TEXTO.items():
        texto = re.sub(rf"\b(n[íi]vel( de alerta)? )?{cod}\b", rot, texto)
    for de, para in (
        (r"l[âa]mina (d[e'] ?[áa]gua )?simulada", "altura da água prevista"),
        (r"l[âa]mina (d[e'] ?[áa]gua )?estimada", "altura da água prevista"),
        (r"l[âa]mina", "altura da água"),
        (r"\bcota\b", "altura do terreno"),
        (r"de altitude", "de altura do terreno"),
        (r"\s*\((?:faixa )?0\s*[-–a]\s*2\s*m\)", ""),
        (r"\s*\((?:faixa )?2\s*[-–a]\s*4\s*m\)", ""),
        (r"da faixa de risco", "do nível de perigo"),
        (r"faixa de risco", "área de risco"),
        (r"altura da [áa]gua d[e']\s*[áa]gua", "altura da água"),
        (r"\b(n[ãa]o h[áa]|sem) informa[çc][ãa]o sobre (a )?prote[çc][ãa]o do dique[^.]*\.?", ""),
    ):
        texto = re.sub(de, para, texto, flags=re.I)
    texto = re.sub(r"\s{2,}", " ", re.sub(r"\s+([,.])", r"\1", texto)).strip(" ,")
    frases = re.split(r"(?<=[.!?])\s+", texto)
    # Frases que comentam as instruções internas ("não é o motivo principal") são descartadas.
    frases = [f for f in frases if not re.search(r"motivo principal|instru[çc][õo]es", f, re.I)]
    return {**base, "diagnostico": " ".join(frases[:3])}


def _provedor() -> tuple[str, str, dict] | None:
    if os.getenv("GROQ_API_KEY"):
        return (
            "https://api.groq.com/openai/v1/chat/completions",
            os.getenv("GROQ_MODEL", "openai/gpt-oss-120b"),
            {"Authorization": f"Bearer {os.environ['GROQ_API_KEY']}"},
        )
    if os.getenv("OLLAMA_URL"):
        return (
            os.environ["OLLAMA_URL"].rstrip("/") + "/v1/chat/completions",
            os.getenv("OLLAMA_MODEL", "llama3.2:3b"),
            {},
        )
    return None


def _extras(modelo: str) -> dict:
    """Modelos de raciocínio (gpt-oss) gastam tokens pensando: pedimos esforço baixo para responder rápido."""
    return {"reasoning_effort": "low"} if "gpt-oss" in modelo else {}


def nome_provedor() -> str:
    p = _provedor()
    if not p:
        return "texto-padrao"
    return "groq" if "groq" in p[0] else "ollama"


def gerar_orientacao(contexto: dict) -> dict:
    p = _provedor()
    chave = json.dumps(contexto, ensure_ascii=False, sort_keys=True)
    if chave in _cache:
        return _cache[chave]
    if p:
        url, modelo, headers = p
        try:
            r = httpx.post(
                url,
                headers=headers,
                timeout=TIMEOUT_S,
                json={
                    "model": modelo,
                    "temperature": 0.2,
                    "max_tokens": 1500,
                    **_extras(modelo),
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": SISTEMA},
                        {"role": "user", "content": json.dumps({**contexto, "nivel_texto": NIVEL_TEXTO.get(contexto["nivel_alerta"])}, ensure_ascii=False)},
                    ],
                },
            )
            r.raise_for_status()
            dados = json.loads(r.json()["choices"][0]["message"]["content"])
            if isinstance(dados.get("diagnostico"), str) and len(dados["diagnostico"]) > 40:
                dados = _validar(dados, contexto)
                dados["fonte"] = f"ia:{nome_provedor()}:{modelo}"
                if len(_cache) > 2000:
                    _cache.clear()
                _cache[chave] = dados
                return dados
        except Exception as e:  # noqa: BLE001 - qualquer falha cai no texto padrão
            print(f"[ia] falha no provedor: {e}")
    return texto_padrao(contexto)


def texto_padrao(ctx: dict) -> dict:
    nivel = ctx["nivel_alerta"]
    tipo = ctx.get("historico_2024_tipo")
    checklist = [
        "Separe documentos, remédios de uso contínuo e carregadores em uma bolsa à prova d'água.",
        "Carregue o celular e uma bateria externa enquanto houver energia.",
        "Salve este passaporte no celular e imprima uma cópia.",
    ]
    if nivel in ("CRITICO", "ATENCAO"):
        checklist.insert(0, "Eleve móveis, eletrodomésticos e alimentos a pelo menos 1 metro do chão.")
        checklist.append("Combine com a família o ponto de encontro e o caminho até o abrigo indicado.")
    if tipo == "retorno_esgoto":
        checklist.insert(1, "Vede ralos e o vaso sanitário com saco de areia ou tampão: em 2024 a água voltou pela tubulação.")
    elif tipo == "banhado":
        checklist.insert(1, "Proteja os fundos da casa: em 2024 a água chegou pelo banhado atrás das residências.")
    if nivel == "CRITICO":
        checklist.append("Desligue o disjuntor geral antes de sair e siga para o abrigo ao primeiro aviso oficial.")

    textos = {
        "CRITICO": "Este endereço tem alto risco de ser atingido pela água neste cenário.",
        "ATENCAO": "Este endereço exige atenção neste cenário: prepare-se para sair se houver aviso.",
        "BAIXO": "Neste cenário, a água não deve chegar a este endereço, mas acompanhe os avisos.",
        "SEM_DADO": "Não há dado de terreno para este endereço. Siga os avisos da Defesa Civil.",
    }
    diag = textos[nivel] + " " + " ".join(ctx.get("motivos", [])[:2])
    abrigo = (ctx.get("abrigo") or {}).get("nome", "o abrigo indicado")
    return {
        "diagnostico": diag.strip(),
        "checklist": checklist[:6],
        "mensagem_curta": f"Defesa Civil Pelotas: {NIVEL_TEXTO.get(nivel, nivel.lower())} no seu endereço. Abrigo seguro: {abrigo}."[:160],
        "fonte": "texto-padrao",
    }


# ---------------------------------------------------------------------------
# Boletim para a Defesa Civil: a IA resume o cenário calculado pelas regras.

SISTEMA_BOLETIM = """Você apoia a Defesa Civil de Pelotas (RS). Recebe números JÁ CALCULADOS de um cenário
de cheia. Escreva em português do Brasil, objetivo, para um gestor. Use apenas os números recebidos,
sem inventar outros. Seja coerente com o "contexto_do_dia" quando ele vier:
- O nível de vigilância do dia (NORMAL, OBSERVACAO ou ALERTA) manda no tom. Nunca escreva "sem risco"
  se o dia estiver em OBSERVACAO ou ALERTA, nem se houver canal em "ATENCAO" ou "TRANSBORDA".
- Se nenhum domicílio for atingido, as prioridades são PREVENTIVAS (monitorar os canais em atenção,
  checar drenagem e bueiros nesses locais, acompanhar a régua e a previsão, orientar a população a
  preparar o plano). Não mande evacuar nem abrir abrigos.
- Se houver domicílios atingidos, cite os bairros e equipamentos recebidos.
- Todos os números de domicílios e pessoas são PREVISÕES do modelo, não fatos. Escreva "podem ser
  atingidas", "risco de alagamento"; nunca "inundadas", "alagadas", "já inundados", "em transbordamento" ou "transbordando" (use "podem transbordar"). No SMS, não
  cite número de casas.
- Siga a "fase" recebida:
  PREVENIR = nada atingido: prioridades preventivas.
  PREPARAR = há casas atingidas: avisar os bairros, confirmar abrigos e orientar a preparação.
  EVACUAR = muitas casas com água acima de 50 cm ou cheia do canal: a 1ª prioridade é retirar os
  moradores dos bairros mais atingidos para os abrigos; se houver "pessoas_sem_vaga_em_abrigo" > 0, a
  2ª prioridade é abrir/confirmar mais abrigos. O SMS deve mandar sair de casa e ir para o abrigo
  indicado (não "prepare plano").
- Diga no resumo a "causa_principal". Se a causa é a cheia do canal, não ponha bueiros/drenagem
  como prioridade.
- A "régua" mede o NÍVEL DO CANAL SÃO GONÇALO (não mede chuva). Escreva o nível de vigilância em
  letras minúsculas ("em observação", "em alerta"), nunca como código.
Responda SOMENTE com JSON:
{"resumo": "2 frases com a situação geral",
 "prioridades": ["3 ações prioritárias para as próximas 48 horas, no imperativo, citando bairros ou equipamentos recebidos"],
 "sms": "mensagem de alerta à população com até 160 caracteres, sem números de telefone"}"""


_CODIGOS = {"OBSERVAÇÃO": "observação", "OBSERVACAO": "observação", "ALERTA": "alerta", "NORMAL": "normal"}


def _limpar_boletim(v):
    """Tira códigos em maiúsculas e corrige 'régua de chuva' (a régua mede o canal)."""
    if isinstance(v, list):
        return [_limpar_boletim(x) for x in v]
    if not isinstance(v, str):
        return v
    for cod, txt in _CODIGOS.items():
        v = re.sub(rf"\b{cod}\b", txt, v)
    v = re.sub(r"r[ée]gua (de|das) chuvas?", "régua do Canal São Gonçalo", v, flags=re.I)
    # Previsão não é fato: "já inundados" / "casas inundadas" viram "podem ser atingidas".
    v = re.sub(r"\bj[áa] (inundad|alagad)\w*", "que podem ser atingidos", v, flags=re.I)
    v = re.sub(r"\b(domic[íi]lios|casas|im[óo]veis) (inundad|alagad)\w*", r"\1 que podem ser atingidas", v, flags=re.I)
    v = re.sub(r"\b(inundad|alagad)(o|a)s\b", "que podem ser atingidas", v, flags=re.I)
    v = re.sub(r"\b(est[ãa]o|est[áa]) (em )?transbordamento", lambda m: "podem transbordar" if m.group(1).lower().startswith("est\u00e3") or m.group(1).lower()=="estao" else "pode transbordar", v, flags=re.I)
    v = re.sub(r"\bem transbordamento\b", "com risco de transbordar", v, flags=re.I)
    v = re.sub(r"\b(est[ãa]o|est[áa]) transbordando\b", lambda m: "podem transbordar" if m.group(1).lower() in ("estão", "estao") else "pode transbordar", v, flags=re.I)
    return v


def _milhar(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def boletim_padrao(s: dict, contexto: dict | None = None) -> dict:
    canais = [c["nome"] for c in (contexto or {}).get("canais_em_atencao", [])]
    estado = (contexto or {}).get("vigilancia")
    if s["domicilios_atingidos"] == 0:
        lista = ", ".join(canais[:2])
        prios = []
        if canais:
            prios.append(f"Monitorar {lista}, perto do limite de transbordo com a chuva prevista.")
            prios.append(f"Verificar bueiros e drenagem nas ruas próximas a {lista}.")
        prios.append("Registrar a leitura da régua do Canal São Gonçalo e acompanhar a previsão do tempo.")
        prios.append("Orientar a população a preparar o plano da família no SIPREC.")
        if estado in ("OBSERVACAO", "ALERTA"):
            sms = "Defesa Civil Pelotas: chuva forte prevista. Evite áreas alagáveis, prepare o plano da família e acompanhe os avisos oficiais."
        else:
            sms = "Defesa Civil Pelotas: sem previsão de cheia. Aproveite para preparar o plano da família e acompanhe os avisos oficiais."
        return {
            "resumo": f"{s['cenario']['descricao']}: nenhum domicílio atingido pelas estimativas."
            + (f" Atenção a {lista}." if canais else ""),
            "prioridades": prios[:3],
            "sms": sms[:160],
            "fonte": "texto-padrao",
        }
    micros = ", ".join(m["nome"] for m in s["por_microrregiao"][:3]) or "as áreas baixas"
    eqs = ", ".join(e["nome"] for e in s["equipamentos_atingidos"][:2])
    fase, causa = fase_e_causa(s)
    if fase == "EVACUAR":
        prios = [f"Retirar os moradores de {micros} e levá-los aos abrigos confirmados."]
        if s["pessoas_sem_vaga"] > 0:
            prios.append(f"Abrir mais abrigos: faltam vagas para cerca de {_milhar(s['pessoas_sem_vaga'])} pessoas.")
        if eqs:
            prios.append(f"Evacuar e realocar os atendimentos de {eqs}.")
        return {
            "resumo": f"{s['cenario']['descricao']}: {causa}; cerca de {_milhar(s['domicilios_atingidos'])} domicílios podem ser atingidos.",
            "prioridades": prios[:3],
            "sms": f"Defesa Civil Pelotas: cheia em {micros}. Saia de casa agora e vá para o abrigo indicado. Emergência: 199."[:160],
            "fonte": "texto-padrao",
        }
    prios = [f"Emitir alerta prioritário para {micros}."]
    if eqs:
        prios.append(f"Planejar a evacuação e a realocação de atendimentos de {eqs}.")
    if s["pessoas_sem_vaga"] > 0:
        prios.append(f"Abrir abrigos adicionais: faltam vagas para cerca de {_milhar(s['pessoas_sem_vaga'])} pessoas.")
    else:
        prios.append("Confirmar a abertura e a equipe dos abrigos indicados.")
    return {
        "resumo": (
            f"{s['cenario']['descricao']}: cerca de {_milhar(s['domicilios_atingidos'])} domicílios e "
            f"{_milhar(s['pessoas_estimadas'])} pessoas seriam atingidos."
        ),
        "prioridades": prios[:3],
        "sms": f"Defesa Civil Pelotas: risco de cheia em {micros}. Prepare-se e siga para o abrigo indicado ao aviso oficial."[:160],
        "fonte": "texto-padrao",
    }


def fase_e_causa(s: dict) -> tuple[str, str]:
    """Regra explícita (não é a IA que decide): fase da resposta e causa principal da água."""
    pelo_canal = s.get("atingidos_so_canal", 0) + s.get("atingidos_pelos_dois", 0)
    pelos_arroios = s.get("atingidos_so_arroios", 0)
    causa = "cheia do Canal São Gonçalo" if pelo_canal >= pelos_arroios else "chuva forte nos arroios e sangas da cidade"
    if s["domicilios_atingidos"] == 0:
        fase = "PREVENIR"
    elif s["domicilios_criticos"] >= 500 or pelo_canal >= 1000:
        fase = "EVACUAR"
    else:
        fase = "PREPARAR"
    return fase, causa


def gerar_boletim(s: dict, contexto: dict | None = None) -> dict:
    fase, causa = fase_e_causa(s)
    resumo_entrada = {
        "contexto_do_dia": contexto,
        "fase": fase,
        "causa_principal": causa,
        "nivel_do_canal_m": s["cenario"]["nivel_m"],
        "casas_atingidas_pelo_canal": s.get("atingidos_so_canal", 0) + s.get("atingidos_pelos_dois", 0),
        "casas_atingidas_so_pelos_arroios": s.get("atingidos_so_arroios", 0),
        "cenario": s["cenario"]["descricao"],
        "domicilios_atingidos": s["domicilios_atingidos"],
        "domicilios_com_mais_de_50cm": s["domicilios_criticos"],
        "pessoas_estimadas": s["pessoas_estimadas"],
        "pessoas_sem_vaga_em_abrigo": s["pessoas_sem_vaga"],
        "abrigos_superlotados": s["abrigos_superlotados"],
        "microrregioes_mais_atingidas": [m["nome"] for m in s["por_microrregiao"][:5]],
        "equipamentos_a_evacuar": [e["nome"] for e in s["equipamentos_atingidos"][:6]],
    }
    chave = "boletim:" + json.dumps(resumo_entrada, ensure_ascii=False, sort_keys=True)
    if chave in _cache:
        return _cache[chave]
    p = _provedor()
    if p:
        url, modelo, headers = p
        try:
            r = httpx.post(
                url,
                headers=headers,
                timeout=TIMEOUT_S,
                json={
                    "model": modelo,
                    "temperature": 0.2,
                    "max_tokens": 2000,
                    **_extras(modelo),
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": SISTEMA_BOLETIM},
                        {"role": "user", "content": json.dumps(resumo_entrada, ensure_ascii=False)},
                    ],
                },
            )
            r.raise_for_status()
            d = json.loads(r.json()["choices"][0]["message"]["content"])
            if isinstance(d.get("resumo"), str) and isinstance(d.get("prioridades"), list):
                base = boletim_padrao(s, contexto)
                d = {k: _limpar_boletim(v) for k, v in d.items()}
                out = {
                    "resumo": d["resumo"].strip(),
                    "prioridades": [str(x).strip() for x in d["prioridades"] if str(x).strip()][:3] or base["prioridades"],
                    "sms": (str(d.get("sms") or "").strip() or base["sms"])[:160],
                    "fonte": f"ia:{nome_provedor()}:{modelo}",
                }
                _cache[chave] = out
                return out
        except Exception as e:  # noqa: BLE001
            print(f"[ia] falha no boletim: {e}")
    return boletim_padrao(s, contexto)
