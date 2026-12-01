import { useState } from "react";
import Tex from "./Tex.jsx";
import { brl, num } from "../api.js";
import Seg from "./Seg.jsx";

export default function Sensibilidade({ res }) {
  const [alvo, setAlvo] = useState("ureia");
  const s = res.sensibilidade;
  const d = s.derivadas;
  const linhas = s.cenarios
    .filter((c) => c.alvo === alvo || c.alvo === "base")
    .sort((a, b) => a.variacao_pct - b.variacao_pct);
  const doses = linhas.map((c) => c.dose_otima);
  const dMin = Math.min(...doses), dMax = Math.max(...doses);
  const largura = (v) => (dMax === dMin ? 100 : 35 + ((v - dMin) / (dMax - dMin)) * 65);

  return (
    <section className="painel sens">
      <div className="sens-topo">
        <div>
          <h2>Sensibilidade aos preços</h2>
          {d ? (
            <p className="sutil">
              Se a ureia subir 10%, a dose ótima cai cerca de <strong>{num(Math.abs(d.elasticidade_Pn) * 10, 1)}%</strong>.
              N* depende só da <em>razão</em> entre os preços.
            </p>
          ) : (
            <p className="sutil">Modelo sem curvatura (c ≤ 0): o ótimo fica na fronteira; veja abaixo como os preços o afetam.</p>
          )}
        </div>
      </div>

      {d && (
        <div className="derivadas">
          <div className="formula-destaque">
            <Tex>{`N^* = ${d.latex.Nstar}`}</Tex>
            <span className="sutil">forma fechada obtida pelo SymPy</span>
          </div>
          <dl className="kpis duas">
            <div className="kpi">
              <dt><Tex>{`\\partial N^*/\\partial P_n = ${d.latex.dNstar_dPn}`}</Tex></dt>
              <dd>{num(d.dNstar_dPn, 2)}</dd>
              <small>kg/ha de N por R$ 1/kg de N · elasticidade {num(d.elasticidade_Pn, 3)}</small>
            </div>
            <div className="kpi">
              <dt><Tex>{`\\partial N^*/\\partial P_m = ${d.latex.dNstar_dPm}`}</Tex></dt>
              <dd>{num(d.dNstar_dPm, 2)}</dd>
              <small>kg/ha de N por R$ 1/kg de grão · elasticidade {num(d.elasticidade_Pm, 3)}</small>
            </div>
          </dl>
        </div>
      )}

      <div className="sens-tabela">
        <div className="sens-cab">
          <h3>Cenários de preço</h3>
          <Seg rotulo="Preço que varia" valor={alvo} onMudar={setAlvo}
            opcoes={[["ureia", "Ureia"], ["milho", "Milho"]]} />
        </div>
        <table className="tabela">
          <thead>
            <tr>
              <th>Variação</th>
              <th>{alvo === "ureia" ? "Ureia (R$/t)" : "Milho (R$/saca)"}</th>
              <th className="col-barra">Dose ótima N*</th>
              <th>Lucro L* (R$/ha)</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((c, i) => (
              <tr key={c.variacao_pct} className={c.alvo === "base" ? "vencedor" : ""}>
                <td>{c.variacao_pct > 0 ? "+" : ""}{c.variacao_pct}%{c.alvo === "base" && " (atual)"}</td>
                <td>{alvo === "ureia" ? brl(c.preco_ureia_tonelada, 0) : brl(c.preco_milho_saca)}</td>
                <td className="col-barra">
                  <span className="barra" style={{ transform: `scaleX(${largura(c.dose_otima) / 100})` }} />
                  <span className="barra-valor">
                    {num(c.dose_otima, 1)} kg/ha
                    {c.tipo_otimo === "fronteira" && <span className="tag">fronteira</span>}
                  </span>
                </td>
                <td>{brl(c.lucro_otimo, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
