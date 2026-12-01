import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { brl, num } from "../api.js";
import Seg from "./Seg.jsx";

// Margens da área de plotagem (px). T maior para caber os rótulos dos marcadores.
const L = 70, R = 24, T = 34, B = 40;

function escala(d0, d1, r0, r1) {
  const k = (r1 - r0) / (d1 - d0 || 1);
  return (v) => r0 + (v - d0) * k;
}

function ticks(min, max, n = 5) {
  const passo0 = (max - min) / n || 1;
  const mag = 10 ** Math.floor(Math.log10(passo0));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= passo0);
  const out = [];
  for (let v = Math.ceil(min / passo) * passo; v <= max + 1e-9; v += passo) out.push(v);
  return out;
}

// Ponto da curva mais próximo de uma dose.
const maisProximo = (pts, dose) => pts.reduce((a, b) => (Math.abs(b.dose - dose) < Math.abs(a.dose - dose) ? b : a));

// Rótulo com fundo (pílula) desenhado no SVG. `ancora`: "meio", "inicio" ou "fim".
// `min`/`max` mantêm o rótulo dentro da área do gráfico.
function Pilula({ x, y, texto, cls, ancora = "meio", min = -Infinity, max = Infinity }) {
  const larg = texto.length * 6.4 + 14;
  let x0 = ancora === "meio" ? x - larg / 2 : ancora === "fim" ? x - larg : x;
  x0 = Math.min(Math.max(x0, min), max - larg);
  return (
    <g className={`pilula ${cls}`}>
      <rect x={x0} y={y - 11} width={larg} height={20} rx={10} />
      <text x={x0 + larg / 2} y={y + 3.5}>{texto}</text>
    </g>
  );
}

export default function Grafico({ res, revelar }) {
  const [serie, setSerie] = useState("lucro");
  // A curva se "desenha" quando chega um resultado novo ou quando a série muda — não ao voltar para a aba.
  const [trocouSerie, setTrocouSerie] = useState(false);
  const desenhar = revelar || trocouSerie;

  // O gráfico ocupa o espaço que sobrar no painel: mede a área e desenha em pixels reais
  // (assim o texto dos eixos não estica nem encolhe junto com o SVG).
  const areaRef = useRef(null);
  const [{ W, H }, setTam] = useState({ W: 780, H: 300 });
  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const medir = () => {
      const w = Math.round(el.clientWidth), h = Math.round(el.clientHeight);
      if (w > 0 && h > 0) setTam((t) => (t.W === w && t.H === Math.max(180, h) ? t : { W: w, H: Math.max(180, h) }));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [hover, setHover] = useState(null);
  const pts = res.grafico;
  const o = res.otimizacao;
  const e = res.entrada;
  const r = res.resumo;
  const lucro = serie === "lucro";

  const { xs, ys, yMin, yMax } = useMemo(() => {
    const vals = pts.map((p) => p[serie]);
    if (serie === "produtividade" && res.ajuste?.pontos) vals.push(...res.ajuste.pontos.map((p) => p[1]));
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const pad = (hi - lo) * 0.14 || Math.abs(hi) * 0.05 || 1;
    lo -= pad; hi += pad;
    return {
      xs: escala(e.dose_min, e.dose_max, L, W - R),
      ys: escala(lo, hi, H - B, T),
      yMin: lo, yMax: hi,
    };
  }, [pts, serie, e.dose_min, e.dose_max, res.ajuste, W, H]);

  const base = H - B;
  const caminho = pts.map((p, i) => `${i ? "L" : "M"}${xs(p.dose).toFixed(1)},${ys(p[serie]).toFixed(1)}`).join(" ");
  const area = `${caminho} L${xs(pts[pts.length - 1].dose).toFixed(1)},${base} L${xs(pts[0].dose).toFixed(1)},${base} Z`;
  const fmtY = lucro ? (v) => brl(v, 0) : (v) => num(v, 0);
  const fmtCurto = lucro ? (v) => `${brl(v, 0)}/ha` : (v) => `${num(v, 0)} kg/ha`;

  const dentro = (d) => d != null && d >= e.dose_min && d <= e.dose_max;
  const otimo = { dose: o.dose_otima, valor: lucro ? o.lucro_otimo : o.produtividade_otima };
  const met = dentro(o.dose_met) ? { dose: o.dose_met, valor: maisProximo(pts, o.dose_met)[serie] } : null;
  const ref = dentro(e.dose_referencia) ? { dose: e.dose_referencia, valor: maisProximo(pts, e.dose_referencia)[serie] } : null;
  const faixa = o.faixa_tolerancia;
  // Rótulo da faixa: versão longa, curta ou nenhum, conforme a largura da faixa na tela (~6,4 px por caractere).
  const rotuloFaixa = (() => {
    if (!faixa) return null;
    // espaço livre do início da faixa até a linha do N* (o rótulo não deve cruzá-la)
    const largura = Math.min(xs(faixa[1]), xs(o.dose_otima)) - xs(faixa[0]) - 14;
    const longo = `margem segura · ${num(faixa[0], 0)}–${num(faixa[1], 0)} kg/ha`;
    const curto = `${num(faixa[0], 0)}–${num(faixa[1], 0)}`;
    if (longo.length * 6.4 <= largura) return longo;
    if (curto.length * 6.4 <= largura) return curto;
    return null;
  })();
  const ganho = r.ganho_vs_referencia_ha;
  const mostrarGanho = lucro && ref && ganho != null && ganho > 0.5 && Math.abs(xs(otimo.dose) - xs(ref.dose)) > 40;

  // MET muito perto de N*: o rótulo dela vai para baixo do ponto, para não colidir.
  const metEmbaixo = met && Math.abs(xs(met.dose) - xs(otimo.dose)) < 170;

  const mover = (ev) => {
    const box = ev.currentTarget.getBoundingClientRect();
    const x = ((ev.clientX - box.left) / box.width) * W;
    if (x < L - 8 || x > W - R + 8) return setHover(null);
    setHover(pts.reduce((a, b) => (Math.abs(xs(b.dose) - x) < Math.abs(xs(a.dose) - x) ? b : a)));
  };

  // posição da dica flutuante (fica do lado com mais espaço)
  const dica = hover && (() => {
    const x = xs(hover.dose), y = ys(hover[serie]);
    const direita = x < W * 0.62;
    const perda = o.lucro_otimo - hover.lucro;
    return { x, y, direita, perda };
  })();

  return (
    <section className="painel grafico">
      <div className="grafico-topo">
        <h2>{lucro ? "Lucro por hectare" : "Produtividade"} <span className="h2-unidade">conforme a dose de N</span></h2>
        <Seg rotulo="Série do gráfico" valor={serie}
          opcoes={[["lucro", "Lucro"], ["produtividade", "Produtividade"]]}
          onMudar={(v) => { setSerie(v); setTrocouSerie(true); setHover(null); }} />
      </div>

      <div className="grafico-area" ref={areaRef}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" className={desenhar ? "desenhar" : ""}
          aria-label={`Gráfico de ${lucro ? "lucro" : "produtividade"} por dose de N. Ótimo em ${num(o.dose_otima, 0)} kg/ha${faixa ? `, margem segura de ${num(faixa[0], 0)} a ${num(faixa[1], 0)} kg/ha` : ""}.`}
          onMouseMove={mover} onMouseLeave={() => setHover(null)}>
          <defs>
            <linearGradient id="grad-area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" className={`grad-ini ${serie}`} />
              <stop offset="100%" className={`grad-fim ${serie}`} />
            </linearGradient>
          </defs>

          {/* faixa boa (margem segura) */}
          {faixa && (
            <g className="faixa-boa">
              <rect x={xs(faixa[0])} y={T - 6} width={Math.max(0, xs(faixa[1]) - xs(faixa[0]))} height={base - T + 6} />
              <line x1={xs(faixa[0])} x2={xs(faixa[0])} y1={T - 6} y2={base} />
              <line x1={xs(faixa[1])} x2={xs(faixa[1])} y1={T - 6} y2={base} />
              {rotuloFaixa && (
                // alinhado ao início da faixa: no centro ele cairia sobre a linha tracejada do N*
                <text x={xs(faixa[0]) + 6} y={base - 8} style={{ textAnchor: "start" }}>{rotuloFaixa}</text>
              )}
            </g>
          )}

          {ticks(yMin, yMax, H > 260 ? 5 : 4).map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={ys(v)} y2={ys(v)} className="grade" />
              <text x={L - 10} y={ys(v) + 4} className="eixo-y">{fmtY(v)}</text>
            </g>
          ))}
          {ticks(e.dose_min, e.dose_max, 6).map((v) => (
            <text key={v} x={xs(v)} y={base + 18} className="eixo-x">{num(v, 0)}</text>
          ))}
          <line x1={L} x2={W - R} y1={base} y2={base} className="eixo" />
          <text x={W - R} y={H - 4} className="eixo-titulo">dose de N (kg/ha)</text>

          {/* curva com área sombreada */}
          <path key={`a-${serie}-${res.id}`} d={area} className="area-curva" fill="url(#grad-area)" />
          <path key={`${serie}-${res.id}`} d={caminho} pathLength="1" className={`linha ${serie}`} />

          {serie === "produtividade" && res.ajuste?.pontos?.map(([x, y], i) => (
            <circle key={i} cx={xs(x)} cy={ys(y)} r={4.5} className="obs" />
          ))}

          {/* dose atual */}
          {ref && (
            <g className="marcador" key={`ref-${serie}-${res.id}`}>
              <line x1={xs(ref.dose)} x2={xs(ref.dose)} y1={ys(ref.valor)} y2={base} className="guia m-ref" />
              <circle cx={xs(ref.dose)} cy={ys(ref.valor)} r={5} className="m-ref" />
              <Pilula x={xs(ref.dose)} y={ys(ref.valor) + 22} texto={`hoje: ${num(ref.dose, 0)}`} cls="p-ref" min={L} max={W - R} />
            </g>
          )}

          {/* quanto se ganha saindo da dose atual para N* */}
          {mostrarGanho && (
            <g className="marcador ganho" key={`g-${res.id}`}>
              <line x1={xs(ref.dose)} x2={xs(otimo.dose)} y1={ys(otimo.valor)} y2={ys(otimo.valor)} />
              <line x1={xs(ref.dose)} x2={xs(ref.dose)} y1={ys(ref.valor) - 7} y2={ys(otimo.valor)} />
              <text x={xs(ref.dose) - 8} y={(ys(ref.valor) + ys(otimo.valor)) / 2 + 4}>+{brl(ganho, 0)}/ha</text>
            </g>
          )}

          {met && (
            <g className="marcador" key={`met-${serie}-${res.id}`}>
              <line x1={xs(met.dose)} x2={xs(met.dose)} y1={ys(met.valor)} y2={base} className="guia m-met" />
              <circle cx={xs(met.dose)} cy={ys(met.valor)} r={6} className="m-met" />
              <Pilula x={xs(met.dose)} y={metEmbaixo ? ys(met.valor) + 24 : ys(met.valor) - 20}
                texto={`MET ${num(met.dose, 0)}`} cls="p-met" min={L} max={W - R} />
            </g>
          )}

          <g className="marcador" key={`ot-${serie}-${res.id}`}>
            <line x1={xs(otimo.dose)} x2={xs(otimo.dose)} y1={ys(otimo.valor)} y2={base} className="guia m-otimo" />
            <circle cx={xs(otimo.dose)} cy={ys(otimo.valor)} r={7} className="m-otimo" />
            <Pilula x={xs(otimo.dose)} y={ys(otimo.valor) - 21}
              texto={`N* ${num(otimo.dose, 0)} kg/ha · ${fmtCurto(otimo.valor)}`} cls="p-otimo" min={L} max={W - R} />
          </g>

          {hover && (
            <g className="hover">
              <line x1={xs(hover.dose)} x2={xs(hover.dose)} y1={T - 6} y2={base} />
              <circle cx={xs(hover.dose)} cy={ys(hover[serie])} r={4.5} />
            </g>
          )}
        </svg>

        {dica && (
          <div className={`dica-grafico ${dica.direita ? "a-direita" : "a-esquerda"}`}
            style={{ left: dica.x, top: Math.max(8, dica.y - 30) }} aria-hidden="true">
            <strong>{num(hover.dose, 0)} kg de N/ha</strong>
            <span>Lucro: {brl(hover.lucro, 0)}/ha</span>
            <span>Produção: {num(hover.produtividade, 0)} kg/ha</span>
            <span className="dica-perda">
              {dica.perda < 1 ? "é o máximo" : `${brl(dica.perda, 0)}/ha abaixo do máximo`}
            </span>
          </div>
        )}
      </div>

      <div className="legenda">
        <span><i className="sw m-otimo" />Dose ótima (N*)</span>
        {met && <span title="Máxima eficiência técnica: a dose de maior produção"><i className="sw m-met" />Maior produção (MET)</span>}
        {ref && <span><i className="sw m-ref" />Dose atual</span>}
        {faixa && <span title="Doses em que o lucro fica a menos de 1% da receita abaixo do máximo"><i className="sw faixa" />Margem segura (perda &lt; 1%)</span>}
        {serie === "produtividade" && res.ajuste && <span><i className="sw obs" />Dados medidos</span>}
      </div>
    </section>
  );
}
