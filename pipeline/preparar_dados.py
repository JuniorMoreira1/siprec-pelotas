"""Pipeline de dados do Escudo Pelotas.

Lê o kit oficial do HACKAPEL 2026 (KML, SHP, XLSX e o Modelo Digital de Terreno de 50 cm)
e gera:
  - dados/processado/  -> bases consultadas pela API (domicílios, endereços, equipamentos, resumo)
  - web/public/data/   -> camadas GeoJSON leves para o mapa

Uso:
  python pipeline/preparar_dados.py --kit "C:/caminho/para/kit"
"""
from __future__ import annotations

import argparse
import json
import re
import time
import unicodedata
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import rasterio
from pyproj import Transformer
from scipy.spatial import cKDTree
from shapely.geometry import mapping

from kml import campo_texto, ler_pasta

RAIZ = Path(__file__).resolve().parents[1]
SAIDA_API = RAIZ / "dados" / "processado"
SAIDA_WEB = RAIZ / "web" / "public" / "data"

UTM = "EPSG:31982"  # SIRGAS 2000 / UTM 22S
WGS = "EPSG:4326"

# Equipamento considerado "seguro" para abrigo/atendimento: terreno acima desta cota (m),
# fora das faixas do Decreto 7.072/2025 e fora das áreas alagadas em 2024.
COTA_SEGURA = 5.0

MYMAPS = "Dados MyMaps/dados_enchente_2024_mymaps.kml"


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def normalizar(txt: str) -> str:
    txt = unicodedata.normalize("NFKD", str(txt)).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", txt.upper()).strip()


# ---------------------------------------------------------------- camadas de área

def carregar_cotas(kit: Path) -> gpd.GeoDataFrame:
    partes = []
    for faixa, arq in (("0-2m", "ARE-COTA 2M.shp"), ("2-4m", "ARE-COTA 4M.shp")):
        g = gpd.read_file(kit / "Dados SHP" / "AREAS BAIXA-Decreto25" / arq).to_crs(UTM)
        g = g[g.geometry.notna() & ~g.geometry.is_empty]
        g["geometry"] = g.geometry.buffer(0)
        g["faixa"] = faixa
        g["dentro_dique"] = g["Local"].str.contains("Dentro", case=False, na=False)
        partes.append(g[["faixa", "dentro_dique", "geometry"]])
    return gpd.GeoDataFrame(pd.concat(partes, ignore_index=True), crs=UTM)


def classificar_relato(texto: str) -> str:
    t = normalizar(texto).lower()
    if "tubula" in t or "esgoto" in t:
        return "retorno_esgoto"
    if "alagadi" in t or "pantan" in t or "canal atras" in t or "banhado" in t:
        return "banhado"
    if "saneamento" in t or "canal irregular" in t or "mais baixa" in t or "sesi" in t:
        return "drenagem"
    if any(k in t for k in ("lagoa", "enchente", "z3", "barro duro", "laranjal", "simoes")):
        return "avanco_agua"
    if any(k in t for k in ("foto", "imagens", "cidad", "morador")):
        return "relato_morador"
    return "mapeamento"


def _limpar_html(txt: str) -> str:
    txt = re.sub(r"<br\s*/?>|</div>", "\n", txt)
    txt = re.sub(r"<[^>]+>", "", txt)
    return re.sub(r"\n{2,}", "\n", txt).strip()


def carregar_alagadas(kit: Path) -> gpd.GeoDataFrame:
    itens = ler_pasta(kit / MYMAPS, "Areas_alagadas_uniao_2024")
    linhas = []
    for it in itens:
        d = it["dados"]
        nomes = [v for k, v in d.items() if k.lower().startswith("name") and v]
        if len(nomes) > 1:  # artefato da união de camadas: Name_5 se repete em vários polígonos
            nomes = [n for n in nomes if n != "Estrado_do_Engenho"] or nomes
        descr = [
            _limpar_html(v)
            for k, v in d.items()
            if (k.lower().startswith("descri")) and v and "fid:" not in v and not v.startswith("descrição:")
        ]
        nome = (nomes[-1] if nomes else "Área alagada 2024").replace("_", " ")
        relato = max(descr, key=len) if descr else ""
        linhas.append(
            {
                "nome": nome,
                "relato": relato[:600],
                "tipo": classificar_relato(f"{nome} {relato}"),
                "geometry": it["geometry"],
            }
        )
    g = gpd.GeoDataFrame(linhas, geometry="geometry", crs=WGS).to_crs(UTM)
    g["geometry"] = g.geometry.buffer(0)
    return g


def carregar_risco_0705(kit: Path) -> gpd.GeoDataFrame:
    itens = ler_pasta(kit / MYMAPS, "Mapa de risco Pelotas - 07/05")
    g = gpd.GeoDataFrame(
        [{"categoria": it["nome"], "geometry": it["geometry"]} for it in itens],
        geometry="geometry",
        crs=WGS,
    ).to_crs(UTM)
    g["geometry"] = g.geometry.buffer(0)
    return g


def carregar_microrregioes(kit: Path) -> gpd.GeoDataFrame:
    g = gpd.read_file(kit / "Dados KML" / "Bairros.kml")
    txt = g["descri____o"].fillna("")
    out = gpd.GeoDataFrame(
        {
            "codigo": [campo_texto(t, "CODMICRO") or n for t, n in zip(txt, g["Name"])],
            "nome": [(campo_texto(t, "NOMEMICRO") or "").title() for t in txt],
            "macro": [(campo_texto(t, "NOMEMACRO") or "").title() for t in txt],
        },
        geometry=g.geometry.values,
        crs=g.crs,
    ).to_crs(UTM)
    out["geometry"] = out.geometry.buffer(0)
    return out


# ---------------------------------------------------------------- equipamentos

def _num(v) -> float | None:
    try:
        f = float(v)
        return None if np.isnan(f) else f
    except (TypeError, ValueError):
        return None


def carregar_equipamentos(kit: Path) -> gpd.GeoDataFrame:
    pasta = kit / "Dados KML"
    linhas = []

    def add(g, tipo, nome_col, end_fn, vagas_col=None, telefone_col=None):
        for _, r in g.iterrows():
            linhas.append(
                {
                    "tipo": tipo,
                    "nome": str(r[nome_col]).strip().title(),
                    "endereco": end_fn(r),
                    "vagas": _num(r.get(vagas_col)) if vagas_col else None,
                    "telefone": (str(int(_num(r.get(telefone_col)))) if telefone_col and _num(r.get(telefone_col)) else None),
                    "geometry": r.geometry,
                }
            )

    ubs = gpd.read_file(pasta / "UBS.kml")
    add(ubs, "ubs", "NOME", lambda r: f"{str(r['LOGRA']).title()}, {r['NUMERO']}")
    est = gpd.read_file(pasta / "ESCOLAS_ESTADUAIS.kml")
    add(est, "escola_estadual", "NOME", lambda r: str(r["ENDERECO"]).title(), "TOTAL_VAGA", "TELEFONE")
    mun = gpd.read_file(pasta / "ESCOLAS_MUNICIPAIS.kml")
    mun["NOME"] = mun["nome_1"].fillna(mun["NOME"]).str.replace(r"\s+", " ", regex=True)
    add(mun, "escola_municipal", "NOME", lambda r: str(r["ENDERECO1"]).title())
    par = gpd.read_file(pasta / "ESCOLAS_PARTICULARES.kml")
    add(par, "escola_particular", "NOME", lambda r: str(r["ENDERECO"]).title(), "TOTAL_VAGA", "TELEFONE")
    hos = gpd.read_file(pasta / "HOSPITAIS.kml")
    add(hos, "hospital", "NOME", lambda r: f"{str(r['NOME_LOGRA']).title()}, {r.get('N§', '')}")

    g = gpd.GeoDataFrame(linhas, geometry="geometry", crs=WGS).to_crs(UTM)
    g = g[g.geometry.notna()].reset_index(drop=True)
    g["id"] = [f"{t[:3]}-{i:03d}" for i, t in enumerate(g["tipo"])]
    return g


# ---------------------------------------------------------------- terreno

def amostrar_mdt(kit: Path, xs: np.ndarray, ys: np.ndarray) -> np.ndarray:
    """Cota do terreno (m) no Modelo Digital de Terreno 50 cm (2015) para pontos em UTM 22S."""
    caminho = kit / "MDT - Modelo Digital de Terreno" / "mdt_50cm_2015_mosaico32bts.tif"
    out = np.full(len(xs), np.nan, dtype="float32")
    with rasterio.open(caminho) as r:
        if r.crs and r.crs.to_epsg() not in (31982, 32722):
            tr = Transformer.from_crs(UTM, r.crs, always_xy=True)
            xs, ys = tr.transform(xs, ys)
        linhas, colunas = rasterio.transform.rowcol(r.transform, xs, ys)
        linhas, colunas = np.asarray(linhas), np.asarray(colunas)
        dentro = (linhas >= 0) & (linhas < r.height) & (colunas >= 0) & (colunas < r.width)
        # Lê em blocos de 512 linhas para não carregar o raster inteiro (~9 GB) na memória.
        bloco = 512
        idx = np.where(dentro)[0]
        ordem = idx[np.argsort(linhas[idx])]
        inicio = 0
        while inicio < len(ordem):
            l0 = (linhas[ordem[inicio]] // bloco) * bloco
            fim = inicio
            while fim < len(ordem) and linhas[ordem[fim]] < l0 + bloco:
                fim += 1
            sel = ordem[inicio:fim]
            c0, c1 = colunas[sel].min(), colunas[sel].max() + 1
            janela = rasterio.windows.Window(c0, l0, c1 - c0, min(bloco, r.height - l0))
            arr = r.read(1, window=janela)
            vals = arr[linhas[sel] - l0, colunas[sel] - c0]
            out[sel] = vals
            inicio = fim
        nodata = r.nodata
    out[(out > 1000) | (out < -50)] = np.nan
    if nodata is not None:
        out[out == nodata] = np.nan
    return out


# ---------------------------------------------------------------- domicílios

def carregar_domicilios(kit: Path) -> gpd.GeoDataFrame:
    df = pd.read_excel(
        kit / "Dados planilhas" / "residenciais_totais_Pelotas_IBGE_2022.xlsx",
        dtype={"COD_UNICO_": "Int64", "CEP": "string"},
    )
    log(f"  planilha IBGE: {len(df):,} linhas")
    dom = df[df["COD_ESPECI"] == "Domicílio particular"].copy()
    dom = dom.drop_duplicates("COD_UNICO_")
    dom = dom[dom["LATITUDE"].notna() & dom["LONGITUDE"].notna()]
    log(f"  domicílios particulares únicos: {len(dom):,}")

    def endereco(r):
        partes = [str(r["NOM_TIPO_S"]).title() if pd.notna(r["NOM_TIPO_S"]) else ""]
        if pd.notna(r["NOM_TITULO"]):
            partes.append(str(r["NOM_TITULO"]).title())
        partes.append(str(r["NOM_SEGLOG"]).title())
        num = r["NUM_ENDERE"]
        num = str(int(num)) if pd.notna(num) else "s/n"
        return re.sub(r"\s+", " ", " ".join(p for p in partes if p)).strip() + f", {num}"

    dom["endereco"] = dom.apply(endereco, axis=1)
    dom["localidade"] = dom["DSC_LOCALI"].fillna("").str.title()
    dom["precisao"] = dom["NV_GEO_COO"].fillna(9).astype(int)
    g = gpd.GeoDataFrame(
        dom[["COD_UNICO_", "endereco", "localidade", "CEP", "precisao", "LATITUDE", "LONGITUDE"]],
        geometry=gpd.points_from_xy(dom["LONGITUDE"], dom["LATITUDE"]),
        crs=WGS,
    ).to_crs(UTM)
    return g.rename(columns={"COD_UNICO_": "cod_unico", "LATITUDE": "lat", "LONGITUDE": "lon", "CEP": "cep"}).reset_index(drop=True)


def juntar_poligonos(pontos: gpd.GeoDataFrame, poligonos: gpd.GeoDataFrame, colunas: list[str]) -> pd.DataFrame:
    """Atribui a cada ponto os atributos do primeiro polígono que o contém."""
    j = gpd.sjoin(pontos[["geometry"]], poligonos[colunas + ["geometry"]], predicate="within", how="left")
    j = j[~j.index.duplicated(keep="first")]
    return j[colunas]


# ---------------------------------------------------------------- saída

def salvar_geojson(g: gpd.GeoDataFrame, nome: str, tolerancia: float = 2.0) -> None:
    g = g.copy()
    if tolerancia:
        g["geometry"] = g.geometry.simplify(tolerancia, preserve_topology=True)
    g = g.to_crs(WGS)
    feats = []
    for _, r in g.iterrows():
        props = {k: (None if (isinstance(v, float) and np.isnan(v)) else v) for k, v in r.drop("geometry").items()}
        geom = mapping(r.geometry)
        feats.append({"type": "Feature", "properties": props, "geometry": _arredondar(geom)})
    (SAIDA_WEB / f"{nome}.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": feats}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    log(f"  web/public/data/{nome}.geojson ({len(feats)} feições)")


def _arredondar(geom):
    def r(c):
        if isinstance(c, (list, tuple)) and c and isinstance(c[0], (int, float)):
            return [round(c[0], 6), round(c[1], 6)]
        return [r(x) for x in c]

    return {"type": geom["type"], "coordinates": r(geom["coordinates"])}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--kit", required=True, type=Path)
    kit = ap.parse_args().kit
    SAIDA_API.mkdir(parents=True, exist_ok=True)
    SAIDA_WEB.mkdir(parents=True, exist_ok=True)

    log("Camadas de área")
    cotas = carregar_cotas(kit)
    alagadas = carregar_alagadas(kit)
    risco = carregar_risco_0705(kit)
    micro = carregar_microrregioes(kit)

    log("Equipamentos")
    eq = carregar_equipamentos(kit)
    eq["cota_terreno"] = amostrar_mdt(kit, eq.geometry.x.values, eq.geometry.y.values)
    eq_faixa = juntar_poligonos(eq, cotas, ["faixa", "dentro_dique"])
    eq["faixa_decreto"] = eq_faixa["faixa"].values
    eq["dentro_dique"] = eq_faixa["dentro_dique"].values
    eq["alagado_2024"] = juntar_poligonos(eq, alagadas, ["nome"])["nome"].notna().values
    eq["seguro"] = (
        (eq["cota_terreno"] >= COTA_SEGURA) & eq["faixa_decreto"].isna() & ~eq["alagado_2024"]
    )
    eq["micro"] = juntar_poligonos(eq, micro, ["nome"])["nome"].values
    log(f"  {len(eq)} equipamentos, {int(eq['seguro'].sum())} seguros (cota >= {COTA_SEGURA} m)")

    log("Domicílios (Censo 2022 / CNEFE)")
    dom = carregar_domicilios(kit)
    log("  amostrando o Modelo Digital de Terreno…")
    dom["cota"] = amostrar_mdt(kit, dom.geometry.x.values, dom.geometry.y.values)
    log(f"  cota obtida para {int(dom['cota'].notna().sum()):,} domicílios")

    f = juntar_poligonos(dom, cotas, ["faixa", "dentro_dique"])
    dom["faixa_decreto"] = f["faixa"].values
    dom["dentro_dique"] = f["dentro_dique"].values
    a = juntar_poligonos(dom, alagadas, ["nome", "tipo"])
    dom["alagado_2024"] = a["nome"].values
    dom["tipo_2024"] = a["tipo"].values
    dom["risco_0705"] = juntar_poligonos(dom, risco, ["categoria"])["categoria"].values
    m = juntar_poligonos(dom, micro, ["codigo", "nome", "macro"])
    dom["micro"] = m["codigo"].values
    dom["micro_nome"] = m["nome"].values
    dom["macro"] = m["macro"].values

    log("Abrigo e UBS seguros mais próximos")
    seguros = eq[eq["seguro"]]
    xy = np.c_[dom.geometry.x.values, dom.geometry.y.values]
    for tipo, filtro in (("abrigo", seguros["tipo"].str.startswith("escola")), ("ubs", seguros["tipo"] == "ubs")):
        alvo = seguros[filtro]
        arvore = cKDTree(np.c_[alvo.geometry.x.values, alvo.geometry.y.values])
        dist, idx = arvore.query(xy)
        dom[f"{tipo}_id"] = alvo["id"].values[idx]
        dom[f"{tipo}_dist_m"] = np.round(dist).astype(int)

    # ------------------------------------------------ bases da API
    cols = [
        "cod_unico", "endereco", "localidade", "cep", "precisao", "lat", "lon", "cota",
        "faixa_decreto", "dentro_dique", "alagado_2024", "tipo_2024", "risco_0705",
        "micro", "micro_nome", "macro", "abrigo_id", "abrigo_dist_m", "ubs_id", "ubs_dist_m",
    ]
    base = pd.DataFrame(dom[cols])
    base["cota"] = base["cota"].round(2)
    base["dentro_dique"] = base["dentro_dique"].astype("boolean")
    base.to_parquet(SAIDA_API / "domicilios.parquet", index=False)
    log(f"  dados/processado/domicilios.parquet ({len(base):,})")

    eq_out = eq.to_crs(WGS)
    eq_json = [
        {
            "id": r["id"], "tipo": r["tipo"], "nome": r["nome"], "endereco": r["endereco"],
            "vagas": _num(r["vagas"]), "telefone": r["telefone"] if isinstance(r["telefone"], str) else None,
            "cota_terreno": None if np.isnan(r["cota_terreno"]) else round(float(r["cota_terreno"]), 2),
            "faixa_decreto": r["faixa_decreto"] if isinstance(r["faixa_decreto"], str) else None,
            "dentro_dique": bool(r["dentro_dique"]) if isinstance(r["dentro_dique"], (bool, np.bool_)) else None,
            "alagado_2024": bool(r["alagado_2024"]), "seguro": bool(r["seguro"]),
            "micro": r["micro"] if isinstance(r["micro"], str) else None,
            "lat": round(r.geometry.y, 6), "lon": round(r.geometry.x, 6),
        }
        for _, r in eq_out.iterrows()
    ]
    eq_json = [
        {k: (None if isinstance(v, float) and np.isnan(v) else v) for k, v in e.items()} for e in eq_json
    ]
    (SAIDA_API / "equipamentos.json").write_text(json.dumps(eq_json, ensure_ascii=False, indent=1), encoding="utf-8")

    # ------------------------------------------------ camadas do mapa
    log("Camadas GeoJSON")
    salvar_geojson(cotas, "cotas_decreto", 1.5)
    salvar_geojson(alagadas, "alagadas_2024", 1.5)
    salvar_geojson(risco, "risco_0705", 1.5)
    salvar_geojson(micro, "microrregioes", 3.0)
    (SAIDA_WEB / "equipamentos.json").write_text(json.dumps(eq_json, ensure_ascii=False), encoding="utf-8")

    # ------------------------------------------------ resumo e validação do modelo de terreno
    tem = base["cota"].notna()
    alag = base["alagado_2024"].notna()
    resumo = {
        "domicilios": int(len(base)),
        "domicilios_com_cota": int(tem.sum()),
        "abaixo_2m_mdt": int((base["cota"] < 2).sum()),
        "abaixo_4m_mdt": int((base["cota"] < 4).sum()),
        "faixa_0_2_decreto": int((base["faixa_decreto"] == "0-2m").sum()),
        "faixa_2_4_decreto": int((base["faixa_decreto"] == "2-4m").sum()),
        "dentro_dique_abaixo_4m": int((base["dentro_dique"] == True).sum()),  # noqa: E712
        "alagados_2024": int(alag.sum()),
        "alagados_2024_por_tipo": base.loc[alag, "tipo_2024"].value_counts().to_dict(),
        "risco_0705": base["risco_0705"].value_counts().to_dict(),
        "validacao_2024": {
            f"cota_menor_{n}m": round(float((base.loc[alag & tem, "cota"] < n).mean()), 3)
            for n in (2, 3, 3.13, 4, 5)
        },
        "equipamentos": {
            t: {"total": int((eq["tipo"] == t).sum()), "seguros": int(((eq["tipo"] == t) & eq["seguro"]).sum())}
            for t in sorted(eq["tipo"].unique())
        },
        "cota_segura_m": COTA_SEGURA,
        "fontes": [
            "CNEFE/Censo 2022 (IBGE) - residenciais_totais_Pelotas_IBGE_2022.xlsx",
            "MDT 50 cm (2015) - Prefeitura de Pelotas",
            "Decreto 7.072/2025 - áreas baixas cota 2 m e 4 m",
            "Áreas alagadas 2024 e Mapa de risco 07/05/2024 - Observatório/Defesa Civil",
            "UBS, escolas e hospitais - Prefeitura de Pelotas",
        ],
    }
    (SAIDA_API / "resumo.json").write_text(json.dumps(resumo, ensure_ascii=False, indent=1), encoding="utf-8")
    log("Resumo:\n" + json.dumps(resumo, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
