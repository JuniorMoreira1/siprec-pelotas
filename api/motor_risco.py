"""Motor de risco por regras: auditável, determinístico e sem IA.

Modelo de inundação "banheira" sobre o MDT 50 cm (2015): um domicílio é atingido quando a
cota do terreno fica abaixo do nível do canal informado no cenário e ele não está protegido
pelo dique (ou o dique falha).

Chuva local (mm em até 3 dias): os arroios, sangas e canais da cidade sobem. A subida estimada
é linear a partir de 60 mm (1 m a cada 100 mm, até 2 m) e atinge as casas a até 150 m de um
arroio cuja altura acima dele é menor que a subida. Parâmetros preliminares, a calibrar com a
Defesa Civil. Em 2024 a maior chuva de 3 dias em Pelotas foi de ~130 mm (27 a 29/04).
A IA nunca altera o resultado deste módulo.
"""
from __future__ import annotations

import re

from dataclasses import dataclass

import numpy as np
import pandas as pd

MARGEM_ATENCAO_M = 0.5   # até 50 cm acima do nível ainda é "atenção"
LAMINA_CRITICA_M = 0.5   # mais de 50 cm de água estimada é "crítico"
MORADORES_POR_DOMICILIO = 2.6  # estimativa (média aproximada para Pelotas); ajustável
TAXA_ABRIGO_PUBLICO = 0.34      # 2024: ~683 em abrigos de ~2.000 fora de casa (12-13/05)

TIPOS_HISTORICO_LOCAL = {"retorno_esgoto", "banhado", "drenagem"}

CHUVA_INICIO_MM = 60      # abaixo disso os arroios não transbordam
CHUVA_MM_POR_METRO = 100  # cada 100 mm a mais sobe ~1 m o arroio
SUBIDA_MAX_M = 2.0
ARROIO_RAIO_M = 150
CHUVA_DRENAGEM_MM = 50    # a partir daqui voltam os problemas de drenagem/esgoto registrados em 2024


def _romanos(nome: str) -> str:
    """'Parque Urbano Iii' -> 'Parque Urbano III'."""
    return re.sub(r"\b(I{1,3}|Iv|Vi{0,3}|Ix|Xi{0,3})\b", lambda m: m.group(0).upper(), nome, flags=re.I) if nome else nome


def subida_arroio(chuva_mm: float) -> float:
    return float(np.clip((chuva_mm - CHUVA_INICIO_MM) / CHUVA_MM_POR_METRO, 0, SUBIDA_MAX_M))

TEXTO_TIPO_2024 = {
    "avanco_agua": "avanço da lagoa/canal",
    "retorno_esgoto": "retorno de esgoto pela tubulação",
    "banhado": "água pelo banhado atrás das casas",
    "drenagem": "chuva e drenagem insuficiente",
    "relato_morador": "relato de morador com fotos",
    "mapeamento": "mapeamento de campo",
}


@dataclass(frozen=True)
class Cenario:
    nivel_m: float = 3.13      # nível do Canal São Gonçalo (pico de maio/2024)
    dique_falha: bool = False
    chuva_mm: float = 0.0      # chuva em Pelotas em até 3 dias

    def descricao(self) -> str:
        d = "com falha no dique" if self.dique_falha else "com o dique funcionando"
        if self.nivel_m < 0.5:
            txt = "Sem cheia do canal"
        else:
            txt = f"Canal São Gonçalo a {self.nivel_m:.2f} m, {d}".replace(".", ",")
        if self.chuva_mm > 0:
            txt += f", e {self.chuva_mm:.0f} mm de chuva em Pelotas"
        return txt


def _protegido(dentro_dique, cenario: Cenario):
    return (dentro_dique == True) & (not cenario.dique_falha)  # noqa: E712


# O Canal São Gonçalo e as lagoas já entram pelo modelo do canal (régua): não somar de novo como arroio de chuva.
CORPOS_DO_CANAL = re.compile(r"gon[çc]alo|lagoa|laguna", re.I)


def _m(x: float, casas: int = 2) -> str:
    """Número em metros no formato brasileiro (vírgula)."""
    return f"{x:.{casas}f}".replace(".", ",") + " m"


def avaliar(dom: dict, cenario: Cenario) -> dict:
    """Classifica um domicílio. Retorna nível, motivos (texto) e métricas."""
    cota = dom.get("cota")
    dentro = dom.get("dentro_dique")
    tipo = dom.get("tipo_2024")
    motivos: list[str] = []
    lamina = None
    agua_entra = False  # a água chega ao terreno (sem proteção do dique)

    if cota is None or (isinstance(cota, float) and np.isnan(cota)):
        nivel = "SEM_DADO"
        motivos.append("O endereço fica fora da área coberta pelo modelo de terreno (zona rural).")
    else:
        lamina = round(cenario.nivel_m - cota, 2)
        protegido = dentro is True and not cenario.dique_falha
        if lamina > 0 and not protegido:
            agua_entra = True
            nivel = "CRITICO" if lamina >= LAMINA_CRITICA_M else "ATENCAO"
            motivos.append(
                f"O terreno está a {_m(cota)}, abaixo do nível previsto do canal ({_m(cenario.nivel_m)}): "
                f"a água pode chegar a cerca de {_m(lamina)} dentro do terreno."
            )
            if dentro is True:
                motivos.append("A área fica dentro do dique, e o cenário considera falha no dique.")
        elif lamina > 0 and protegido:
            nivel = "ATENCAO"
            motivos.append(
                f"O terreno está a {_m(cota)}, abaixo do nível previsto do canal, mas protegido pelo dique. "
                f"Se o dique falhar, a água pode chegar a cerca de {_m(lamina)}."
            )
        elif lamina > -MARGEM_ATENCAO_M:
            nivel = "ATENCAO"
            motivos.append(
                f"O terreno está a {_m(cota)}, só {_m(cota - cenario.nivel_m)} ACIMA do nível previsto do canal "
                f"({_m(cenario.nivel_m)}): a água chega perto, mas não deve entrar na casa."
            )
        else:
            nivel = "BAIXO"
            if cenario.nivel_m >= 0.5:
                motivos.append(f"O terreno está a {_m(cota)}, acima do nível previsto do canal ({_m(cenario.nivel_m)}).")
            else:
                motivos.append(f"Sem cheia do canal neste cenário (terreno a {_m(cota)}).")

    # Chuva local: subida dos arroios
    sub = subida_arroio(cenario.chuva_mm)
    alt = dom.get("altura_arroio_m")
    dist = dom.get("arroio_dist_m")
    nome_curso = dom.get("arroio_nome") or ""
    if (
        sub > 0
        and alt is not None
        and not (isinstance(alt, float) and np.isnan(alt))
        and dist is not None
        and dist <= ARROIO_RAIO_M
        and not CORPOS_DO_CANAL.search(nome_curso)
    ):
        lam_a = round(sub - alt, 2)
        nome = dom.get("arroio_nome") or "um arroio"
        if lam_a > 0:
            agua_entra = True
            n_a = "CRITICO" if lam_a >= LAMINA_CRITICA_M else "ATENCAO"
            motivos.append(
                f"Com {cenario.chuva_mm:.0f} mm de chuva, o {nome} ({dist} m daqui) pode subir cerca de {_m(sub, 1)}. "
                + (f"A casa está só {_m(alt)} acima dele" if alt > 0 else "A casa está no nível dele ou abaixo")
                + f": a água pode chegar a cerca de {_m(lam_a)} no terreno."
            )
            if nivel in ("BAIXO", "SEM_DADO") or (nivel == "ATENCAO" and n_a == "CRITICO"):
                nivel = n_a
            lamina = max(lamina or 0, lam_a)
        elif lam_a > -MARGEM_ATENCAO_M:
            motivos.append(f"Com {cenario.chuva_mm:.0f} mm de chuva, o {nome} ({dist} m daqui) pode chegar perto da casa.")
            if nivel == "BAIXO":
                nivel = "ATENCAO"
    if tipo in TIPOS_HISTORICO_LOCAL and cenario.chuva_mm >= CHUVA_DRENAGEM_MM and nivel == "BAIXO":
        nivel = "ATENCAO"
        motivos.append(f"Com {cenario.chuva_mm:.0f} mm de chuva, o problema de 2024 ({TEXTO_TIPO_2024[tipo]}) pode se repetir.")

    if tipo:
        motivos.append(f"Em 2024 a área foi atingida por {TEXTO_TIPO_2024.get(tipo, tipo)}.")
        if tipo in TIPOS_HISTORICO_LOCAL and nivel == "BAIXO" and cenario.nivel_m >= 2.0:
            nivel = "ATENCAO"
            motivos.append("Esse tipo de alagamento acontece mesmo sem a água chegar pela rua.")
        if tipo == "avanco_agua" and nivel in ("BAIXO", "ATENCAO") and cenario.nivel_m >= 3.0:
            nivel = "CRITICO" if nivel == "ATENCAO" else "ATENCAO"
    if dom.get("risco_0705") == "Evacuação Imediata":
        motivos.append("Está na área de evacuação imediata do mapa de risco de 07/05/2024.")
        # Precaução: área que já precisou ser evacuada em 2024 + água entrando no terreno = sair de casa.
        if agua_entra and nivel == "ATENCAO":
            nivel = "CRITICO"
            motivos.append("Como a água chega ao terreno numa área que já precisou ser evacuada em 2024, a orientação é sair de casa.")
    if (dom.get("precisao") or 1) >= 3:
        motivos.append("A coordenada do IBGE para este endereço é aproximada (face de quadra ou setor).")

    return {"nivel_alerta": nivel, "motivos": motivos, "lamina_estimada_m": lamina}


def lamina_canal(df: pd.DataFrame, cenario: Cenario) -> pd.Series:
    protegido = (df["dentro_dique"] == True) & (not cenario.dique_falha)  # noqa: E712
    lam = cenario.nivel_m - df["cota"]
    return lam.where((lam > 0) & ~protegido)


def lamina_arroio(df: pd.DataFrame, cenario: Cenario) -> pd.Series:
    sub = subida_arroio(cenario.chuva_mm)
    if sub <= 0 or "altura_arroio_m" not in df:
        return pd.Series(np.nan, index=df.index)
    lam = sub - df["altura_arroio_m"].astype(float)
    do_canal = df["arroio_nome"].fillna("").str.contains(CORPOS_DO_CANAL)
    return lam.where((lam > 0) & (df["arroio_dist_m"] <= ARROIO_RAIO_M) & ~do_canal)


def laminas(df: pd.DataFrame, cenario: Cenario) -> pd.DataFrame:
    return pd.DataFrame({"canal": lamina_canal(df, cenario), "arroio": lamina_arroio(df, cenario)})


def atingidos(df: pd.DataFrame, cenario: Cenario) -> pd.Series:
    """Máscara vetorizada dos domicílios atingidos pela água (canal ou arroios) no cenário."""
    lam = laminas(df, cenario)
    return lam.notna().any(axis=1)


CAPACIDADE_POR_VAGA = 0.5   # pernoite: metade das vagas escolares (sala de aula vira dormitório)
CAPACIDADE_PADRAO = 150     # escola sem número de vagas no cadastro


def capacidade(e: dict) -> int:
    return int(e["vagas"] * CAPACIDADE_POR_VAGA) if e.get("vagas") else CAPACIDADE_PADRAO


def alocar_abrigos(
    mascara: np.ndarray, viz_idx: np.ndarray, viz_dist: np.ndarray, abrigos: list[dict]
) -> tuple[np.ndarray, np.ndarray]:
    """Distribui os domicílios atingidos entre abrigos seguros respeitando a capacidade.

    Guloso por distância: quem está mais perto de um abrigo é atendido primeiro; quando o
    abrigo lota, o domicílio vai para o próximo abrigo seguro com vaga (até 10 opções).
    Retorna (índice do abrigo, distância em metros) por domicílio; -1 fora do cenário.
    """
    pessoas = MORADORES_POR_DOMICILIO * TAXA_ABRIGO_PUBLICO
    livre = np.array([capacidade(a) for a in abrigos], dtype=float)
    destino = np.full(len(mascara), -1, dtype=int)
    dist = np.zeros(len(mascara), dtype=float)
    idx = np.where(mascara)[0]
    for i in idx[np.argsort(viz_dist[idx, 0])]:
        for j in range(viz_idx.shape[1]):
            s = viz_idx[i, j]
            if livre[s] >= pessoas:
                livre[s] -= pessoas
                destino[i], dist[i] = s, viz_dist[i, j]
                break
        else:  # todos os 10 abrigos mais próximos lotados: fica no mais próximo (superlotação)
            destino[i], dist[i] = viz_idx[i, 0], viz_dist[i, 0]
    return destino, dist


def situacao(
    df: pd.DataFrame,
    equipamentos: list[dict],
    cenario: Cenario,
    abrigos: list[dict] | None = None,
    destino: np.ndarray | None = None,
) -> dict:
    """Painel da Sala de Situação para um cenário."""
    lam = laminas(df, cenario)
    m = lam.notna().any(axis=1)
    lamina = lam.max(axis=1)
    criticos = int((lamina >= LAMINA_CRITICA_M).sum())
    a, c = lam["arroio"].notna(), lam["canal"].notna()
    por_arroio = int(a.sum())
    por_canal = int(c.sum())
    so_canal, so_arroio, pelos_dois = int((c & ~a).sum()), int((a & ~c).sum()), int((a & c).sum())
    dependem_dique = int(((df["cota"] < cenario.nivel_m) & (df["dentro_dique"] == True)).fillna(False).sum())  # noqa: E712
    total = int(m.sum())

    por_micro = (
        df[m]
        .groupby(["micro", "micro_nome"], dropna=False)
        .agg(domicilios=("lat", "size"), lat=("lat", "mean"), lon=("lon", "mean"))
        .sort_values("domicilios", ascending=False)
    )
    micro_lista = [
        {
            "codigo": "—" if pd.isna(c) else c,
            "nome": "Sem microrregião" if pd.isna(n) or not n else _romanos(n),
            "domicilios": int(r.domicilios),
            "lat": round(float(r.lat), 5),
            "lon": round(float(r.lon), 5),
        }
        for (c, n), r in por_micro.iterrows()
    ]

    eq_atingidos = []
    for e in equipamentos:
        cota = e.get("cota_terreno")
        if cota is None:
            continue
        protegido = e.get("dentro_dique") is True and not cenario.dique_falha
        lam_c = cenario.nivel_m - cota if (cota < cenario.nivel_m and not protegido) else 0
        alt, dist = e.get("altura_arroio_m"), e.get("arroio_dist_m")
        sub = subida_arroio(cenario.chuva_mm)
        lam_a = sub - alt if (alt is not None and dist is not None and dist <= ARROIO_RAIO_M and sub > alt) else 0
        if max(lam_c, lam_a) > 0:
            eq_atingidos.append(
                {**e, "lamina_estimada_m": round(max(lam_c, lam_a), 2), "causa": "arroio" if lam_a > lam_c else "canal"}
            )

    # Demanda por abrigo: alocação com capacidade (ou mais próximo, se não houver alocação).
    if abrigos is not None and destino is not None:
        ids = np.array([a["id"] for a in abrigos])
        sel = destino[m.to_numpy()]
        demanda = pd.Series(ids[sel[sel >= 0]]).value_counts()
    else:
        demanda = df[m].groupby("abrigo_id").size()
    eq_por_id = {e["id"]: e for e in equipamentos}
    lista_abrigos = []
    for aid, n in demanda.sort_values(ascending=False).items():
        e = eq_por_id.get(aid, {})
        pessoas = n * MORADORES_POR_DOMICILIO * TAXA_ABRIGO_PUBLICO
        cap = capacidade(e) if e else None
        lista_abrigos.append(
            {
                "id": aid,
                "nome": e.get("nome"),
                "tipo": e.get("tipo"),
                "endereco": e.get("endereco"),
                "lat": e.get("lat"),
                "lon": e.get("lon"),
                "domicilios": int(n),
                "pessoas_estimadas": int(round(pessoas)),
                "capacidade_estimada": cap,
                "vagas_escolares": e.get("vagas"),
                "ocupacao": round(pessoas / cap, 2) if cap else None,
            }
        )
    abrigos = lista_abrigos
    deficit = int(sum(max(0, a["pessoas_estimadas"] - (a["capacidade_estimada"] or 0)) for a in abrigos))
    superlotados = sum(1 for a in abrigos if (a["ocupacao"] or 0) > 1)

    return {
        "cenario": {
            "nivel_m": cenario.nivel_m,
            "dique_falha": cenario.dique_falha,
            "chuva_mm": cenario.chuva_mm,
            "descricao": cenario.descricao(),
        },
        "domicilios_atingidos": total,
        "atingidos_pelo_canal": por_canal,
        "atingidos_pelos_arroios": por_arroio,
        "atingidos_so_canal": so_canal,
        "atingidos_so_arroios": so_arroio,
        "atingidos_pelos_dois": pelos_dois,
        "subida_arroios_m": round(subida_arroio(cenario.chuva_mm), 2),
        "domicilios_criticos": criticos,
        "pessoas_estimadas": int(round(total * MORADORES_POR_DOMICILIO)),
        "pessoas_em_abrigo_publico": int(round(total * MORADORES_POR_DOMICILIO * TAXA_ABRIGO_PUBLICO)),
        "domicilios_que_dependem_do_dique": dependem_dique if not cenario.dique_falha else 0,
        "por_microrregiao": micro_lista,
        "equipamentos_atingidos": eq_atingidos,
        "abrigos": abrigos,
        "abrigos_superlotados": superlotados,
        "pessoas_sem_vaga": deficit,
        "premissas": {
            "moradores_por_domicilio": MORADORES_POR_DOMICILIO,
            "taxa_abrigo_publico": TAXA_ABRIGO_PUBLICO,
            "capacidade_por_vaga_escolar": CAPACIDADE_POR_VAGA,
            "capacidade_padrao_sem_cadastro": CAPACIDADE_PADRAO,
            "alocacao": "Gulosa por distância com limite de capacidade (10 abrigos seguros mais próximos).",
            "modelo": "Banheira sobre MDT 50 cm (2015): cota do terreno < nível do canal, respeitando o dique.",
            "modelo_chuva": "Arroios sobem 1 m a cada 100 mm acima de 60 mm (máx. 2 m); atinge casas a até 150 m e abaixo dessa subida. Parâmetros a calibrar com a Defesa Civil.",
        },
    }
