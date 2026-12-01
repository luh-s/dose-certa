"""Esquemas de entrada/saída da API (validação automática com Pydantic)."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, model_validator


class EntradaCenario(BaseModel):
    nome: str = Field("Cenário sem nome", max_length=120, description="Identificação do cenário")
    modelo: Literal["coeficientes", "pontos"] = "coeficientes"

    # modelo = "coeficientes": y(N) = a + bN − cN²  (kg/ha)
    a: float | None = Field(None, description="Produtividade sem N (kg/ha)")
    b: float | None = Field(None, description="Resposta linear ao N (kg de grão por kg de N)")
    c: float | None = Field(None, description="Coeficiente de retorno decrescente (kg/ha por (kg N)²)")

    # modelo = "pontos": dados de campo (dose, produtividade) para ajuste
    pontos: list[tuple[float, float]] | None = Field(None, description="Lista de pares [dose kg/ha, produtividade kg/ha]")
    grau: Literal[1, 2] = 2

    preco_milho_saca: float = Field(..., gt=0, le=1000, description="R$ por saca de 60 kg")
    preco_ureia_tonelada: float = Field(..., gt=0, le=50000, description="R$ por tonelada de ureia")
    teor_n_ureia: float = Field(0.45, gt=0, le=1)

    dose_min: float = Field(0, ge=0, le=1000)
    dose_max: float = Field(..., gt=0, le=1000)
    area_ha: float = Field(1, gt=0, le=1_000_000)
    custo_fixo_ha: float = Field(0, ge=0, description="Outros custos por hectare (não alteram a dose ótima)")
    dose_referencia: float | None = Field(90, ge=0, le=1000, description="Dose que o produtor usa hoje")
    referencia_id: str | None = None

    @model_validator(mode="after")
    def _checar(self) -> "EntradaCenario":
        if self.dose_max <= self.dose_min:
            raise ValueError("A dose máxima deve ser maior que a dose mínima.")
        if self.modelo == "coeficientes":
            if self.a is None or self.b is None or self.c is None:
                raise ValueError("Informe os coeficientes a, b e c da curva de resposta.")
            if self.a < 0:
                raise ValueError("A produção sem adubo (a) não pode ser negativa.")
        else:
            if not self.pontos:
                raise ValueError("Informe os pontos (dose, produtividade) do experimento.")
            if len(self.pontos) > 500:
                raise ValueError("Máximo de 500 pontos.")
            if any(x < 0 or y < 0 for x, y in self.pontos):
                raise ValueError("Doses e produtividades não podem ser negativas.")
        return self


class ImportacaoCenarios(BaseModel):
    cenarios: list[EntradaCenario] = Field(..., min_length=1, max_length=200)
