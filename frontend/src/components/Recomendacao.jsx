import { brl, num } from "../api.js";

// Posição (0–100%) de uma dose dentro do domínio [dose_min, dose_max].
const pct = (v, e) => Math.min(100, Math.max(0, ((v - e.dose_min) / (e.dose_max - e.dose_min || 1)) * 100));

// Régua de doses: mostra onde fica N* em relação à dose atual, à MET e à margem segura.
// Os marcadores se movem só com transform, então ao recalcular eles deslizam da posição antiga para a nova.
function Regua({ o, e }) {
  const ref = e.dose_referencia;
  const temRef = ref != null && ref >= e.dose_min && ref <= e.dose_max;
  const temMet = o.dose_met != null && o.dose_met >= e.dose_min && o.dose_met <= e.dose_max;
  const faixa = o.faixa_tolerancia;
  const fx0 = faixa ? pct(faixa[0], e) : 0;
  const fx1 = faixa ? pct(faixa[1], e) : 0;

  return (
    <div className="regua" role="img"
      aria-label={`Régua de doses de ${num(e.dose_min, 0)} a ${num(e.dose_max, 0)} kg/ha: ótimo em ${num(o.dose_otima, 0)}${temRef ? `, dose atual ${num(ref, 0)}` : ""}${temMet ? `, máxima produção ${num(o.dose_met, 0)}` : ""}.`}>
      <div className="regua-trilho">
        {faixa && (
          <span className="regua-faixa" style={{ transform: `translateX(${fx0}%) scaleX(${(fx1 - fx0) / 100})` }} />
        )}
        {temRef && (
          <span className="regua-pos" style={{ transform: `translateX(${pct(ref, e)}%)` }}>
            <span className="rm rm-ref"><i>hoje</i></span>
          </span>
        )}
        {temMet && (
          <span className="regua-pos" style={{ transform: `translateX(${pct(o.dose_met, e)}%)` }}>
            <span className="rm rm-met"><i>MET</i></span>
          </span>
        )}
        <span className="regua-pos" style={{ transform: `translateX(${pct(o.dose_otima, e)}%)` }}>
          <span className="rm rm-otimo" />
        </span>
      </div>
      <div className="regua-escala" aria-hidden="true">
        <span>{num(e.dose_min, 0)}</span>
        <span>{num(e.dose_max, 0)} kg/ha</span>
      </div>
    </div>
  );
}

export default function Recomendacao({ res, revelar, onVerComo, children }) {
  const o = res.otimizacao;
  const r = res.resumo;
  const e = res.entrada;
  const area = e.area_ha;
  const ganhoRef = r.ganho_vs_referencia_ha;

  const kpis = [
    { rotulo: "Produtividade esperada", valor: `${num(o.produtividade_otima, 0)} kg/ha`, nota: `${num(r.sacas_milho_ha, 1)} sacas/ha` },
    { rotulo: "Custo do nitrogênio", valor: `${brl(r.custo_n_ha)}/ha`, nota: `${brl(r.pn)} por kg de N` },
    { rotulo: "Ganho sobre não adubar", valor: `${brl(r.ganho_vs_sem_adubo_ha)}/ha`, nota: `${brl(r.ganho_vs_sem_adubo_total, 0)} na área`, positivo: true },
  ];
  if (ganhoRef != null)
    kpis.push({
      rotulo: "Ganho sobre a dose atual",
      valor: `${brl(ganhoRef)}/ha`,
      nota: `${brl(r.ganho_vs_referencia_total, 0)} na área · atual: ${num(r.dose_referencia, 0)} kg/ha`,
      positivo: ganhoRef > 0.5,
    });

  return (
    <section className={`recomendacao ${revelar ? "revelar" : ""}`}>
      {/* Destaque em duas colunas: a dose à esquerda, a régua e a margem segura à direita. */}
      <div className="rec-heroi">
        <div className="heroi-dose">
          <h2 className="rec-titulo">Dose recomendada</h2>
          <p className="dose-grande">
            <span className="dose-valor" key={o.dose_otima}>{num(o.dose_otima, 0)}</span>
            <span className="dose-unidade">kg de N<br />por hectare</span>
          </p>
          <p className="dose-pratica">
            {num(r.ureia_kg_ha, 0)} kg de ureia/ha ({num(r.sacos_ureia_50kg_ha, 1)} sacos de 50 kg)
            {area !== 1 && <><br /><strong>{num(r.sacos_ureia_total, 0)} sacos</strong> para os {num(area, 0)} ha</>}
          </p>
        </div>

        <div className="heroi-regua">
          <div className="rec-topo">
            <span className={`selo ${o.tipo_otimo}`}>
              {o.tipo_otimo === "interior" ? "Máximo no interior (L′ = 0)" : "Máximo na fronteira"}
            </span>
            <button className="link-claro" onClick={onVerComo}>Ver a justificativa</button>
          </div>
          <Regua o={o} e={e} />
          {o.faixa_tolerancia && (
            <p className="faixa">
              <span className="faixa-amostra" aria-hidden="true" />
              <span>
                Entre <strong>{num(o.faixa_tolerancia[0], 0)} e {num(o.faixa_tolerancia[1], 0)} kg/ha</strong> a perda é
                menor que 1% da receita: dá para arredondar para sacos inteiros.
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Gráfico (filho) ocupa o espaço que sobra; os números ficam numa coluna ao lado. */}
      <div className="rec-grafico">{children}</div>

      <aside className="rec-lateral">
        <dl className="kpis">
          {kpis.map((k) => (
            <div className="kpi" key={k.rotulo}>
              <dt>{k.rotulo}</dt>
              <dd className={k.positivo ? "positivo" : ""} key={k.valor}>{k.valor}</dd>
              <small>{k.nota}</small>
            </div>
          ))}
        </dl>

        {o.avisos?.length > 0 && (
          <details className="avisos">
            <summary>
              {o.avisos.length} observaç{o.avisos.length > 1 ? "ões" : "ão"} do modelo
            </summary>
            <ul>
              {o.avisos.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </details>
        )}
      </aside>
    </section>
  );
}
