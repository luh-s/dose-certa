"""Testes da API (fluxo completo: calcular → salvar → listar → exportar → importar → apagar)."""
import pytest
from fastapi.testclient import TestClient

BASE = {
    "nome": "teste",
    "modelo": "coeficientes",
    "a": 7155.3, "b": 36.479, "c": 0.1011,
    "preco_milho_saca": 59.87, "preco_ureia_tonelada": 3000,
    "dose_min": 0, "dose_max": 200, "area_ha": 50, "dose_referencia": 90,
}


@pytest.fixture()
def cliente(tmp_path, monkeypatch):
    monkeypatch.setenv("ADUBO_DB", str(tmp_path / "teste.db"))
    from app.main import app
    with TestClient(app) as c:
        yield c


def test_saude(cliente):
    assert cliente.get("/api/saude").json() == {"status": "ok"}


def test_referencias(cliente):
    refs = cliente.get("/api/referencias").json()
    assert {r["id"] for r in refs} >= {"veloso2006_varzea", "brasil2010_paragominas", "veloso2016_belterra"}


def test_calcular_e_persistir(cliente):
    r = cliente.post("/api/calcular", json=BASE)
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["id"] is not None
    assert 140 < corpo["otimizacao"]["dose_otima"] < 155
    assert len(corpo["grafico"]) > 10
    lista = cliente.get("/api/cenarios").json()
    assert lista[0]["id"] == corpo["id"]
    detalhe = cliente.get(f"/api/cenarios/{corpo['id']}").json()
    assert detalhe["resultado"]["otimizacao"]["dose_otima"] == pytest.approx(corpo["otimizacao"]["dose_otima"])


def test_calcular_com_pontos(cliente):
    entrada = {**BASE, "modelo": "pontos", "grau": 1, "pontos": [[0, 4208.4], [60, 4303.1], [180, 5875.3]],
               "dose_max": 180}
    r = cliente.post("/api/calcular", json=entrada)
    assert r.status_code == 200
    assert r.json()["otimizacao"]["tipo_otimo"] == "fronteira"
    assert r.json()["ajuste"]["r2"] > 0.8


@pytest.mark.parametrize("alteracao", [
    {"preco_milho_saca": -5},
    {"dose_max": 0},
    {"dose_min": 150, "dose_max": 100},
    {"a": None},
    {"a": -1},
    {"a": -1, "b": -2, "c": -1},
    {"a": 100, "b": 0, "c": 0.1},
    {"modelo": "pontos", "pontos": None},
    {"modelo": "pontos", "pontos": [[0, 100], [60, -5], [120, 300]]},
])
def test_entradas_invalidas_retorna_422(cliente, alteracao):
    r = cliente.post("/api/calcular", json={**BASE, **alteracao})
    assert r.status_code == 422
    assert r.json()["erro"]
    assert r.json()["detalhes"]


def test_erro_de_modelagem_retorna_422(cliente):
    entrada = {**BASE, "modelo": "pontos", "grau": 2, "pontos": [[0, 1], [0, 2], [60, 3]]}
    r = cliente.post("/api/calcular", json=entrada)
    assert r.status_code == 422
    assert "doses diferentes" in r.json()["erro"]


def test_exportar_importar_apagar(cliente):
    cid = cliente.post("/api/calcular", json=BASE).json()["id"]
    js = cliente.get("/api/cenarios/exportar?formato=json").json()
    assert len(js["cenarios"]) == 1
    csv = cliente.get("/api/cenarios/exportar?formato=csv")
    assert csv.status_code == 200 and "dose_otima" in csv.text
    imp = cliente.post("/api/cenarios/importar", json=js).json()
    assert imp["importados"] == 1
    assert len(cliente.get("/api/cenarios").json()) == 2
    assert cliente.delete(f"/api/cenarios/{cid}").status_code == 200
    assert cliente.get(f"/api/cenarios/{cid}").status_code == 404
    assert cliente.delete("/api/cenarios/99999").status_code == 404


def test_apagar_todos(cliente):
    for _ in range(3):
        cliente.post("/api/calcular", json=BASE)
    r = cliente.delete("/api/cenarios")
    assert r.status_code == 200 and r.json()["apagados"] == 3
    assert cliente.get("/api/cenarios").json() == []
    assert cliente.delete("/api/cenarios").json()["apagados"] == 0
