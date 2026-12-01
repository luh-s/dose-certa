import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Dica do ícone "i".
// O balão é desenhado direto no <body> (portal) e posicionado pela tela, então nunca é
// cortado por um painel com rolagem nem sai pela borda: se não couber centralizado,
// desliza para dentro; se não couber em cima, abre embaixo. Cresce a partir do ícone.
//
// Tempo (Emil Kowalski): a primeira dica espera um pouco antes de abrir (evita abrir por
// acidente ao passar o mouse); se outra dica fechou há pouco, a próxima abre na hora e
// sem animação — percorrer as dicas fica rápido.
const ATRASO_MS = 220;
const JANELA_INSTANTANEA_MS = 450;
const MARGEM = 8;
let ultimoFechamento = 0;

export default function Dica({ texto }) {
  const iconeRef = useRef(null);
  const balaoRef = useRef(null);
  const timer = useRef(null);
  const [aberta, setAberta] = useState(false);
  const [instantanea, setInstantanea] = useState(false);
  const [pos, setPos] = useState(null);

  const abrir = (imediato = false) => {
    clearTimeout(timer.current);
    const recente = Date.now() - ultimoFechamento < JANELA_INSTANTANEA_MS;
    if (imediato || recente) {
      setInstantanea(recente);
      setAberta(true);
    } else {
      setInstantanea(false);
      timer.current = setTimeout(() => setAberta(true), ATRASO_MS);
    }
  };
  const fechar = () => {
    clearTimeout(timer.current);
    setAberta((a) => {
      if (a) ultimoFechamento = Date.now();
      return false;
    });
    setPos(null);
  };

  // Mede o balão antes de pintar e o encaixa dentro da janela.
  useLayoutEffect(() => {
    if (!aberta || !iconeRef.current || !balaoRef.current) return;
    const i = iconeRef.current.getBoundingClientRect();
    const b = balaoRef.current.getBoundingClientRect();
    const centro = i.left + i.width / 2;
    const left = Math.max(MARGEM, Math.min(centro - b.width / 2, window.innerWidth - b.width - MARGEM));
    let top = i.top - b.height - 8;
    let lado = "cima";
    if (top < MARGEM) {
      top = i.bottom + 8;
      lado = "baixo";
    }
    setPos({ left, top, origem: `${centro - left}px ${lado === "cima" ? "100%" : "0%"}` });
  }, [aberta, texto]);

  // Balão fixo na tela: se a página ou um painel rolar, fecha (senão ficaria no lugar errado).
  useEffect(() => {
    if (!aberta) return;
    const sair = () => fechar();
    // toque fora fecha (no celular não existe "tirar o mouse de cima")
    const fora = (ev) => {
      if (!iconeRef.current?.contains(ev.target)) fechar();
    };
    window.addEventListener("scroll", sair, true);
    window.addEventListener("resize", sair);
    document.addEventListener("pointerdown", fora);
    return () => {
      window.removeEventListener("scroll", sair, true);
      window.removeEventListener("resize", sair);
      document.removeEventListener("pointerdown", fora);
    };
  }, [aberta]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <>
      <span
        ref={iconeRef}
        className="info"
        tabIndex={0}
        role="button"
        aria-label={texto}
        aria-expanded={aberta}
        onMouseEnter={() => abrir()}
        onMouseLeave={fechar}
        onFocus={() => abrir(true)} // foco só chega pelo teclado (Tab): o mouse não foca, ver onMouseDown
        onBlur={fechar}
        // mouse/toque não dá foco ao ícone nem ao campo do <label>; o clique só abre/fecha a dica
        onMouseDown={(ev) => ev.preventDefault()}
        onClick={(ev) => {
          ev.preventDefault();
          aberta ? fechar() : abrir(true);
        }}
        onKeyDown={(ev) => ev.key === "Escape" && fechar()}
      >
        i
      </span>
      {aberta &&
        createPortal(
          <span
            ref={balaoRef}
            role="tooltip"
            className={`dica ${instantanea ? "dica-instantanea" : ""}`}
            style={pos ? { left: pos.left, top: pos.top, transformOrigin: pos.origem } : { left: 0, top: 0, visibility: "hidden" }}
          >
            {texto}
          </span>,
          document.body
        )}
    </>
  );
}
