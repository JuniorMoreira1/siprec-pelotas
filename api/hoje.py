"""Situação de hoje: dados reais para o uso diário do SIPREC.

- Vazão prevista na entrada da Lagoa dos Patos (rio Jacuí/Guaíba), modelo GloFAS do
  Copernicus via Open-Meteo Flood API (gratuita, sem chave), comparada com o pico de maio/2024.
  É a água que chega a Pelotas dias depois: é o que dá a janela de 7 a 10 dias.
- Nível do Canal São Gonçalo lido na régua: registrado pela Defesa Civil no sistema
  (não há telemetria pública do canal). Esse valor vira o cenário "Hoje".
"""
from __future__ import annotations

import json
import time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import httpx

ARQ_NIVEL = Path(__file__).resolve().parent.parent / "dados" / "estado" / "nivel_hoje.json"
DIR_ESTADO = ARQ_NIVEL.parent
FUSO = ZoneInfo("America/Sao_Paulo")

# Ponto do GloFAS no Jacuí, próximo à foz no Guaíba (principal entrada da Lagoa dos Patos).
GUAIBA = {"latitude": -29.95, "longitude": -51.30}
PICO_2024_M3S = 14420.0  # pico diário do mesmo ponto no GloFAS, em 14/05/2024

ARROIO = {"latitude": -31.70, "longitude": -52.30}
PICO_2024_ARROIO_M3S = 149.0  # pico diário do Arroio Pelotas no GloFAS, em 02/05/2024

_cache: dict = {}

CLASSES = [(99, "muito alta"), (95, "alta"), (75, "acima do normal"), (0, "normal")]


def historico(ponto: dict, chave: str) -> dict | None:
    """Percentis da vazão diária dos últimos 10 anos (GloFAS), para dizer se hoje está normal ou alto.
    Baixado uma vez e guardado em dados/estado/."""
    arq = DIR_ESTADO / f"historico_{chave}.json"
    try:
        return json.loads(arq.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        pass
    try:
        r = httpx.get(
            "https://flood-api.open-meteo.com/v1/flood",
            params={**ponto, "daily": "river_discharge", "start_date": "2016-01-01", "end_date": "2025-12-31"},
            timeout=60,
        )
        r.raise_for_status()
        v = sorted(x for x in r.json()["daily"]["river_discharge"] if x is not None)
    except Exception as e:  # noqa: BLE001
        print(f"[hoje] histórico {chave} indisponível: {e}")
        return None
    pct = lambda p: round(v[min(len(v) - 1, int(len(v) * p / 100))], 1)  # noqa: E731
    dados = {"periodo": "2016–2025", "dias": len(v), "p75": pct(75), "p95": pct(95), "p99": pct(99), "valores": v[:: max(1, len(v) // 400)]}
    DIR_ESTADO.mkdir(parents=True, exist_ok=True)
    arq.write_text(json.dumps(dados), encoding="utf-8")
    return dados


def classificar(m3s: float, h: dict | None) -> dict | None:
    """Em que faixa a vazão está, comparada com todos os dias dos últimos 10 anos."""
    if not h:
        return None
    pct_dias = round(100 * sum(1 for x in h["valores"] if x < m3s) / len(h["valores"]))
    for corte, rotulo in CLASSES:
        if corte == 0 or m3s >= h[f"p{corte}"]:
            return {"rotulo": rotulo, "pct_dias": min(pct_dias, 99)}


def vazao_arroio() -> dict | None:
    """Arroio Pelotas: responde à chuva local em 1 a 3 dias (em 2024, pico em 02/05, dez dias antes do canal)."""
    if _cache.get("ta", 0) > time.time() - 3600:
        return _cache["arroio"]
    try:
        r = httpx.get(
            "https://flood-api.open-meteo.com/v1/flood",
            params={**ARROIO, "daily": "river_discharge", "forecast_days": 15},
            timeout=15,
        )
        r.raise_for_status()
        d = r.json()["daily"]
    except Exception as e:  # noqa: BLE001
        print(f"[hoje] arroio indisponível: {e}")
        return None
    serie = [(t, v or 0) for t, v in zip(d["time"], d["river_discharge"])]
    data, pico = max(serie, key=lambda x: x[1])
    dados = {
        "ponto": "Arroio Pelotas",
        "pico_previsto_m3s": round(pico, 1),
        "data_pico": data,
        "pico_2024_m3s": PICO_2024_ARROIO_M3S,
        "pct_2024": round(100 * pico / PICO_2024_ARROIO_M3S),
        "classe_pico": classificar(pico, historico(ARROIO, "arroio_pelotas")),
    }
    _cache.update(ta=time.time(), arroio=dados)
    return dados


def nivel_registrado() -> dict | None:
    try:
        return json.loads(ARQ_NIVEL.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return None


ARQ_ABRIGOS = ARQ_NIVEL.parent / "abrigos_confirmados.json"


def abrigos_confirmados() -> dict:
    """Abrigos que a Defesa Civil confirmou que vão abrir. Lista vazia = ainda sem confirmação."""
    if ARQ_ABRIGOS.exists():
        try:
            return json.loads(ARQ_ABRIGOS.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            pass
    return {"ids": [], "atualizado_em": None, "responsavel": None}


def salvar_abrigos_confirmados(ids: list[str], responsavel: str | None = None) -> dict:
    ARQ_ABRIGOS.parent.mkdir(parents=True, exist_ok=True)
    dados = {
        "ids": sorted(set(ids)),
        "atualizado_em": datetime.now(FUSO).isoformat(timespec="minutes"),
        "responsavel": (responsavel or "")[:60] or None,
    }
    ARQ_ABRIGOS.write_text(json.dumps(dados, ensure_ascii=False), encoding="utf-8")
    return dados


def registrar_nivel(nivel_m: float, responsavel: str | None = None) -> dict:
    ARQ_NIVEL.parent.mkdir(parents=True, exist_ok=True)
    dados = {
        "nivel_m": round(nivel_m, 2),
        "medido_em": datetime.now(FUSO).isoformat(timespec="minutes"),
        "fonte": "Leitura da régua registrada pela Defesa Civil",
        "responsavel": (responsavel or "")[:60] or None,
    }
    ARQ_NIVEL.write_text(json.dumps(dados, ensure_ascii=False), encoding="utf-8")
    return dados


def vazao_guaiba() -> dict | None:
    if _cache.get("t", 0) > time.time() - 3600:
        return _cache["dados"]
    try:
        r = httpx.get(
            "https://flood-api.open-meteo.com/v1/flood",
            params={**GUAIBA, "daily": "river_discharge", "past_days": 7, "forecast_days": 15},
            timeout=15,
        )
        r.raise_for_status()
        d = r.json()["daily"]
    except Exception as e:  # noqa: BLE001
        print(f"[hoje] vazão indisponível: {e}")
        return None
    hoje = datetime.now(FUSO).date().isoformat()
    serie = [{"data": t, "m3s": round(v or 0)} for t, v in zip(d["time"], d["river_discharge"])]
    atual = next((x for x in serie if x["data"] == hoje), serie[7] if len(serie) > 7 else serie[-1])
    futuro = [x for x in serie if x["data"] >= hoje]
    pico = max(futuro, key=lambda x: x["m3s"]) if futuro else atual
    dados = {
        "fonte": "GloFAS (Copernicus) via Open-Meteo",
        "ponto": "Rio Jacuí, entrada do Guaíba e da Lagoa dos Patos",
        "hoje_m3s": atual["m3s"],
        "pico_previsto_m3s": pico["m3s"],
        "data_pico": pico["data"],
        "pico_2024_m3s": PICO_2024_M3S,
        "pct_2024": round(100 * pico["m3s"] / PICO_2024_M3S),
        "classe_hoje": classificar(atual["m3s"], hist := historico(GUAIBA, "jacui")),
        "classe_pico": classificar(pico["m3s"], hist),
        "referencia_p95_m3s": hist["p95"] if hist else None,
        "serie": serie,
    }
    _cache.update(t=time.time(), dados=dados)
    return dados


def vigilancia(vazao: dict | None, chuva_7d_mm: float | None, nivel: dict | None, arroio: dict | None = None, dias: list | None = None, canais: list | None = None) -> dict:
    """Combina os sinais em um nível de vigilância. Regra simples e explícita, ajustável pela Defesa Civil."""
    motivos = []
    pontos = 0
    def ddmm(iso: str) -> str:
        return f"{iso[8:10]}/{iso[5:7]}"

    def pts_classe(c: dict | None, pct_2024: int) -> int:
        if c:
            return {"muito alta": 2, "alta": 1}.get(c["rotulo"], 0)
        return 2 if pct_2024 >= 60 else 1 if pct_2024 >= 30 else 0  # sem histórico: compara com 2024

    if vazao:
        pp = pts_classe(vazao.get("classe_pico"), vazao["pct_2024"])
        if pp:
            pontos += pp
            c = vazao.get("classe_pico")
            extra = f" — mais que em {c['pct_dias']}% dos dias dos últimos 10 anos" if c else ""
            motivos.append(f"Rio Jacuí deve subir até {vazao['pico_previsto_m3s']:,} m³/s em {ddmm(vazao['data_pico'])}{extra}.".replace(",", "."))
    if arroio:
        pa = pts_classe(arroio.get("classe_pico"), arroio["pct_2024"])
        if pa:
            pontos += pa
            motivos.append(f"Arroio Pelotas com vazão {arroio['classe_pico']['rotulo'] if arroio.get('classe_pico') else 'alta'} prevista para {ddmm(arroio['data_pico'])}.")
    dia_forte = max((x for x in (dias or []) if x["chuva_mm"] is not None), key=lambda x: x["chuva_mm"], default=None)
    if dia_forte and dia_forte["chuva_mm"] >= 40:
        d = dia_forte["data"]
        motivos.append(f"Chuva forte prevista para {d[8:10]}/{d[5:7]}: {round(dia_forte['chuva_mm'])} mm em Pelotas.")
    if chuva_7d_mm is not None:
        if chuva_7d_mm >= 150:
            pontos += 2
            motivos.append(f"{round(chuva_7d_mm)} mm de chuva previstos em 7 dias em Pelotas.")
        elif chuva_7d_mm >= 60:
            pontos += 1
            motivos.append(f"{round(chuva_7d_mm)} mm de chuva previstos em 7 dias em Pelotas.")
    if nivel:
        n = nivel["nivel_m"]
        if n >= 2.0:
            pontos += 3  # cheia do canal: alerta e motivo principal
            motivos.insert(0, f"Cheia do Canal São Gonçalo: régua a {str(n).replace('.', ',')} m. Áreas baixas perto do canal podem alagar.")
        elif n >= 1.5:
            pontos += 1
            motivos.append(f"Canal São Gonçalo medido a {str(n).replace('.', ',')} m.")
    transb = [c for c in (canais or []) if c.get("estado") == "TRANSBORDA"]
    if transb:
        pontos += 3  # canal da cidade com previsão de transbordar: alerta direto
        nomes = [c["nome"] if c["nome"][0] != "O" else c["nome"].lower() for c in transb]
        lista = nomes[0] if len(nomes) == 1 else ", ".join(nomes[:-1]) + " e " + nomes[-1]
        verbo = "pode" if len(nomes) == 1 else "podem"
        motivos.insert(1 if (nivel and nivel["nivel_m"] >= 2.0) else 0, f"{lista[0].upper() + lista[1:]} {verbo} transbordar com a chuva prevista.")
    canal_cheio = bool(nivel and nivel["nivel_m"] >= 2.0)
    estado = "ALERTA" if pontos >= 3 else "OBSERVACAO" if pontos >= 1 else "NORMAL"
    texto = {
        "NORMAL": "Sem sinal de cheia nos próximos dias. Bom momento para preparar o plano da família.",
        "OBSERVACAO": "Há sinais de aumento da água. Confira o plano da sua casa e acompanhe os avisos.",
        "ALERTA": "Sinais fortes de cheia. Siga as orientações da Defesa Civil e prepare-se para sair.",
    }[estado]
    if canal_cheio:
        texto = "Cheia do Canal São Gonçalo. Quem mora em área de risco deve ir para o abrigo indicado."
    return {"estado": estado, "texto": texto, "motivos": motivos or ["Nenhum sinal acima dos limites de atenção."]}
