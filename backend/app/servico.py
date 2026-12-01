"""Orquestra: entrada validada → ajuste (se houver) → otimização → sensibilidade → resumo."""
from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from . import modelo as m
from .schemas import EntradaCenario

log = logging.getLogger("adubo.servico")
REFERENCIAS_PATH = Path(__file__).resolve().parent.parent / "dados" / "referencias.json"


def carregar_referencias() -> list[dict[str, Any]]:
    with open(REFERENCIAS_PATH, encoding="utf-8") as f:
        return json.load(f)


def calcular(entrada: EntradaCenario) -> dict[str, Any]:
    avisos: list[str] = []
    ajuste = None

    if entrada.modelo == "pontos":
        aj = m.ajustar_curva([tuple(p) for p in entrada.pontos], grau=entrada.grau)
        curva = aj["curva"]
        avisos += aj["avisos"]
        if entrada.dose_max > aj["dose_max_dados"] + 1e-9:
            avisos.append(
                f"A dose máxima do domínio ({entrada.dose_max:g}) é maior que a maior dose medida "
                f"({aj['dose_max_dados']:g}): o trecho acima disso é extrapolação."
            )
        ajuste = {
            "a": curva.a, "b": curva.b, "c": curva.c, "r2": aj["r2"], "grau": entrada.grau,
            "residuos": aj["residuos"], "pontos": entrada.pontos,
        }
    else:
        curva = m.Curva(a=entrada.a, b=entrada.b, c=entrada.c)

    precos = m.Precos(entrada.preco_milho_saca, entrada.preco_ureia_tonelada, entrada.teor_n_ureia)
    res = m.otimizar(curva, precos, entrada.dose_min, entrada.dose_max, entrada.custo_fixo_ha)
    sens = m.sensibilidade(curva, precos, entrada.dose_min, entrada.dose_max, entrada.custo_fixo_ha)
    resumo = m.resumo_pratico(curva, precos, res, entrada.area_ha, entrada.dose_referencia, entrada.custo_fixo_ha)
    grafico = m.curva_para_grafico(curva, precos, entrada.dose_min, entrada.dose_max, entrada.custo_fixo_ha)

    ot = res.to_dict()
    ot["avisos"] = avisos + ot["avisos"]
    log.info(
        "otimizacao nome=%r modelo=%s N*=%.2f L*=%.2f tipo=%s concav=%s",
        entrada.nome, entrada.modelo, res.dose_otima, res.lucro_otimo, res.tipo_otimo, res.concavidade,
    )
    return {
        "curva": {"a": curva.a, "b": curva.b, "c": curva.c},
        "ajuste": ajuste,
        "otimizacao": ot,
        "sensibilidade": sens,
        "resumo": resumo,
        "grafico": grafico,
    }
