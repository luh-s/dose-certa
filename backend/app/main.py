"""API FastAPI do sistema Dose Certa (otimização da adubação nitrogenada do milho)."""
from __future__ import annotations

import csv
import io
import logging
import time
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from . import db, logs, servico
from .modelo import ErroModelo
from .schemas import EntradaCenario, ImportacaoCenarios

logs.configurar()
log = logging.getLogger("adubo.api")

FRONT_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.iniciar()
    log.info("banco pronto em %s", db.caminho_db())
    yield


app = FastAPI(
    title="Dose Certa — API",
    description="Calcula a dose de nitrogênio que maximiza o lucro do milho (SymPy).",
    version="1.0.0",
    lifespan=lifespan,
)


# ----------------------------------------------------------------- middleware
@app.middleware("http")
async def registrar_requisicao(request: Request, call_next):
    t0 = time.perf_counter()
    resposta = await call_next(request)
    if request.url.path.startswith("/api"):
        log.info("%s %s -> %d (%.0f ms)", request.method, request.url.path, resposta.status_code,
                 (time.perf_counter() - t0) * 1000)
    return resposta


# ------------------------------------------------------------ tratamento erros
def _msg_validacao(exc: RequestValidationError) -> list[str]:
    msgs = []
    for e in exc.errors():
        campo = ".".join(str(p) for p in e.get("loc", []) if p not in ("body",))
        texto = str(e.get("msg", "valor inválido")).removeprefix("Value error, ")
        msgs.append(f"{campo}: {texto}" if campo else texto)
    return msgs


@app.exception_handler(RequestValidationError)
async def erro_validacao(_: Request, exc: RequestValidationError):
    msgs = _msg_validacao(exc)
    log.warning("entrada inválida: %s", msgs)
    return JSONResponse(status_code=422, content={"erro": "Dados de entrada inválidos.", "detalhes": msgs})


@app.exception_handler(ErroModelo)
async def erro_modelo(_: Request, exc: ErroModelo):
    log.warning("erro de modelagem: %s", exc)
    return JSONResponse(status_code=422, content={"erro": str(exc), "detalhes": [str(exc)]})


@app.exception_handler(Exception)
async def erro_inesperado(_: Request, exc: Exception):
    log.exception("erro inesperado: %s", exc)
    return JSONResponse(status_code=500, content={"erro": "Erro interno ao processar a requisição.",
                                                  "detalhes": [type(exc).__name__]})


# ----------------------------------------------------------------------- rotas
@app.get("/api/saude")
def saude():
    return {"status": "ok"}


@app.get("/api/referencias")
def referencias():
    return servico.carregar_referencias()


@app.post("/api/calcular")
def calcular(entrada: EntradaCenario, salvar: bool = Query(True)):
    resultado = servico.calcular(entrada)
    cid = db.salvar(entrada.model_dump(), resultado) if salvar else None
    return {"id": cid, "entrada": entrada.model_dump(), **resultado}


@app.get("/api/cenarios")
def listar_cenarios():
    return db.listar()


@app.get("/api/cenarios/exportar")
def exportar(formato: str = Query("json", pattern="^(json|csv)$")):
    itens = db.listar()
    if formato == "json":
        payload = {"cenarios": [i["entrada"] for i in itens]}
        return JSONResponse(payload, headers={"Content-Disposition": 'attachment; filename="cenarios.json"'})
    buf = io.StringIO()
    campos = ["id", "criado_em", "nome", "modelo", "dose_otima", "lucro_ha", "produtividade", "tipo_otimo",
              "preco_milho_saca", "preco_ureia_tonelada", "a", "b", "c", "dose_min", "dose_max", "area_ha"]
    w = csv.DictWriter(buf, fieldnames=campos, delimiter=";")
    w.writeheader()
    for i in itens:
        e = i["entrada"]
        w.writerow({**{k: i[k] for k in campos[:8]}, **{k: e.get(k) for k in campos[8:]}})
    return Response(buf.getvalue().encode("utf-8-sig"), media_type="text/csv",
                    headers={"Content-Disposition": 'attachment; filename="cenarios.csv"'})


@app.post("/api/cenarios/importar")
def importar(dados: ImportacaoCenarios):
    ids, erros = [], []
    for k, entrada in enumerate(dados.cenarios):
        try:
            ids.append(db.salvar(entrada.model_dump(), servico.calcular(entrada)))
        except ErroModelo as exc:
            erros.append(f"cenário {k + 1} ({entrada.nome}): {exc}")
    log.info("importacao: %d salvos, %d com erro", len(ids), len(erros))
    return {"importados": len(ids), "ids": ids, "erros": erros}


@app.delete("/api/cenarios")
def apagar_todos_cenarios():
    n = db.apagar_todos()
    log.info("historico limpo: %d cenarios apagados", n)
    return {"apagados": n}


@app.get("/api/cenarios/{cid}")
def obter_cenario(cid: int):
    item = db.obter(cid)
    if item is None:
        raise HTTPException(404, detail="Cenário não encontrado.")
    return item


@app.delete("/api/cenarios/{cid}")
def apagar_cenario(cid: int):
    if not db.apagar(cid):
        raise HTTPException(404, detail="Cenário não encontrado.")
    return {"apagado": cid}


# --------------------------------------------- front end compilado (opcional)
if FRONT_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONT_DIST / "assets"), name="assets")

    @app.get("/{caminho:path}", include_in_schema=False)
    def spa(caminho: str):
        alvo = FRONT_DIST / caminho
        if caminho and alvo.is_file() and FRONT_DIST in alvo.resolve().parents:
            return FileResponse(alvo)
        return FileResponse(FRONT_DIST / "index.html")
