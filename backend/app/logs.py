"""Configuração de logs: console + arquivo rotativo em backend/logs/app.log."""
from __future__ import annotations

import logging
import os
from logging.handlers import RotatingFileHandler
from pathlib import Path

LOG_DIR = Path(os.environ.get("ADUBO_LOG_DIR", Path(__file__).resolve().parent.parent / "logs"))


def configurar() -> None:
    raiz = logging.getLogger("adubo")
    if raiz.handlers:
        return
    raiz.setLevel(logging.INFO)
    fmt = logging.Formatter("%(asctime)s %(levelname)-7s %(name)s: %(message)s")

    console = logging.StreamHandler()
    console.setFormatter(fmt)
    raiz.addHandler(console)

    LOG_DIR.mkdir(parents=True, exist_ok=True)
    arquivo = RotatingFileHandler(LOG_DIR / "app.log", maxBytes=1_000_000, backupCount=3, encoding="utf-8")
    arquivo.setFormatter(fmt)
    raiz.addHandler(arquivo)
