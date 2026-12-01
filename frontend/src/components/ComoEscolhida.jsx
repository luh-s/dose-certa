import { useState } from "react";
import Tex from "./Tex.jsx";
import { brl, num } from "../api.js";

function Passo({ n, titulo, resumo, aberto, onAlternar, children }) {
  return (
    <li className={`passo ${aberto ? "aberto" : ""}`}>
      <button className="passo-cabeca" onClick={onAlternar} aria-expanded={aberto}>
        <span className="passo-n">{n}</span>
        <span className="passo-titulo">{titulo}</span>
        <span className="passo-resumo">{resumo}</span>
        <span className="passo-seta" aria-hidden="true">›</span>
      </button>
      {/* Sempre montado: a abertura e o fechamento animam a altura (grid 0fr → 1fr). */}
      <div className="passo-dobra" inert={aberto ? undefined : ""}>
        <div className="passo-corpo"><div className="passo-corpo-in">{children}</div></div>
      </div>
    </li>
  );
}

export default function ComoEscolhida({ res }) {
  const o = res.otimizacao;
  const r = res.resumo;
  const e = res.entrada;
  const lx = o.latex;
  const aj = res.ajuste;
  const criticos = o.candidatos.filter((c) => c.tipo === "crítico");
  const melhor = o.candidatos.reduce((a, b) => (b.lucro > a.lucro ? b : a));
  const t1 = o.teste_primeira_derivada;

  const [abertos, setAbertos] = useState(() => new Set([4]));
  const alternar = (n) =>
    setAbertos((s) => {
      const novo = new Set(s);
      novo.has(n) ? novo.delete(n) : novo.add(n);
      return novo;
    });
  const todosAbertos = abertos.size === 7;
  const p = (n) => ({ n, aberto: abertos.has(n), onAlternar: () => alternar(n) });

  const resumoCritico =
    o.dose_mee_irrestrita == null
      ? "sem ponto crítico"
      : criticos.length
        ? `N* = ${num(o.dose_mee_irrestrita, 2)} kg/ha`
        : `N* = ${num(o.dose_mee_irrestrita, 1)} (fora do domínio)`;
  const resumoConcav = { "côncava": "L'' < 0 → côncava → máximo", "convexa": "L'' > 0 → convexa → mínimo", linear: "L'' = 0 → inconclusivo" }[o.concavidade];

  return (
    <section className="painel como">
      <div className="como-topo">
        <div>
          <h2>Como a solução foi escolhida</h2>
          <p className="sutil">
            Resultado: <strong>N = {num(o.dose_otima, 2)} kg/ha</strong>, {melhor.tipo === "crítico" ? "ponto crítico interior" : "fronteira do domínio"},
            lucro de {brl(o.lucro_otimo)}/ha. Clique em cada passo para ver as contas.
          </p>
        </div>
        <button className="btn-sec" onClick={() => setAbertos(todosAbertos ? new Set() : new Set([1, 2, 3, 4, 5, 6, 7]))}>
          {todosAbertos ? "Recolher tudo" : "Expandir tudo"}
        </button>
      </div>

      <ol className="passos">
        <Passo {...p(1)} titulo="Curva de resposta" resumo={aj ? `ajuste grau ${aj.grau}, R² = ${num(aj.r2, 3)}` : "equação publicada"}>
          <Tex bloco>{`y(N) = ${lx.y}\\quad [\\text{kg/ha}]`}</Tex>
          {aj ? (
            <p>
              Ajustada por mínimos quadrados (SymPy, equações normais) a {aj.pontos.length} pontos medidos, modelo de
              grau {aj.grau}, <Tex>{`R^2 = ${num(aj.r2, 4)}`}</Tex>.
            </p>
          ) : (
            <p>Coeficientes informados (equação publicada no experimento de referência).</p>
          )}
        </Passo>

        <Passo {...p(2)} titulo="Função objetivo (lucro)" resumo={`Pn/Pm = ${num(r.relacao_preco, 2)}`}>
          <Tex bloco>{lx.L_geral}</Tex>
          <p>
            Com <Tex>{`P_m = ${num(r.pm, 4)}`}</Tex> R$/kg de grão e <Tex>{`P_n = ${num(r.pn, 4)}`}</Tex> R$/kg de N
            (ureia a {brl(e.preco_ureia_tonelada, 0)}/t com {num(e.teor_n_ureia * 100, 0)}% de N):
          </p>
          <Tex bloco>{`L(N) = ${lx.L}`}</Tex>
          <p className="sutil">
            Relação de preços <Tex>{`P_n/P_m = ${num(r.relacao_preco, 2)}`}</Tex>: cada kg de N só se paga se gerar
            mais de {num(r.relacao_preco, 1)} kg de grão.
          </p>
        </Passo>

        <Passo {...p(3)} titulo="Domínio" resumo={`N ∈ [${num(e.dose_min, 0)}, ${num(e.dose_max, 0)}] kg/ha`}>
          <Tex bloco>{`N \\in [${num(e.dose_min, 0)},\\ ${num(e.dose_max, 0)}]\\ \\text{kg/ha}`}</Tex>
          <p>
            Intervalo fechado e limitado à faixa testada no experimento (fora dela a curva seria extrapolação). Como
            L é contínua num intervalo fechado, o <strong>Teorema de Weierstrass</strong> garante que existe máximo
            global — ele está num ponto crítico interior ou numa das fronteiras.
          </p>
        </Passo>

        <Passo {...p(4)} titulo="1ª derivada: pontos críticos" resumo={resumoCritico}>
          <Tex bloco>{`${lx.dL_geral} \\;\\Rightarrow\\; L'(N) = ${lx.dL}`}</Tex>
          {o.dose_mee_irrestrita != null ? (
            <>
              <Tex bloco>{`L'(N)=0 \\;\\Rightarrow\\; ${lx.Nstar_geral}`}</Tex>
              {lx.Nstar_num && <Tex bloco>{lx.Nstar_num}</Tex>}
              <p>
                {criticos.length
                  ? "O ponto crítico está dentro do domínio."
                  : "O ponto crítico está fora do domínio, então não é candidato."}
              </p>
            </>
          ) : (
            <p>
              <Tex>{"L'(N)"}</Tex> é constante e não se anula: <strong>não há ponto crítico</strong>. {t1?.conclusao}.
            </p>
          )}
        </Passo>

        <Passo {...p(5)} titulo="2ª derivada: concavidade" resumo={resumoConcav}>
          <Tex bloco>{`${lx.d2L_geral} = ${lx.d2L}`}</Tex>
          <p>
            {o.concavidade === "côncava" &&
              "L'' < 0 em todo o domínio: L é estritamente côncava, logo o ponto crítico é máximo local — e, por ser o único, máximo global."}
            {o.concavidade === "convexa" &&
              "L'' > 0: L é convexa, o ponto crítico é um MÍNIMO; o máximo só pode estar numa fronteira."}
            {o.concavidade === "linear" &&
              "L'' = 0: teste da 2ª derivada inconclusivo. Usa-se o sinal de L' (1ª derivada) e as fronteiras."}
          </p>
          {t1 && t1.ponto != null && (
            <p className="sutil">
              Teste da 1ª derivada: <Tex>{`L'(${num(t1.ponto - t1.h, 1)}) = ${num(t1.dL_esquerda, 4)}`}</Tex> e{" "}
              <Tex>{`L'(${num(t1.ponto + t1.h, 1)}) = ${num(t1.dL_direita, 4)}`}</Tex> → {t1.conclusao}.
            </p>
          )}
        </Passo>

        <Passo {...p(6)} titulo="Comparação dos candidatos" resumo={`máximo global em N = ${num(melhor.dose, 2)}`}>
          <table className="tabela">
            <thead>
              <tr><th>Candidato</th><th>N (kg/ha)</th><th>y(N) kg/ha</th><th>L(N) R$/ha</th><th>Classificação</th></tr>
            </thead>
            <tbody>
              {o.candidatos.map((c, i) => (
                <tr key={i} className={c === melhor ? "vencedor" : ""}>
                  <td>{c.tipo === "crítico" ? "ponto crítico" : "fronteira"}</td>
                  <td>{num(c.dose, 2)}</td>
                  <td>{num(c.produtividade, 0)}</td>
                  <td>{brl(c.lucro)}</td>
                  <td>{c === melhor ? "✔ máximo global" : c.classificacao || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Passo>

        <Passo {...p(7)} titulo="Interpretação" resumo={o.dose_met != null ? "ótimo econômico < ótimo técnico" : "ótimo na fronteira"}>
          {o.dose_met != null ? (
            <p>
              A dose de <strong>máxima produção</strong> (MET, onde <Tex>{"y'(N)=0"}</Tex>) seria{" "}
              {num(o.dose_met, 1)} kg/ha, mas a de <strong>máximo lucro</strong> é {num(o.dose_otima, 1)} kg/ha.
              Entre as duas, cada kg extra de N rende menos de {num(r.relacao_preco, 1)} kg de grão, ou seja, custa mais
              do que devolve. Por isso o ótimo econômico fica sempre abaixo do técnico quando o adubo tem preço.
            </p>
          ) : (
            <p>
              Sem retornos decrescentes na faixa testada, o lucro só cresce (ou só cai) com a dose. A recomendação é a
              fronteira — e indica que novos experimentos com doses maiores seriam necessários para achar o ótimo
              verdadeiro.
            </p>
          )}
        </Passo>
      </ol>
    </section>
  );
}
