"""Arroios, sangas e canais de Pelotas (OpenStreetMap) e a altura de cada domicílio acima deles.

Uso:  python pipeline/arroios.py --kit "C:/caminho/do/kit" [--osm dados/brutos/osm_cursos_agua.json]

O arquivo OSM vem do Overpass (consulta no README). Para cada domicílio calcula:
  - arroio_nome / arroio_dist_m: curso d'água local mais próximo (exclui o Canal São Gonçalo,
    cuja cheia já é tratada pelo nível do canal);
  - altura_arroio_m: cota do terreno da casa menos a cota do leito/margem do arroio (menor cota
    entre os pontos do arroio mais próximos). É a "altura acima da drenagem" (tipo HAND).
Saída: atualiza dados/processado/domicilios.parquet e gera web/public/data/arroios.geojson.
Dados OSM © colaboradores do OpenStreetMap, licença ODbL.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from pyproj import Transformer
from scipy.spatial import cKDTree

from preparar_dados import UTM, amostrar_mdt

RAIZ = Path(__file__).resolve().parent.parent
EXCLUIR = {"Canal São Gonçalo", "Rio São Gonçalo", "Canal de São Gonçalo"}
PASSO_M = 20  # densificação das linhas


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--kit", required=True, type=Path)
    ap.add_argument("--osm", type=Path, default=RAIZ / "dados" / "brutos" / "osm_cursos_agua.json")
    a = ap.parse_args()

    ways = json.loads(a.osm.read_text(encoding="utf-8"))["elements"]
    ways = [w for w in ways if w.get("geometry") and w.get("tags", {}).get("name") not in EXCLUIR]
    para_utm = Transformer.from_crs(4326, UTM, always_xy=True)

    xs, ys, nomes, feats = [], [], [], []
    for w in ways:
        lon = np.array([p["lon"] for p in w["geometry"]])
        lat = np.array([p["lat"] for p in w["geometry"]])
        x, y = para_utm.transform(lon, lat)
        nome = w["tags"].get("name") or "curso d'água sem nome"
        for i in range(len(x) - 1):
            n = max(1, int(np.hypot(x[i + 1] - x[i], y[i + 1] - y[i]) // PASSO_M))
            t = np.linspace(0, 1, n, endpoint=False)
            xs.extend(x[i] + t * (x[i + 1] - x[i]))
            ys.extend(y[i] + t * (y[i + 1] - y[i]))
            nomes.extend([nome] * n)
        feats.append(
            {
                "type": "Feature",
                "properties": {"nome": nome, "tipo": w["tags"].get("waterway")},
                "geometry": {"type": "LineString", "coordinates": [[round(p["lon"], 5), round(p["lat"], 5)] for p in w["geometry"]]},
            }
        )
    xs, ys = np.array(xs), np.array(ys)
    print(f"{len(ways)} cursos d'água, {len(xs)} pontos amostrados")

    cota_arroio = amostrar_mdt(a.kit, xs, ys)
    ok = ~np.isnan(cota_arroio)
    xs, ys, cota_arroio = xs[ok], ys[ok], cota_arroio[ok]
    nomes = np.array(nomes)[ok]
    arvore = cKDTree(np.c_[xs, ys])

    arq = RAIZ / "dados" / "processado" / "domicilios.parquet"
    df = pd.read_parquet(arq)
    dx, dy = para_utm.transform(df["lon"].to_numpy(), df["lat"].to_numpy())
    dist, idx = arvore.query(np.c_[dx, dy], k=8)
    leito = cota_arroio[idx].min(axis=1)  # cota mais baixa entre os pontos próximos (leito/margem)
    df["arroio_nome"] = nomes[idx[:, 0]]
    df["arroio_dist_m"] = np.round(dist[:, 0]).astype("int32")
    df["altura_arroio_m"] = np.round(df["cota"].to_numpy() - leito, 2).astype("float32")
    df.to_parquet(arq, index=False)

    # Equipamentos (UBS, escolas): mesma medida, para saber quais alagam com chuva forte.
    for arq_eq in (RAIZ / "dados" / "processado" / "equipamentos.json", RAIZ / "web" / "public" / "data" / "equipamentos.json"):
        eqs = json.loads(arq_eq.read_text(encoding="utf-8"))
        ex, ey = para_utm.transform(np.array([e["lon"] for e in eqs]), np.array([e["lat"] for e in eqs]))
        de, ie = arvore.query(np.c_[ex, ey], k=8)
        le = cota_arroio[ie].min(axis=1)
        for e, d0, l0, i0 in zip(eqs, de[:, 0], le, ie[:, 0]):
            c = e.get("cota_terreno")
            e["arroio_nome"] = str(nomes[i0])
            e["arroio_dist_m"] = int(round(d0))
            e["altura_arroio_m"] = None if c is None else round(float(c - l0), 2)
        arq_eq.write_text(json.dumps(eqs, ensure_ascii=False), encoding="utf-8")

    perto = df[df.arroio_dist_m <= 300]
    print(f"Domicílios a até 300 m de um arroio: {len(perto):,}")
    for h in (0.5, 1, 2, 3):
        print(f"  ... e até {h} m acima dele: {(perto.altura_arroio_m <= h).sum():,}")

    (RAIZ / "web" / "public" / "data" / "arroios.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": feats}, ensure_ascii=False), encoding="utf-8"
    )


if __name__ == "__main__":
    main()
