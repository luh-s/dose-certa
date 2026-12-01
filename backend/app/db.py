"""Persistência em SQLite (arquivo único, sem servidor)."""
from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

BASE = Path(__file__).resolve().parent.parent
DB_PATH = Path(os.environ.get("ADUBO_DB", BASE / "dados" / "adubo.db"))

ESQUEMA = """
CREATE TABLE IF NOT EXISTS cenarios (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    criado_em      TEXT    NOT NULL,
    nome           TEXT    NOT NULL,
    modelo         TEXT    NOT NULL,
    dose_otima     REAL    NOT NULL,
    lucro_ha       REAL    NOT NULL,
    produtividade  REAL    NOT NULL,
    tipo_otimo     TEXT    NOT NULL,
    entrada_json   TEXT    NOT NULL,
    resultado_json TEXT    NOT NULL
);
"""


def caminho_db() -> Path:
    return Path(os.environ.get("ADUBO_DB", DB_PATH))


@contextmanager
def conexao() -> Iterator[sqlite3.Connection]:
    p = caminho_db()
    p.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(p)
    con.row_factory = sqlite3.Row
    try:
        yield con
        con.commit()
    except Exception:
        con.rollback()
        raise
    finally:
        con.close()


def iniciar() -> None:
    with conexao() as con:
        con.executescript(ESQUEMA)


def salvar(entrada: dict[str, Any], resultado: dict[str, Any]) -> int:
    ot = resultado["otimizacao"]
    with conexao() as con:
        cur = con.execute(
            "INSERT INTO cenarios (criado_em, nome, modelo, dose_otima, lucro_ha, produtividade, tipo_otimo,"
            " entrada_json, resultado_json) VALUES (?,?,?,?,?,?,?,?,?)",
            (
                datetime.now(timezone.utc).isoformat(timespec="seconds"),
                entrada["nome"],
                entrada["modelo"],
                ot["dose_otima"],
                ot["lucro_otimo"],
                ot["produtividade_otima"],
                ot["tipo_otimo"],
                json.dumps(entrada, ensure_ascii=False),
                json.dumps(resultado, ensure_ascii=False),
            ),
        )
        return int(cur.lastrowid)


def listar() -> list[dict[str, Any]]:
    with conexao() as con:
        rows = con.execute(
            "SELECT id, criado_em, nome, modelo, dose_otima, lucro_ha, produtividade, tipo_otimo, entrada_json"
            " FROM cenarios ORDER BY id DESC"
        ).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["entrada"] = json.loads(d.pop("entrada_json"))
        out.append(d)
    return out


def obter(cid: int) -> dict[str, Any] | None:
    with conexao() as con:
        r = con.execute("SELECT * FROM cenarios WHERE id = ?", (cid,)).fetchone()
    if r is None:
        return None
    d = dict(r)
    d["entrada"] = json.loads(d.pop("entrada_json"))
    d["resultado"] = json.loads(d.pop("resultado_json"))
    return d


def apagar_todos() -> int:
    """Remove todos os cenários salvos e devolve quantos foram apagados."""
    with conexao() as con:
        return con.execute("DELETE FROM cenarios").rowcount


def apagar(cid: int) -> bool:
    with conexao() as con:
        cur = con.execute("DELETE FROM cenarios WHERE id = ?", (cid,))
        return cur.rowcount > 0
