"""Testes do modelo matemático (SymPy)."""
import math

import pytest

from app import modelo as m

VELOSO = m.Curva(a=7155.3, b=36.479, c=0.1011)       # Veloso et al. (2006)
BRASIL = m.Curva(a=5024.8, b=25.8, c=0.0)            # Brasil et al. (2010), linear
PRECOS = m.Precos(preco_milho_saca=59.87, preco_ureia_tonelada=3000)


def test_reproduz_dose_maxima_produtividade_do_artigo():
    """O artigo reporta máxima produtividade de 10.446 kg/ha com 180 kg/ha de N."""
    r = m.otimizar(VELOSO, PRECOS, 0, 200)
    assert r.dose_met == pytest.approx(180, abs=1)
    assert r.produtividade_met == pytest.approx(10446, abs=1)


def test_dose_otima_bate_com_forma_fechada():
    r = m.otimizar(VELOSO, PRECOS, 0, 200)
    esperado = (VELOSO.b - PRECOS.pn / PRECOS.pm) / (2 * VELOSO.c)
    assert r.dose_otima == pytest.approx(esperado, rel=1e-9)
    assert r.tipo_otimo == "interior"
    assert r.concavidade == "côncava"


def test_otimo_economico_menor_que_otimo_tecnico():
    r = m.otimizar(VELOSO, PRECOS, 0, 200)
    assert r.dose_otima < r.dose_met


def test_segunda_derivada_negativa_e_teste_primeira_derivada():
    r = m.otimizar(VELOSO, PRECOS, 0, 200)
    critico = [c for c in r.candidatos if c.tipo == "crítico"][0]
    assert critico.segunda_derivada == pytest.approx(-2 * VELOSO.c * PRECOS.pm)
    assert critico.segunda_derivada < 0
    t = r.teste_primeira_derivada
    assert t["dL_esquerda"] > 0 > t["dL_direita"]


def test_maximo_global_vence_fronteiras():
    r = m.otimizar(VELOSO, PRECOS, 0, 200)
    fronteiras = [c.lucro for c in r.candidatos if c.tipo == "fronteira"]
    assert all(r.lucro_otimo >= f for f in fronteiras)


def test_resposta_linear_otimo_na_fronteira_superior():
    r = m.otimizar(BRASIL, PRECOS, 0, 120)
    assert r.concavidade == "linear"
    assert r.tipo_otimo == "fronteira"
    assert r.dose_otima == 120
    assert r.dose_mee_irrestrita is None


def test_resposta_linear_com_adubo_carissimo_otimo_em_zero():
    caro = m.Precos(preco_milho_saca=59.87, preco_ureia_tonelada=50000)  # Pn/Pm > b
    r = m.otimizar(BRASIL, caro, 0, 120)
    assert r.dose_otima == 0


def test_curva_convexa_ponto_critico_e_minimo():
    convexa = m.Curva(a=4208.4, b=-2.26, c=-0.064)
    r = m.otimizar(convexa, PRECOS, 0, 180)
    assert r.concavidade == "convexa"
    critico = [c for c in r.candidatos if c.tipo == "crítico"][0]
    assert "mínimo" in critico.classificacao
    assert r.tipo_otimo == "fronteira"


def test_ponto_critico_fora_do_dominio_vai_para_fronteira():
    r = m.otimizar(VELOSO, PRECOS, 0, 100)   # N* ≈ 147 > 100
    assert r.dose_otima == 100
    assert r.tipo_otimo == "fronteira"


def test_dose_depende_so_da_razao_de_precos():
    r1 = m.otimizar(VELOSO, PRECOS, 0, 200)
    dobro = m.Precos(PRECOS.preco_milho_saca * 2, PRECOS.preco_ureia_tonelada * 2)
    r2 = m.otimizar(VELOSO, dobro, 0, 200)
    assert r1.dose_otima == pytest.approx(r2.dose_otima)


def test_sensibilidade_sinais():
    s = m.sensibilidade(VELOSO, PRECOS, 0, 200)
    d = s["derivadas"]
    assert d["dNstar_dPn"] < 0   # adubo mais caro → menos N
    assert d["dNstar_dPm"] > 0   # milho mais caro → mais N
    assert d["elasticidade_Pn"] == pytest.approx(-d["elasticidade_Pm"])
    doses = [c["dose_otima"] for c in s["cenarios"] if c["alvo"] in ("ureia", "base")]
    assert doses == sorted(doses, reverse=True)


def test_ajuste_recupera_coeficientes_exatos():
    pts = [(x, 7155.3 + 36.479 * x - 0.1011 * x**2) for x in (0, 50, 100, 150, 200)]
    aj = m.ajustar_curva(pts, grau=2)
    assert aj["curva"].a == pytest.approx(7155.3, rel=1e-6)
    assert aj["curva"].b == pytest.approx(36.479, rel=1e-6)
    assert aj["curva"].c == pytest.approx(0.1011, rel=1e-6)
    assert aj["r2"] == pytest.approx(1.0)


def test_ajuste_linear_belterra():
    aj = m.ajustar_curva([(0, 4208.4), (60, 4303.1), (180, 5875.3)], grau=1)
    assert aj["curva"].c == 0
    assert aj["curva"].b > 0
    assert 0 < aj["r2"] < 1


def test_ajuste_com_poucas_doses_falha():
    with pytest.raises(m.ErroModelo):
        m.ajustar_curva([(0, 1), (0, 2), (60, 3)], grau=2)


@pytest.mark.parametrize("kwargs", [
    {"preco_milho_saca": 0, "preco_ureia_tonelada": 3000},
    {"preco_milho_saca": 60, "preco_ureia_tonelada": -1},
    {"preco_milho_saca": 60, "preco_ureia_tonelada": 3000, "teor_n_ureia": 1.5},
])
def test_precos_invalidos(kwargs):
    with pytest.raises(m.ErroModelo):
        m.otimizar(VELOSO, m.Precos(**kwargs), 0, 200)


def test_dominio_invalido():
    with pytest.raises(m.ErroModelo):
        m.otimizar(VELOSO, PRECOS, 100, 50)


def test_producao_sem_adubo_negativa_e_recusada():
    with pytest.raises(m.ErroModelo, match="não pode ser negativa"):
        m.otimizar(m.Curva(a=-1, b=-2, c=-1), PRECOS, 0, 200)


def test_curva_que_fica_negativa_na_ponta_e_recusada():
    # y(200) = 100 + 0 − 0,1·200² = −3.900 kg/ha
    with pytest.raises(m.ErroModelo, match="produção negativa"):
        m.otimizar(m.Curva(a=100, b=0, c=0.1), PRECOS, 0, 200)


def test_curva_convexa_que_fica_negativa_no_vertice_e_recusada():
    # c < 0 → vértice em N = b/(2c) = 50, onde y = 100 − 1.000 + 500 = −400
    with pytest.raises(m.ErroModelo, match="produção negativa"):
        m.otimizar(m.Curva(a=100, b=-20, c=-0.2), PRECOS, 0, 200)


def test_producao_minima_encontra_o_pior_ponto():
    dose, prod = m.producao_minima(m.Curva(a=100, b=-20, c=-0.2), 0, 200)
    assert dose == pytest.approx(50)
    assert prod == pytest.approx(-400)


def test_b_negativo_e_aceito_com_aviso():
    r = m.otimizar(m.Curva(a=5000, b=-1, c=-0.05), PRECOS, 0, 180)
    assert any("b é negativo" in aviso for aviso in r.avisos)


def test_belterra_convexa_continua_valida():
    aj = m.ajustar_curva([(0, 4208.4), (60, 4303.1), (180, 5875.3)], grau=2)
    r = m.otimizar(aj["curva"], PRECOS, 0, 180)
    assert r.dose_otima == 180


def test_faixa_tolerancia_contem_otimo():
    r = m.otimizar(VELOSO, PRECOS, 0, 200)
    lo, hi = r.faixa_tolerancia
    assert lo < r.dose_otima < hi


def test_resumo_pratico_unidades():
    r = m.otimizar(VELOSO, PRECOS, 0, 200)
    s = m.resumo_pratico(VELOSO, PRECOS, r, area_ha=50, dose_referencia=90)
    assert s["ureia_kg_ha"] == pytest.approx(r.dose_otima / 0.45)
    assert s["sacos_ureia_total"] == pytest.approx(s["ureia_kg_ha"] * 50 / 50)
    assert s["ganho_vs_referencia_ha"] >= 0
    assert math.isclose(s["pn"], 3000 / 1000 / 0.45)
