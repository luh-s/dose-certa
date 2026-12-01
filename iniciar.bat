@echo off
REM Dose Certa - inicia o sistema no Windows com um clique.
REM Requer Python 3.11+ instalado (https://www.python.org/downloads/).
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo Criando ambiente virtual e instalando dependencias - so na primeira vez...
    python -m venv .venv || (echo ERRO: Python nao encontrado. Instale o Python 3.11+ e marque "Add to PATH". & pause & exit /b 1)
    ".venv\Scripts\python.exe" -m pip install -q -r backend\requirements.txt -r backend\requirements-dev.txt || (echo ERRO ao instalar dependencias. & pause & exit /b 1)
)

if not exist "frontend\dist\index.html" (
    echo AVISO: frontend\dist nao encontrado. Rode "cd frontend && npm install && npm run build".
)

echo.
echo Abrindo http://localhost:8000 - feche esta janela para encerrar
start "" http://localhost:8000
".venv\Scripts\python.exe" -m uvicorn app.main:app --app-dir backend --port 8000
pause
