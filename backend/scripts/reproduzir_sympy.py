"""
Reproduz, passo a passo e só com SymPy, a modelagem e a validação do projeto.

Uso (a partir da pasta backend/):
    python scripts/reproduzir_sympy.py
    python scripts/reproduzir_sympy.py --milho 65 --ureia 3500

Saída: derivação simbólica geral, validação com os 3 experimentos de referência
e a tabela de sensibilidade. Também grava os resultados em
scripts/saida_validacao.json (para usar no relatório).
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import sympy as sp

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app import modelo as m  # noqa: E402
from app.servico import carregar_referencias  # noqa: E402

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


def linha(t=""):
    print(t)


def derivacao_geral():
    linha("=" * 72)
    linha("1) DERIVAÇÃO SIMBÓLICA GERAL")
    linha("=" * 72)
    N, a, b, c = m.N, m.a_s, m.b_s, m.c_s
    Pm, Pn, CF = m.Pm_s, m.Pn_s, m.CF_s
    y = a + b * N - c * N**2
    L = Pm * y - Pn * N - CF
    dL = sp.diff(L, N)
    d2L = sp.diff(L, N, 2)
    nstar = sp.solve(sp.Eq(dL, 0), N)[0]
    met = sp.solve(sp.Eq(sp.diff(y, N), 0), N)[0]
    linha(f"y(N)   = {y}")
    linha(f"L(N)   = {L}")
    linha(f"L'(N)  = {sp.expand(dL)}")
    linha(f"L''(N) = {d2L}      (< 0 se c > 0 → L côncava → ponto crítico é máximo global)")
    linha(f"N*     = {sp.simplify(nstar)}   (máxima eficiência econômica, MEE)")
    linha(f"N_MET  = {met}               (máxima eficiência técnica, y'(N) = 0)")
    linha(f"N_MET − N* = {sp.simplify(met - nstar)}  (> 0: ótimo econômico sempre abaixo do técnico)")
    linha(f"∂N*/∂Pn = {sp.simplify(sp.diff(nstar, Pn))}")
    linha(f"∂N*/∂Pm = {sp.simplify(sp.diff(nstar, Pm))}")
    linha()


def validar(precos: m.Precos):
    linha("=" * 72)
    linha("2) VALIDAÇÃO COM DADOS REAIS PUBLICADOS")
    linha("=" * 72)
    linha(f"Preços: milho R$ {precos.preco_milho_saca:.2f}/sc | ureia R$ {precos.preco_ureia_tonelada:.2f}/t "
          f"→ Pm = {precos.pm:.4f} R$/kg, Pn = {precos.pn:.4f} R$/kg N, Pn/Pm = {precos.relacao_preco:.3f}")
    linha()
    saida = []
    for ref in carregar_referencias():
        linha(f"--- {ref['titulo']}")
        if ref["tipo"] == "pontos":
            aj = m.ajustar_curva([tuple(p) for p in ref["pontos"]], grau=ref.get("grau", 2))
            curva = aj["curva"]
            linha(f"    ajuste grau {ref.get('grau', 2)}: a={curva.a:.3f} b={curva.b:.4f} c={curva.c:.6f}  "
                  f"R²={aj['r2']:.4f} (publicado: {ref.get('r2_publicado')})")
            aj2 = m.ajustar_curva([tuple(p) for p in ref["pontos"]], grau=2)
            linha(f"    (se forçado quadrático: c={aj2['curva'].c:.6f} → "
                  f"{'côncava' if aj2['curva'].c > 0 else 'CONVEXA: não há máximo interior'})")
        else:
            curva = m.Curva(ref["a"], ref["b"], ref["c"])
        r = m.otimizar(curva, precos, ref["dose_min"], ref["dose_max"])
        pub = ref["resultado_publicado"]
        linha(f"    concavidade: {r.concavidade} | ótimo: {r.tipo_otimo}")
        if r.dose_met is not None:
            erro_d = r.dose_met - pub["dose_max_produtividade"]
            erro_y = r.produtividade_met - pub["produtividade_maxima"]
            linha(f"    MET calculada  = {r.dose_met:8.2f} kg/ha  → y = {r.produtividade_met:9.1f} kg/ha")
            linha(f"    MET publicada  = {pub['dose_max_produtividade']:8.2f} kg/ha  → y = {pub['produtividade_maxima']:9.1f} kg/ha"
                  f"   (diferença: {erro_d:+.2f} kg N; {erro_y:+.1f} kg grão)")
        else:
            linha(f"    maior produção na fronteira {ref['dose_max']} kg/ha (publicado: {pub['dose_max_produtividade']})")
        linha(f"    N* (lucro máx) = {r.dose_otima:8.2f} kg/ha  → L = R$ {r.lucro_otimo:,.2f}/ha")
        for aviso in r.avisos:
            linha(f"    ! {aviso}")
        linha()
        saida.append({
            "id": ref["id"], "concavidade": r.concavidade, "tipo_otimo": r.tipo_otimo,
            "dose_otima": r.dose_otima, "lucro_otimo": r.lucro_otimo, "dose_met": r.dose_met,
            "produtividade_met": r.produtividade_met, "publicado": pub,
        })
    return saida


def sens(precos: m.Precos):
    linha("=" * 72)
    linha("3) SENSIBILIDADE (curva Veloso et al., 2006)")
    linha("=" * 72)
    curva = m.Curva(7155.3, 36.479, 0.1011)
    s = m.sensibilidade(curva, precos, 0, 200)
    d = s["derivadas"]
    linha(f"∂N*/∂Pn = {d['dNstar_dPn']:.3f}  | elasticidade = {d['elasticidade_Pn']:.3f}")
    linha(f"∂N*/∂Pm = {d['dNstar_dPm']:.3f}  | elasticidade = {d['elasticidade_Pm']:.3f}")
    linha(f"{'alvo':>6} {'var%':>5} {'Pn/Pm':>7} {'N*':>8} {'L*':>12}")
    for c in s["cenarios"]:
        linha(f"{c['alvo']:>6} {c['variacao_pct']:>5} {c['relacao_preco']:>7.2f} {c['dose_otima']:>8.2f} {c['lucro_otimo']:>12.2f}")
    return s


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--milho", type=float, default=59.87, help="R$/saca de 60 kg")
    ap.add_argument("--ureia", type=float, default=3000.0, help="R$/tonelada")
    args = ap.parse_args()
    precos = m.Precos(args.milho, args.ureia)
    derivacao_geral()
    val = validar(precos)
    s = sens(precos)
    destino = Path(__file__).with_name("saida_validacao.json")
    destino.write_text(json.dumps({"precos": vars(precos), "validacao": val, "sensibilidade": s},
                                  ensure_ascii=False, indent=2), encoding="utf-8")
    linha(f"\nResultados gravados em {destino}")
