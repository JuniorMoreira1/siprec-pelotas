"""Situação de hoje: dados reais para o uso diário do Escudo Pelotas.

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
FUSO = ZoneInfo("America/Sao_Paulo")

# Ponto do GloFAS no Jacuí, próximo à foz no Guaíba (principal entrada da Lagoa dos Patos).
GUAIBA = {"latitude": -29.95, "longitude": -51.30}
PICO_2024_M3S = 14420.0  # pico diário do mesmo ponto no GloFAS, em 14/05/2024

ARROIO = {"latitude": -31.70, "longitude": -52.30}
PICO_2024_ARROIO_M3S = 149.0  # pico diário do Arroio Pelotas no GloFAS, em 02/05/2024

_cache: dict = {}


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
    }
    _cache.update(ta=time.time(), arroio=dados)
    return dados


def nivel_registrado() -> dict | None:
    try:
        return json.loads(ARQ_NIVEL.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return None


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
        "serie": serie,
    }
    _cache.update(t=time.time(), dados=dados)
    return dados


def vigilancia(vazao: dict | None, chuva_7d_mm: float | None, nivel: dict | None, arroio: dict | None = None, dias: list | None = None) -> dict:
    """Combina os sinais em um nível de vigilância. Regra simples e explícita, ajustável pela Defesa Civil."""
    motivos = []
    pontos = 0
    if vazao:
        p = vazao["pct_2024"]
        if p >= 60:
            pontos += 2
            motivos.append(f"Vazão prevista no Jacuí chega a {p}% do pico de 2024 em {vazao['data_pico'][8:10]}/{vazao['data_pico'][5:7]}.")
        elif p >= 30:
            pontos += 1
            motivos.append(f"Vazão prevista no Jacuí chega a {p}% do pico de 2024.")
    if arroio and arroio["pct_2024"] >= 40:
        pontos += 1 if arroio["pct_2024"] < 70 else 2
        motivos.append(f"Arroio Pelotas pode chegar a {arroio['pct_2024']}% do pico de 2024 (chuva local).")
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
            pontos += 2
            motivos.append(f"Canal São Gonçalo medido a {str(n).replace('.', ',')} m.")
        elif n >= 1.5:
            pontos += 1
            motivos.append(f"Canal São Gonçalo medido a {str(n).replace('.', ',')} m.")
    estado = "ALERTA" if pontos >= 3 else "OBSERVACAO" if pontos >= 1 else "NORMAL"
    texto = {
        "NORMAL": "Sem sinal de cheia nos próximos dias. Bom momento para preparar o plano da família.",
        "OBSERVACAO": "Há sinais de aumento da água. Confira o plano da sua casa e acompanhe os avisos.",
        "ALERTA": "Sinais fortes de cheia. Siga as orientações da Defesa Civil e prepare-se para sair.",
    }[estado]
    return {"estado": estado, "texto": texto, "motivos": motivos or ["Nenhum sinal acima dos limites de atenção."]}
