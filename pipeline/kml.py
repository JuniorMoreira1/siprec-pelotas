"""Leitura de KML com ExtendedData preservado (os KMLs do kit misturam camadas)."""
from __future__ import annotations

import re
from pathlib import Path

from lxml import etree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.ops import unary_union

NS = {"k": "http://www.opengis.net/kml/2.2"}


def _coords(texto: str | None) -> list[tuple[float, float]]:
    pts = []
    for trio in (texto or "").split():
        partes = trio.split(",")
        if len(partes) >= 2:
            pts.append((float(partes[0]), float(partes[1])))
    return pts


def _poligono(el) -> Polygon | None:
    ext = _coords(el.findtext("k:outerBoundaryIs/k:LinearRing/k:coordinates", namespaces=NS))
    if len(ext) < 4:
        return None
    furos = [
        _coords(r.text)
        for r in el.findall("k:innerBoundaryIs/k:LinearRing/k:coordinates", NS)
    ]
    poly = Polygon(ext, [f for f in furos if len(f) >= 4])
    return poly if poly.is_valid else poly.buffer(0)


def _geometria(pm):
    polys = [p for p in (_poligono(e) for e in pm.iter("{%s}Polygon" % NS["k"])) if p is not None]
    if polys:
        return polys[0] if len(polys) == 1 else unary_union(polys)
    pt = pm.find(".//k:Point/k:coordinates", NS)
    if pt is not None:
        c = _coords(pt.text)
        return Point(c[0]) if c else None
    ln = pm.find(".//k:LineString/k:coordinates", NS)
    if ln is not None:
        c = _coords(ln.text)
        return LineString(c) if len(c) >= 2 else None
    return None


def ler_pasta(caminho: Path, pasta: str) -> list[dict]:
    """Retorna [{nome, dados, geometry}] dos Placemarks de uma pasta (Folder) do KML."""
    arvore = etree.parse(str(caminho))
    for folder in arvore.iter("{%s}Folder" % NS["k"]):
        if (folder.findtext("k:name", namespaces=NS) or "").strip() == pasta:
            itens = []
            for pm in folder.findall("k:Placemark", NS):
                dados = {
                    d.get("name"): (d.findtext("k:value", namespaces=NS) or "").strip()
                    for d in pm.findall(".//k:ExtendedData/k:Data", NS)
                }
                itens.append(
                    {
                        "nome": (pm.findtext("k:name", namespaces=NS) or "").strip(),
                        "dados": dados,
                        "geometry": _geometria(pm),
                    }
                )
            return itens
    raise KeyError(f"Pasta '{pasta}' não encontrada em {caminho}")


def campo_texto(texto: str, chave: str) -> str | None:
    """Extrai 'CHAVE   valor' do texto de descrição gerado pelo ArcGIS."""
    m = re.search(rf"\b{chave}\s+(.+?)\s*(?:\n|$)", texto)
    return m.group(1).strip() if m else None


__all__ = ["ler_pasta", "campo_texto", "MultiPolygon"]
