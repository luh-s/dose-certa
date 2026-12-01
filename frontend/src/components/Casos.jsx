// Escolha do caso: um cartão por experimento publicado + "Meus dados".
// Cada cartão desenha a forma da curva a partir dos próprios dados do caso
// (pico no meio, reta subindo, pontos medidos), com o ponto mais alto em amarelo-milho —
// o mesmo código de cor do gráfico principal.

const W = 46, H = 28, M = 4;

function pontosDoCaso(r) {
  if (r.tipo === "pontos") {
    return { pts: [...r.pontos].sort((p, q) => p[0] - q[0]).map(([x, y]) => ({ x, y })), medidos: true };
  }
  const n = 24, pts = [];
  for (let i = 0; i <= n; i++) {
    const x = r.dose_min + ((r.dose_max - r.dose_min) * i) / n;
    pts.push({ x, y: r.a + r.b * x - r.c * x * x });
  }
  return { pts, medidos: false };
}

function MiniCurva({ caso }) {
  const { pts, medidos } = pontosDoCaso(caso);
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const X = (x) => M + ((x - x0) / (x1 - x0 || 1)) * (W - 2 * M);
  const Y = (y) => H - M - ((y - y0) / (y1 - y0 || 1)) * (H - 2 * M);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ");
  const topo = pts.reduce((m, p) => (p.y > m.y ? p : m));
  return (
    <svg className="caso-mini" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <line className="caso-base" x1={M} x2={W - M} y1={H - M + 1.5} y2={H - M + 1.5} />
      <path className={`caso-linha ${medidos ? "medidos" : ""}`} d={d} />
      {medidos && pts.map((p, i) => <circle key={i} className="caso-ponto" cx={X(p.x)} cy={Y(p.y)} r="1.9" />)}
      <circle className="caso-topo" cx={X(topo.x)} cy={Y(topo.y)} r="3" />
    </svg>
  );
}

function MiniProprio() {
  return (
    <svg className="caso-mini" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <line className="caso-base" x1={M} x2={W - M} y1={H - M + 1.5} y2={H - M + 1.5} />
      <path className="caso-linha tracejada" d={`M${M},${H - M - 2} C 14,6 30,4 ${W - M},10`} />
      <path className="caso-mais" d="M33 18.5h7M36.5 15v7" />
    </svg>
  );
}

export default function Casos({ referencias, valor, onEscolher }) {
  const opcoes = [
    ...referencias.map((r) => ({
      id: r.id,
      titulo: r.cartao?.titulo ?? r.titulo,
      sub: r.cartao?.sub ?? "",
      dica: r.titulo,
      mini: <MiniCurva caso={r} />,
    })),
    { id: "proprio", titulo: "Meus dados", sub: "equação/pontos", dica: "Digitar a sua própria curva ou os pontos medidos", mini: <MiniProprio /> },
  ];

  return (
    <div className="casos" role="radiogroup" aria-label="Caso de referência">
      {opcoes.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={valor === o.id}
          className="caso"
          title={o.dica}
          onClick={() => onEscolher(o.id)}
        >
          {o.mini}
          <span className="caso-txt">
            <strong>{o.titulo}</strong>
            <small>{o.sub}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
