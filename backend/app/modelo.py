"""
Modelo matemático: dose ótima de nitrogênio (N) para o milho.

Variável de decisão
    N  -> dose de nitrogênio aplicada (kg de N por hectare)

Função de produção (curva de resposta, ajustada em experimentos de campo)
    y(N) = a + b·N − c·N²            [kg de grãos / ha]
    (c = 0 reduz o modelo ao caso linear)

Função objetivo (lucro marginal da adubação por hectare)
    L(N) = Pm · y(N) − Pn · N − CF   [R$ / ha]
      Pm = preço do milho (R$/kg de grão)
      Pn = custo do N (R$/kg de N) = preço da ureia (R$/kg) / teor de N da ureia
      CF = demais custos fixos por hectare (não afetam a dose ótima)

Domínio
    N ∈ [N_min, N_max], com N_max ≤ maior dose testada no experimento
    (fora dessa faixa a curva é extrapolação e não tem validade agronômica).

Método (Teorema de Weierstrass + testes da 1ª e 2ª derivadas)
    1. L é contínua num intervalo fechado → existe máximo global.
    2. Pontos críticos: L'(N) = 0 no interior do intervalo.
    3. Classificação: sinal de L''(N) (2ª derivada) e troca de sinal de L'(N) (1ª derivada).
    4. Candidatos = pontos críticos ∪ {N_min, N_max}; o maior L(N) é o ótimo global.

Todo o cálculo simbólico é feito com SymPy.
"""
from __future__ import annotations

from dataclasses import dataclass, field, asdict
from typing import Any

import sympy as sp

# Símbolos usados em todo o módulo
N = sp.Symbol("N", real=True)
a_s, b_s, c_s = sp.symbols("a b c", real=True)
Pm_s, Pn_s, CF_s = sp.symbols("P_m P_n CF", positive=True)

SACA_KG = 60.0       # 1 saca de milho = 60 kg
TONELADA_KG = 1000.0
EPS_REL = 1e-9       # tolerância numérica


class ErroModelo(ValueError):
    """Erro de entrada ou de modelagem (vira HTTP 422 na API)."""


def _br(v: float, casas: int = 1) -> str:
    """Formata número no padrão brasileiro: 4000.5 → '4.000,5'."""
    return f"{v:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")


# ---------------------------------------------------------------------------
# Estruturas de dados
# ---------------------------------------------------------------------------
@dataclass
class Curva:
    a: float
    b: float
    c: float  # coeficiente do termo −c·N²; c > 0 → curva côncava

    def expr(self) -> sp.Expr:
        return sp.Float(self.a) + sp.Float(self.b) * N - sp.Float(self.c) * N**2


@dataclass
class Precos:
    preco_milho_saca: float           # R$ por saca de 60 kg
    preco_ureia_tonelada: float       # R$ por tonelada de ureia
    teor_n_ureia: float = 0.45        # ureia tem 45% de N

    @property
    def pm(self) -> float:            # R$/kg de grão
        return self.preco_milho_saca / SACA_KG

    @property
    def pn(self) -> float:            # R$/kg de N
        return self.preco_ureia_tonelada / TONELADA_KG / self.teor_n_ureia

    @property
    def relacao_preco(self) -> float:  # kg de grão que pagam 1 kg de N
        return self.pn / self.pm


@dataclass
class Candidato:
    dose: float
    tipo: str                 # "fronteira" | "crítico"
    lucro: float
    produtividade: float
    segunda_derivada: float | None = None
    classificacao: str | None = None


@dataclass
class ResultadoOtimizacao:
    dose_otima: float
    lucro_otimo: float
    produtividade_otima: float
    tipo_otimo: str                     # "interior" | "fronteira"
    candidatos: list[Candidato]
    concavidade: str                    # "côncava" | "convexa" | "linear"
    latex: dict[str, str]
    teste_primeira_derivada: dict[str, Any] | None
    dose_met: float | None              # máxima eficiência técnica (máx. de y)
    produtividade_met: float | None
    dose_mee_irrestrita: float | None   # ponto crítico de L sem restrição de domínio
    faixa_tolerancia: tuple[float, float] | None
    avisos: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["faixa_tolerancia"] = list(self.faixa_tolerancia) if self.faixa_tolerancia else None
        return d


# ---------------------------------------------------------------------------
# Ajuste da curva a partir de dados de campo (mínimos quadrados com SymPy)
# ---------------------------------------------------------------------------
def ajustar_curva(pontos: list[tuple[float, float]], grau: int = 2) -> dict[str, Any]:
    """
    Ajusta y = β0 + β1·N (+ β2·N²) por mínimos quadrados resolvendo as
    equações normais (XᵀX)β = Xᵀy com SymPy. Retorna a Curva e o R².
    """
    if grau not in (1, 2):
        raise ErroModelo("O grau do ajuste deve ser 1 (linear) ou 2 (quadrático).")
    if len(pontos) < grau + 1:
        raise ErroModelo(f"São necessários pelo menos {grau + 1} pontos para ajuste de grau {grau}.")
    doses_distintas = {round(x, 9) for x, _ in pontos}
    if len(doses_distintas) < grau + 1:
        raise ErroModelo(f"São necessárias pelo menos {grau + 1} doses diferentes para ajuste de grau {grau}.")
    for x, y in pontos:
        if x < 0 or y < 0:
            raise ErroModelo("Doses e produtividades não podem ser negativas.")

    X = sp.Matrix([[sp.Float(x) ** k for k in range(grau + 1)] for x, _ in pontos])
    Y = sp.Matrix([sp.Float(y) for _, y in pontos])
    beta = (X.T * X).solve(X.T * Y)
    coefs = [float(v) for v in beta]

    y_med = sum(y for _, y in pontos) / len(pontos)
    sq_tot = sum((y - y_med) ** 2 for _, y in pontos)
    pred = [sum(coefs[k] * x**k for k in range(grau + 1)) for x, _ in pontos]
    sq_res = sum((y - p) ** 2 for (_, y), p in zip(pontos, pred))
    r2 = 1.0 - sq_res / sq_tot if sq_tot > 0 else 1.0

    curva = Curva(a=coefs[0], b=coefs[1], c=-(coefs[2]) if grau == 2 else 0.0)
    avisos = []
    if len(doses_distintas) == grau + 1:
        avisos.append(
            "Número de doses distintas igual ao número de parâmetros: o ajuste passa exatamente "
            "pelos pontos (R² = 1) e não há graus de liberdade para avaliar o erro."
        )
    return {
        "curva": curva,
        "r2": r2,
        "residuos": [y - p for (_, y), p in zip(pontos, pred)],
        "dose_max_dados": max(x for x, _ in pontos),
        "dose_min_dados": min(x for x, _ in pontos),
        "avisos": avisos,
    }


# ---------------------------------------------------------------------------
# Otimização
# ---------------------------------------------------------------------------
def funcao_lucro(curva: Curva, precos: Precos, custo_fixo: float = 0.0) -> sp.Expr:
    return sp.Float(precos.pm) * curva.expr() - sp.Float(precos.pn) * N - sp.Float(custo_fixo)


def _validar(curva: Curva, precos: Precos, dose_min: float, dose_max: float) -> None:
    if precos.preco_milho_saca <= 0:
        raise ErroModelo("O preço do milho deve ser maior que zero.")
    if precos.preco_ureia_tonelada <= 0:
        raise ErroModelo("O preço da ureia deve ser maior que zero.")
    if not (0 < precos.teor_n_ureia <= 1):
        raise ErroModelo("O teor de N da ureia deve estar entre 0 e 1 (ex.: 0,45).")
    if dose_min < 0:
        raise ErroModelo("A dose mínima não pode ser negativa.")
    if dose_max <= dose_min:
        raise ErroModelo("A dose máxima deve ser maior que a dose mínima.")
    for nome, v in (("a", curva.a), ("b", curva.b), ("c", curva.c)):
        if v != v or v in (float("inf"), float("-inf")):
            raise ErroModelo(f"Coeficiente {nome} inválido.")
    if curva.a < 0:
        raise ErroModelo(
            f"A produção sem adubo (a = {curva.a:g}) não pode ser negativa: não existe colheita abaixo de zero."
        )
    dose, prod = producao_minima(curva, dose_min, dose_max)
    if prod < 0:
        raise ErroModelo(
            f"A curva prevê produção negativa ({_br(prod)} kg/ha) na dose de {_br(dose)} kg/ha. "
            "Confira os coeficientes ou reduza a dose máxima do domínio."
        )


def producao_minima(curva: Curva, dose_min: float, dose_max: float) -> tuple[float, float]:
    """
    Menor produtividade y(N) no domínio. Os candidatos são as duas pontas e,
    se a parábola for convexa (c < 0), o vértice N = b/(2c) quando cai dentro do intervalo.
    """
    def y(n: float) -> float:
        return curva.a + curva.b * n - curva.c * n**2

    candidatos = [dose_min, dose_max]
    if curva.c < -EPS_REL:
        vertice = curva.b / (2 * curva.c)
        if dose_min < vertice < dose_max:
            candidatos.append(vertice)
    pior = min(candidatos, key=y)
    return pior, y(pior)


def otimizar(
    curva: Curva,
    precos: Precos,
    dose_min: float,
    dose_max: float,
    custo_fixo: float = 0.0,
    tolerancia_pct: float = 1.0,
) -> ResultadoOtimizacao:
    """Encontra a dose N* ∈ [dose_min, dose_max] que maximiza o lucro L(N)."""
    _validar(curva, precos, dose_min, dose_max)
    avisos: list[str] = []
    if curva.b < 0:
        avisos.append(
            f"O coeficiente b é negativo ({curva.b:g}): pela curva, o primeiro kg de adubo reduz a colheita. "
            "Isso raramente tem sentido agronômico; confira os coeficientes ou os dados de campo."
        )

    y = curva.expr()
    L = funcao_lucro(curva, precos, custo_fixo)
    dL = sp.diff(L, N)
    d2L = sp.diff(L, N, 2)
    d2L_val = float(d2L)  # constante para o modelo quadrático

    if abs(curva.c) < EPS_REL:
        concavidade = "linear"
    elif d2L_val < 0:
        concavidade = "côncava"
    else:
        concavidade = "convexa"

    intervalo = sp.Interval(dose_min, dose_max)
    sol = sp.solveset(sp.Eq(dL, 0), N, domain=sp.S.Reals)

    # Ponto crítico sem restrição de domínio (MEE irrestrita)
    dose_mee_irrestrita = None
    criticos: list[float] = []
    if isinstance(sol, sp.FiniteSet):
        for s in sol:
            v = float(s)
            dose_mee_irrestrita = v
            if dose_min < v < dose_max:
                criticos.append(v)
    elif sol == sp.S.Reals:
        avisos.append("L'(N) ≡ 0: o lucro não depende da dose; qualquer dose do intervalo é ótima.")

    lam_L = sp.lambdify(N, L, "math")
    lam_y = sp.lambdify(N, y, "math")
    lam_dL = sp.lambdify(N, dL, "math")

    candidatos: list[Candidato] = [
        Candidato(dose=dose_min, tipo="fronteira", lucro=lam_L(dose_min), produtividade=lam_y(dose_min)),
        Candidato(dose=dose_max, tipo="fronteira", lucro=lam_L(dose_max), produtividade=lam_y(dose_max)),
    ]
    for v in criticos:
        if d2L_val < 0:
            cls = "máximo local (L'' < 0)"
        elif d2L_val > 0:
            cls = "mínimo local (L'' > 0)"
        else:
            cls = "inconclusivo pelo teste da 2ª derivada"
        candidatos.append(
            Candidato(dose=v, tipo="crítico", lucro=lam_L(v), produtividade=lam_y(v),
                      segunda_derivada=d2L_val, classificacao=cls)
        )

    # Teste da 1ª derivada (troca de sinal de L' em torno do ponto crítico)
    teste_1a = None
    if criticos:
        v = criticos[0]
        h = max((dose_max - dose_min) * 1e-3, 1e-6)
        esq, dir_ = lam_dL(v - h), lam_dL(v + h)
        if esq > 0 > dir_:
            conclusao = "L' muda de + para −: máximo local"
        elif esq < 0 < dir_:
            conclusao = "L' muda de − para +: mínimo local"
        else:
            conclusao = "L' não muda de sinal: não é extremo"
        teste_1a = {"ponto": v, "h": h, "dL_esquerda": esq, "dL_direita": dir_, "conclusao": conclusao}
    else:
        # sem ponto crítico interior: L é monótona no intervalo
        meio = (dose_min + dose_max) / 2
        sinal = lam_dL(meio)
        teste_1a = {
            "ponto": None,
            "dL_meio_intervalo": sinal,
            "conclusao": ("L'(N) > 0 em todo o intervalo: lucro crescente, ótimo na fronteira superior"
                          if sinal > 0 else
                          "L'(N) < 0 em todo o intervalo: lucro decrescente, ótimo na fronteira inferior"
                          if sinal < 0 else "L'(N) = 0"),
        }

    melhor = max(candidatos, key=lambda cand: (cand.lucro, -cand.dose))
    tipo_otimo = "interior" if melhor.tipo == "crítico" else "fronteira"

    # Máxima eficiência técnica (máximo da produtividade, ignora preços)
    dose_met = prod_met = None
    if curva.c > EPS_REL:
        dose_met = curva.b / (2 * curva.c)
        prod_met = lam_y(dose_met)
        if dose_met > dose_max:
            avisos.append(
                f"A dose de máxima produtividade ({dose_met:.1f} kg/ha) está acima da maior dose "
                "do domínio: seria extrapolação da curva."
            )

    if concavidade == "convexa":
        avisos.append(
            "A curva ajustada é convexa (c < 0): o ponto crítico é um MÍNIMO de lucro e o ótimo "
            "está necessariamente numa fronteira. Isso indica que o experimento não atingiu a "
            "região de retornos decrescentes — a dose ótima real pode ser maior que a testada."
        )
    if concavidade == "linear":
        avisos.append(
            "Resposta linear: L''(N) = 0, o teste da 2ª derivada não se aplica e não há ponto "
            "crítico. O ótimo é determinado pelo sinal de L'(N) e fica numa fronteira do domínio."
        )
    if tipo_otimo == "fronteira" and dose_mee_irrestrita is not None and concavidade == "côncava":
        avisos.append(
            f"O ponto crítico de L ({dose_mee_irrestrita:.1f} kg/ha) está fora do domínio "
            f"[{dose_min:g}, {dose_max:g}]; o ótimo restrito fica na fronteira."
        )
    if melhor.produtividade < 0:
        avisos.append("Produtividade negativa no ótimo: verifique os coeficientes da curva.")

    # Faixa de doses com lucro até `tolerancia_pct`% da receita abaixo do ótimo
    faixa = None
    if concavidade == "côncava":
        delta = abs(precos.pm * melhor.produtividade) * tolerancia_pct / 100.0
        raizes = sp.solveset(sp.Eq(L, sp.Float(melhor.lucro - delta)), N, domain=sp.S.Reals)
        vals = sorted(float(r) for r in raizes) if isinstance(raizes, sp.FiniteSet) else []
        if len(vals) == 2:
            faixa = (max(dose_min, vals[0]), min(dose_max, vals[1]))

    a, b, c = curva.a, curva.b, curva.c
    latex = {
        "y": sp.latex(sp.nsimplify(y, rational=False).evalf(6)),
        "L": sp.latex(sp.expand(L).evalf(6)),
        "dL": sp.latex(sp.expand(dL).evalf(6)),
        "d2L": sp.latex(sp.Float(d2L_val, 6)),
        "L_geral": r"L(N) = P_m\,(a + bN - cN^2) - P_n\,N - CF",
        "dL_geral": r"L'(N) = P_m\,(b - 2cN) - P_n",
        "d2L_geral": r"L''(N) = -2\,c\,P_m",
        "Nstar_geral": r"N^{*} = \dfrac{b - P_n/P_m}{2c}",
        "Nstar_num": (
            rf"N^{{*}} = \dfrac{{{b:.4f} - {precos.relacao_preco:.4f}}}{{2 \cdot {c:.6f}}} = "
            rf"{dose_mee_irrestrita:.2f}\ \text{{kg/ha}}"
            if dose_mee_irrestrita is not None and abs(c) > EPS_REL else ""
        ),
    }

    return ResultadoOtimizacao(
        dose_otima=melhor.dose,
        lucro_otimo=melhor.lucro,
        produtividade_otima=melhor.produtividade,
        tipo_otimo=tipo_otimo,
        candidatos=candidatos,
        concavidade=concavidade,
        latex=latex,
        teste_primeira_derivada=teste_1a,
        dose_met=dose_met,
        produtividade_met=prod_met,
        dose_mee_irrestrita=dose_mee_irrestrita,
        faixa_tolerancia=faixa,
        avisos=avisos,
    )


# ---------------------------------------------------------------------------
# Análise de sensibilidade
# ---------------------------------------------------------------------------
def formula_simbolica() -> dict[str, sp.Expr]:
    """N* em forma fechada e suas derivadas parciais em relação aos preços."""
    L = Pm_s * (a_s + b_s * N - c_s * N**2) - Pn_s * N - CF_s
    nstar = sp.solve(sp.diff(L, N), N)[0]
    return {
        "L": L,
        "Nstar": sp.simplify(nstar),
        "dNstar_dPn": sp.simplify(sp.diff(nstar, Pn_s)),
        "dNstar_dPm": sp.simplify(sp.diff(nstar, Pm_s)),
    }


def sensibilidade(
    curva: Curva,
    precos: Precos,
    dose_min: float,
    dose_max: float,
    custo_fixo: float = 0.0,
    variacoes: tuple[float, ...] = (-30, -20, -10, 0, 10, 20, 30),
) -> dict[str, Any]:
    """
    (1) Derivadas parciais e elasticidades de N* em relação aos preços
        (válidas quando o ótimo é interior e a curva é côncava).
    (2) Tabela de cenários variando o preço da ureia e do milho (recalcula o ótimo
        restrito ao domínio, captando quando a solução "bate" na fronteira).
    """
    f = formula_simbolica()
    subs = {a_s: curva.a, b_s: curva.b, c_s: curva.c, Pm_s: precos.pm, Pn_s: precos.pn}
    derivadas = None
    if curva.c > EPS_REL:
        nstar = float(f["Nstar"].subs(subs))
        dpn = float(f["dNstar_dPn"].subs(subs))
        dpm = float(f["dNstar_dPm"].subs(subs))
        derivadas = {
            "Nstar": nstar,
            "dNstar_dPn": dpn,                       # kg/ha de N por R$/kg de N
            "dNstar_dPm": dpm,                       # kg/ha de N por R$/kg de grão
            "elasticidade_Pn": dpn * precos.pn / nstar if nstar else None,
            "elasticidade_Pm": dpm * precos.pm / nstar if nstar else None,
            "latex": {
                "Nstar": sp.latex(f["Nstar"]),
                "dNstar_dPn": sp.latex(f["dNstar_dPn"]),
                "dNstar_dPm": sp.latex(f["dNstar_dPm"]),
            },
        }

    tabela = []
    for var in variacoes:
        for alvo in ("ureia", "milho"):
            if var == 0 and alvo == "milho":
                continue
            p = Precos(
                preco_milho_saca=precos.preco_milho_saca * (1 + var / 100) if alvo == "milho" else precos.preco_milho_saca,
                preco_ureia_tonelada=precos.preco_ureia_tonelada * (1 + var / 100) if alvo == "ureia" else precos.preco_ureia_tonelada,
                teor_n_ureia=precos.teor_n_ureia,
            )
            r = otimizar(curva, p, dose_min, dose_max, custo_fixo)
            tabela.append({
                "alvo": "base" if var == 0 else alvo,
                "variacao_pct": var,
                "preco_milho_saca": p.preco_milho_saca,
                "preco_ureia_tonelada": p.preco_ureia_tonelada,
                "relacao_preco": p.relacao_preco,
                "dose_otima": r.dose_otima,
                "lucro_otimo": r.lucro_otimo,
                "tipo_otimo": r.tipo_otimo,
            })
    return {"derivadas": derivadas, "cenarios": tabela}


# ---------------------------------------------------------------------------
# Pós-processamento para o produtor (unidades práticas)
# ---------------------------------------------------------------------------
def resumo_pratico(
    curva: Curva,
    precos: Precos,
    res: ResultadoOtimizacao,
    area_ha: float,
    dose_referencia: float | None,
    custo_fixo: float = 0.0,
) -> dict[str, Any]:
    lam_L = sp.lambdify(N, funcao_lucro(curva, precos, custo_fixo), "math")
    ureia_kg_ha = res.dose_otima / precos.teor_n_ureia
    out: dict[str, Any] = {
        "ureia_kg_ha": ureia_kg_ha,
        "sacos_ureia_50kg_ha": ureia_kg_ha / 50.0,
        "ureia_total_kg": ureia_kg_ha * area_ha,
        "sacos_ureia_total": ureia_kg_ha * area_ha / 50.0,
        "custo_n_ha": precos.pn * res.dose_otima,
        "custo_n_total": precos.pn * res.dose_otima * area_ha,
        "receita_ha": precos.pm * res.produtividade_otima,
        "sacas_milho_ha": res.produtividade_otima / SACA_KG,
        "lucro_total": res.lucro_otimo * area_ha,
        "relacao_preco": precos.relacao_preco,
        "pm": precos.pm,
        "pn": precos.pn,
    }
    lucro_zero = lam_L(0.0)
    out["ganho_vs_sem_adubo_ha"] = res.lucro_otimo - lucro_zero
    out["ganho_vs_sem_adubo_total"] = (res.lucro_otimo - lucro_zero) * area_ha
    if dose_referencia is not None:
        lr = lam_L(dose_referencia)
        out["dose_referencia"] = dose_referencia
        out["lucro_referencia_ha"] = lr
        out["ganho_vs_referencia_ha"] = res.lucro_otimo - lr
        out["ganho_vs_referencia_total"] = (res.lucro_otimo - lr) * area_ha
    return out


def curva_para_grafico(
    curva: Curva, precos: Precos, dose_min: float, dose_max: float, custo_fixo: float = 0.0, n: int = 81
) -> list[dict[str, float]]:
    lam_L = sp.lambdify(N, funcao_lucro(curva, precos, custo_fixo), "math")
    lam_y = sp.lambdify(N, curva.expr(), "math")
    pts = []
    for i in range(n):
        x = dose_min + (dose_max - dose_min) * i / (n - 1)
        pts.append({"dose": x, "produtividade": lam_y(x), "lucro": lam_L(x)})
    return pts
