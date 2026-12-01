// Controle segmentado (2+ opções de mesma largura) com um "trilho" que desliza
// até a opção ativa. O trilho se move só com transform, então a troca é suave
// e pode ser interrompida no meio sem saltar.
export default function Seg({ opcoes, valor, onMudar, rotulo, className = "" }) {
  const i = Math.max(0, opcoes.findIndex(([v]) => v === valor));
  return (
    <div className={`seg ${className}`} role="tablist" aria-label={rotulo}
      style={{ "--n": opcoes.length }}>
      <span className="seg-trilho" aria-hidden="true" style={{ transform: `translateX(${i * 100}%)` }} />
      {opcoes.map(([v, texto]) => (
        <button type="button" key={v} role="tab" aria-selected={v === valor}
          className={v === valor ? "ativa" : ""} onClick={() => onMudar(v)}>
          {texto}
        </button>
      ))}
    </div>
  );
}
