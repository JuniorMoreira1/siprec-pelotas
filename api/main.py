"""API do SIPREC (FastAPI)."""
from __future__ import annotations

import json
import os
from datetime import datetime, timezone
import re
import time
import unicodedata
from functools import lru_cache
from pathlib import Path

import httpx
import numpy as np
import pandas as pd
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from scipy.spatial import cKDTree

from ia import gerar_boletim, gerar_orientacao, nome_provedor
from motor_risco import ARROIO_RAIO_M, CORPOS_DO_CANAL, capacidade, CHUVA_INICIO_MM, CHUVA_MM_POR_METRO, SUBIDA_MAX_M, Cenario, alocar_abrigos, atingidos, avaliar, situacao, subida_arroio

RAIZ = Path(__file__).resolve().parents[1]
load_dotenv(RAIZ / ".env")
DADOS = RAIZ / "dados" / "processado"
WEB = RAIZ / "web" / "dist"

app = FastAPI(title="SIPREC API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


def _norm(txt: str) -> str:
    txt = unicodedata.normalize("NFKD", str(txt)).encode("ascii", "ignore").decode().upper()
    return re.sub(r"[^A-Z0-9 ]+", " ", re.sub(r"\s+", " ", txt)).strip()


class Base:
    def __init__(self) -> None:
        self.df = pd.read_parquet(DADOS / "domicilios.parquet")
        self.df["dentro_dique"] = self.df["dentro_dique"].astype(object).where(self.df["dentro_dique"].notna(), None)
        self.equipamentos: list[dict] = json.loads((DADOS / "equipamentos.json").read_text(encoding="utf-8"))
        self.eq_por_id = {e["id"]: e for e in self.equipamentos}
        self.resumo = json.loads((DADOS / "resumo.json").read_text(encoding="utf-8"))
        lat0 = np.deg2rad(-31.75)
        self._escala = np.array([np.cos(lat0) * 111_320, 110_540])
        self.arvore = cKDTree(self.df[["lon", "lat"]].to_numpy() * self._escala)
        busca = (self.df["endereco"] + " " + self.df["localidade"].fillna("")).map(_norm)
        self.df["_busca"] = busca
        self.df["_num"] = self.df["endereco"].str.extract(r",\s*(\d+)$")[0]
        # Abrigos seguros (escolas em terreno seguro) e os 10 mais próximos de cada domicílio.
        self.abrigos = [e for e in self.equipamentos if e["seguro"] and e["tipo"].startswith("escola")]
        arv = cKDTree(np.array([[a["lon"], a["lat"]] for a in self.abrigos]) * self._escala)
        dist, idx = arv.query(self.df[["lon", "lat"]].to_numpy() * self._escala, k=10)
        self.viz_idx, self.viz_dist = idx, dist
        self._alocacoes: dict = {}
        self._viz_conf: dict = {}
        self._pos_abrigo = {a["id"]: k for k, a in enumerate(self.abrigos)}

    def confirmados(self) -> tuple[str, ...]:
        """Ids dos abrigos confirmados pela Defesa Civil (só os que estão na lista de abrigos seguros)."""
        import hoje

        return tuple(sorted(i for i in hoje.abrigos_confirmados()["ids"] if i in self._pos_abrigo))

    def vizinhos(self) -> tuple[np.ndarray, np.ndarray, tuple[str, ...]]:
        """Abrigos mais próximos de cada casa: só entre os confirmados, se a Defesa Civil já confirmou algum."""
        conf = self.confirmados()
        if not conf:
            return self.viz_idx, self.viz_dist, conf
        if conf not in self._viz_conf:
            pos = np.array([self._pos_abrigo[i] for i in conf])
            arv = cKDTree(np.array([[self.abrigos[k]["lon"], self.abrigos[k]["lat"]] for k in pos]) * self._escala)
            k = min(10, len(pos))
            dist, idx = arv.query(self.df[["lon", "lat"]].to_numpy() * self._escala, k=k)
            if k == 1:
                dist, idx = dist[:, None], idx[:, None]
            self._viz_conf = {conf: (pos[idx], dist)}
        idx, dist = self._viz_conf[conf]
        return idx, dist, conf

    def alocacao(self, cen: Cenario) -> tuple[np.ndarray, np.ndarray]:
        viz_idx, viz_dist, conf = self.vizinhos()
        chave = (round(cen.nivel_m, 2), cen.dique_falha, round(cen.chuva_mm), conf)
        if chave not in self._alocacoes:
            m = atingidos(self.df, cen).to_numpy()
            self._alocacoes[chave] = alocar_abrigos(m, viz_idx, viz_dist, self.abrigos)
            if len(self._alocacoes) > 64:
                self._alocacoes.pop(next(iter(self._alocacoes)))
        return self._alocacoes[chave]

    def perto(self, lat: float, lon: float) -> tuple[int, float]:
        d, i = self.arvore.query(np.array([lon, lat]) * self._escala)
        return int(i), float(d)


@lru_cache(maxsize=1)
def base() -> Base:
    return Base()


def _registro(i: int) -> dict:
    r = base().df.iloc[i]
    out = {}
    for k, v in r.items():
        if k.startswith("_"):
            continue
        if isinstance(v, np.generic):
            v = v.item()
        if v is pd.NA or (isinstance(v, float) and np.isnan(v)):
            v = None
        if k == "cota" and v is not None:
            v = round(float(v), 2)
        out[k] = v
    out["cod_unico"] = int(out["cod_unico"]) if out.get("cod_unico") is not None else None
    for k in ("abrigo_dist_m", "ubs_dist_m", "precisao"):
        if out.get(k) is not None:
            out[k] = int(out[k])
    return out


# ------------------------------------------------------------------ rotas

@app.get("/api/saude")
def saude():
    b = base()
    return {"ok": True, "domicilios": len(b.df), "ia": nome_provedor()}


@app.get("/api/resumo")
def resumo():
    return base().resumo


@app.get("/api/equipamentos")
def equipamentos():
    return base().equipamentos


@app.get("/api/busca")
def busca(q: str = Query(..., min_length=3), limite: int = 8):
    b = base()
    termos = _norm(q).split()
    if not termos:
        return []
    numero = next((t for t in termos if t.isdigit()), None)
    palavras = [t for t in termos if not t.isdigit()]
    m = pd.Series(True, index=b.df.index)
    for p in palavras:
        m &= b.df["_busca"].str.contains(rf"\b{re.escape(p)}", regex=True)
    cand = b.df[m]
    if numero:
        exato = cand[cand["_num"] == numero]
        cand = exato if len(exato) else cand
    cand = cand.drop_duplicates(["endereco", "localidade"]).head(limite)
    return [
        {"cod_unico": int(r.cod_unico), "endereco": r.endereco, "localidade": r.localidade, "lat": r.lat, "lon": r.lon}
        for r in cand.itertuples()
    ]


@app.get("/api/ponto")
def ponto(lat: float, lon: float):
    i, dist = base().perto(lat, lon)
    if dist > 300:
        raise HTTPException(404, "Nenhum domicílio do Censo 2022 a menos de 300 m deste ponto.")
    r = _registro(i)
    r["distancia_clique_m"] = round(dist)
    return r


class PedidoDiagnostico(BaseModel):
    cod_unico: int | None = None
    lat: float | None = None
    lon: float | None = None
    nivel_m: float = Field(3.13, ge=0, le=6.0)
    chuva_mm: float = Field(0, ge=0, le=600)
    dique_falha: bool = False
    usar_ia: bool = True


@app.post("/api/diagnostico")
def diagnostico(p: PedidoDiagnostico):
    b = base()
    if p.cod_unico is not None:
        idx = b.df.index[b.df["cod_unico"] == p.cod_unico]
        if not len(idx):
            raise HTTPException(404, "Endereço não encontrado.")
        i = int(idx[0])
    elif p.lat is not None and p.lon is not None:
        i, dist = b.perto(p.lat, p.lon)
        if dist > 300:
            raise HTTPException(404, "Nenhum domicílio a menos de 300 m deste ponto.")
    else:
        raise HTTPException(422, "Informe cod_unico ou lat/lon.")

    dom = _registro(i)
    cen = Cenario(nivel_m=p.nivel_m, dique_falha=p.dique_falha, chuva_mm=p.chuva_mm)
    av = avaliar(dom, cen)
    abrigo = b.eq_por_id.get(dom.get("abrigo_id"))
    viz_idx, viz_dist, conf = b.vizinhos()
    if conf:  # Defesa Civil já confirmou abrigos: indica o confirmado mais próximo
        abrigo = b.abrigos[viz_idx[i, 0]]
        dom["abrigo_id"], dom["abrigo_dist_m"] = abrigo["id"], int(round(viz_dist[i, 0]))
    destino, dist = b.alocacao(cen)
    if destino[i] >= 0:  # domicílio atingido: usa o abrigo alocado com capacidade no cenário
        abrigo = b.abrigos[destino[i]]
        dom["abrigo_id"], dom["abrigo_dist_m"] = abrigo["id"], int(round(dist[i]))
    ubs = b.eq_por_id.get(dom.get("ubs_id"))

    contexto = {
        "endereco": f"{dom['endereco']} - {dom.get('localidade') or ''}",
        "cenario": cen.descricao(),
        "nivel_alerta": av["nivel_alerta"],
        "motivos": av["motivos"],
        "cota_terreno_m": dom.get("cota"),
        "terreno_em_relacao_a_agua_do_canal": (
            None
            if dom.get("cota") is None or cen.nivel_m < 0.5
            else f"terreno {abs(dom['cota'] - cen.nivel_m):.2f} m {'ACIMA' if dom['cota'] >= cen.nivel_m else 'ABAIXO'} do nível previsto do canal"
        ),
        # Só entra quando importa: casa em terreno baixo (até 5 m) com informação do dique.
        "protecao_do_dique": (
            {
                True: "a casa fica DENTRO da área protegida pelo dique"
                + (" (e neste cenário o dique falha)" if cen.dique_falha else " (o dique está funcionando neste cenário)"),
                False: "a casa fica FORA da área protegida pelo dique: o dique não a protege (isso não quer dizer que o dique esteja desligado)",
            }.get(dom.get("dentro_dique"))
            if (dom.get("cota") or 99) <= 5
            else None
        ),
        "faixa_decreto_7072": dom.get("faixa_decreto"),
        "historico_2024_tipo": dom.get("tipo_2024"),
        "historico_2024_area": dom.get("alagado_2024"),
        "arroio_mais_proximo": {"nome": dom.get("arroio_nome"), "distancia_m": dom.get("arroio_dist_m"), "altura_acima_m": dom.get("altura_arroio_m")},
        "abrigo": {
            "nome": abrigo["nome"],
            "endereco": abrigo["endereco"],
            "distancia_m": dom.get("abrigo_dist_m"),
            "situacao": "abrigo CONFIRMADO pela Defesa Civil" if conf else "POSSÍVEL abrigo: a Defesa Civil ainda não confirmou quais abrigos vão abrir",
        }
        if abrigo
        else None,
        "ubs": {"nome": ubs["nome"], "endereco": ubs["endereco"], "distancia_m": dom.get("ubs_dist_m")} if ubs else None,
    }
    if contexto["protecao_do_dique"] is None:
        contexto.pop("protecao_do_dique")
    orientacao = gerar_orientacao(contexto) if p.usar_ia else None
    if orientacao is None:
        from ia import texto_padrao

        orientacao = texto_padrao(contexto)
    orientacao = {**orientacao, "diagnostico": re.sub(r"(\d)\.(\d)", r"\1,\2", str(orientacao.get("diagnostico", "")))}

    return {
        "domicilio": dom,
        "cenario": {"nivel_m": cen.nivel_m, "dique_falha": cen.dique_falha, "chuva_mm": cen.chuva_mm, "descricao": cen.descricao()},
        **av,
        "abrigo": abrigo,
        "abrigo_confirmado": bool(conf),
        "ubs": ubs,
        "orientacao": orientacao,
        "aviso": "Abrigos indicados são equipamentos em terreno seguro; a lista oficial deve ser validada pela Defesa Civil.",
    }


@app.get("/api/situacao")
def sala_situacao(nivel_m: float = Query(3.13, ge=0, le=6.0), dique_falha: bool = False, chuva_mm: float = Query(0, ge=0, le=600)):
    b = base()
    cen = Cenario(nivel_m=nivel_m, dique_falha=dique_falha, chuva_mm=chuva_mm)
    destino, _ = b.alocacao(cen)
    return situacao(b.df, b.equipamentos, cen, b.abrigos, destino)


_clima_cache: dict = {}


@app.get("/api/boletim")
def api_boletim(
    nivel_m: float = Query(3.13, ge=0, le=6), dique_falha: bool = False, chuva_mm: float = Query(0, ge=0, le=600), hoje: bool = False
):
    """Boletim do cenário para o gestor, escrito pela IA a partir dos números do motor de regras.
    Com hoje=true, recebe também a situação do dia (vigilância e canais), para não se contradizer."""
    contexto = None
    if hoje:
        h = api_hoje()
        contexto = {
            "vigilancia": h["vigilancia"]["estado"],
            "motivos": h["vigilancia"]["motivos"],
            "canais_em_atencao": [
                {"nome": c["nome"], "estado": c["estado"], "transborda_com_mm": c["chuva_limite_mm"]}
                for c in h["canais"]
                if c["estado"] != "NORMAL"
            ],
        }
    return gerar_boletim(sala_situacao(nivel_m, dique_falha, chuva_mm), contexto)


@app.get("/api/ia")
def api_ia():
    from ia import _provedor
    p = _provedor()
    return {"provedor": nome_provedor(), "modelo": p[1] if p else None}


@app.get("/api/clima")
def clima():
    """Previsão Open-Meteo (gratuita, sem chave) para Pelotas: chuva e vento dos próximos 7 dias."""
    if _clima_cache.get("t", 0) > time.time() - 1800:
        return _clima_cache["dados"]
    try:
        r = httpx.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": -31.77, "longitude": -52.34, "timezone": "America/Sao_Paulo", "forecast_days": 7,
                "daily": "precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_direction_10m_dominant",
            },
            timeout=10,
        )
        r.raise_for_status()
        d = r.json()["daily"]
    except Exception as e:  # noqa: BLE001
        raise HTTPException(503, f"Previsão indisponível: {e}") from e

    dias = []
    for data, chuva, prob, vento, direcao in zip(
        d["time"], d["precipitation_sum"], d["precipitation_probability_max"], d["wind_speed_10m_max"], d["wind_direction_10m_dominant"]
    ):
        sul = direcao is not None and (direcao >= 135 and direcao <= 225)
        dias.append({"data": data, "chuva_mm": chuva, "prob_pct": prob, "vento_kmh": vento, "direcao_graus": direcao, "vento_sul": sul})
    total = round(sum(x["chuva_mm"] or 0 for x in dias), 1)
    sinal = "ALTO" if total >= 150 else "MODERADO" if total >= 60 else "NORMAL"
    dados = {
        "fonte": "Open-Meteo",
        "atualizado_em": datetime.now(timezone.utc).isoformat(),
        "chuva_7d_mm": total,
        "dias_vento_sul": sum(x["vento_sul"] for x in dias),
        "sinal": sinal,
        "dias": dias,
        "observacao": "Sinal de atenção baseado em chuva e vento. Não prevê o nível da Lagoa dos Patos.",
    }
    _clima_cache.update(t=time.time(), dados=dados)
    return dados


# ------------------------------------------------------------------ situação de hoje
class ConfirmacaoAbrigos(BaseModel):
    ids: list[str]
    responsavel: str | None = None


class LeituraNivel(BaseModel):
    nivel_m: float = Field(..., ge=-1, le=6)
    responsavel: str | None = None


# Canais e arroios urbanos que transbordam com chuva forte em Pelotas (nomes do OpenStreetMap).
CANAIS = [
    ("Canal do Pepino", ["Canal do Pepino"]),
    ("Canal Santa Bárbara", ["Canal Santa Bárbara", "Antigo Leito do Canal Santa Bárbara", "Arroio Santa Bárbara"]),
    ("Sanga da Barbuda", ["Sanga da Barbuda"]),
    ("Sanga Funda", ["Sanga Funda"]),
    ("Arroio Pelotas", ["Arroio Pelotas"]),
]
MIN_CASAS_TRANSBORDO = 20  # a partir de quantas casas atingidas consideramos que o canal "transborda"


def chuva_max_3dias(c: dict | None) -> float:
    v = [x["chuva_mm"] or 0 for x in (c or {}).get("dias", [])]
    return max((sum(v[i : i + 3]) for i in range(len(v))), default=0.0)


def previsao_canais(chuva_mm: float) -> list[dict]:
    """Para cada canal/arroio: com quanta chuva começa a transbordar e quantas casas a previsão atinge."""
    df = base().df
    perto = df[df["arroio_dist_m"] <= ARROIO_RAIO_M]
    sub = subida_arroio(chuva_mm)
    nomes_principais = {n for _, ns in CANAIS for n in ns}
    grupos = [(r, perto[perto["arroio_nome"].isin(ns)]) for r, ns in CANAIS]
    grupos.append(("Outros arroios e sangas", perto[~perto["arroio_nome"].isin(nomes_principais) & ~perto["arroio_nome"].fillna("").str.contains(CORPOS_DO_CANAL)]))
    out = []
    for rotulo, g in grupos:
        alturas = g["altura_arroio_m"].dropna().sort_values().to_numpy()
        limite = None
        if len(alturas) >= MIN_CASAS_TRANSBORDO:
            h = max(0.0, float(alturas[MIN_CASAS_TRANSBORDO - 1]))
            if h < SUBIDA_MAX_M:
                limite = round(CHUVA_INICIO_MM + h * CHUVA_MM_POR_METRO)
        casas = int((alturas < sub).sum()) if sub > 0 else 0
        estado = "TRANSBORDA" if limite is not None and chuva_mm >= limite else "ATENCAO" if limite is not None and chuva_mm >= limite - 20 else "NORMAL"
        nomes = next((ns for r, ns in CANAIS if r == rotulo), [])
        out.append({"nome": rotulo, "nomes_osm": nomes, "casas_proximas": int(len(g)), "chuva_limite_mm": limite, "casas_atingidas": casas, "estado": estado})
    return out


@app.get("/api/hoje")
def api_hoje():
    """Dados reais do dia: vazão prevista na entrada da Lagoa dos Patos, chuva e o nível medido do canal."""
    import hoje

    try:
        c = clima()
    except HTTPException:
        c = None
    vazao = hoje.vazao_guaiba()
    arroio = hoje.vazao_arroio()
    nivel = hoje.nivel_registrado()
    canais = previsao_canais(chuva_max_3dias(c))
    return {
        "nivel_canal": nivel,
        "vazao_guaiba": vazao,
        "arroio_pelotas": arroio,
        "chuva_7d_mm": c["chuva_7d_mm"] if c else None,
        "chuva_dias": [{"data": x["data"], "mm": x["chuva_mm"], "prob_pct": x["prob_pct"]} for x in c["dias"]] if c else [],
        "chuva_atualizada_em": c["atualizado_em"] if c else None,
        "dias_vento_sul": c["dias_vento_sul"] if c else None,
        "chuva_3d_mm": round(chuva_max_3dias(c)),
        "canais": canais,
        "vigilancia": hoje.vigilancia(vazao, c["chuva_7d_mm"] if c else None, nivel, arroio, c["dias"] if c else None, canais),
    }


@app.post("/api/hoje/nivel")
def api_registrar_nivel(leitura: LeituraNivel, x_token: str | None = Header(default=None)):
    """A Defesa Civil registra a leitura da régua do Canal São Gonçalo. Em produção, defina DEFESA_CIVIL_TOKEN."""
    import hoje

    token = os.getenv("DEFESA_CIVIL_TOKEN")
    if token and x_token != token:
        raise HTTPException(401, "Token da Defesa Civil inválido.")
    return hoje.registrar_nivel(leitura.nivel_m, leitura.responsavel)


@app.get("/api/abrigos")
def api_abrigos():
    """Escolas em terreno seguro que podem servir de abrigo, e quais a Defesa Civil já confirmou."""
    import hoje

    b = base()
    estado = hoje.abrigos_confirmados()
    conf = set(b.confirmados())
    candidatos = [
        {
            "id": a["id"],
            "nome": a["nome"],
            "endereco": a["endereco"],
            "bairro": a.get("micro"),
            "capacidade_estimada": capacidade(a),
            "lat": a["lat"],
            "lon": a["lon"],
            "confirmado": a["id"] in conf,
        }
        for a in sorted(b.abrigos, key=lambda a: ((a.get("micro") or "~"), a["nome"]))
    ]
    return {"confirmados": sorted(conf), "atualizado_em": estado.get("atualizado_em"), "candidatos": candidatos}


@app.post("/api/abrigos/confirmados")
def api_confirmar_abrigos(c: ConfirmacaoAbrigos, x_token: str | None = Header(default=None)):
    """A Defesa Civil marca quais abrigos vão abrir. Lista vazia volta a mostrar 'possíveis abrigos'."""
    import hoje

    token = os.getenv("DEFESA_CIVIL_TOKEN")
    if token and x_token != token:
        raise HTTPException(401, "Token da Defesa Civil inválido.")
    validos = [i for i in c.ids if i in base()._pos_abrigo]
    return hoje.salvar_abrigos_confirmados(validos, c.responsavel)


# ------------------------------------------------------------------ frontend compilado
if WEB.exists():
    app.mount("/assets", StaticFiles(directory=WEB / "assets"), name="assets")

    @app.get("/{caminho:path}")
    def spa(caminho: str):
        alvo = WEB / caminho
        if caminho and alvo.is_file():
            return FileResponse(alvo)
        return FileResponse(WEB / "index.html")
