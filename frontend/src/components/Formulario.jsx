import { useState } from "react";
import Seg from "./Seg.jsx";
import Dica from "./Dica.jsx";
import Casos from "./Casos.jsx";
import { num } from "../api.js";
import { aplicarCaso, pontosParaTexto } from "../casos.js";

export { pontosParaTexto };

const pontosLidos = (texto) => {
  try {
    return lerPontos(texto);
  } catch {
    return [];
  }
};

// Converte "0;4208,4\n60;4303,1" (ou com tab/espaço) em [[0,4208.4],[60,4303.1]]
export function lerPontos(texto) {
  const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return linhas.map((l, i) => {
    const partes = l.split(/[;\t ]+/).filter(Boolean);
    if (partes.length !== 2) throw new Error(`Linha ${i + 1}: use "dose;produtividade".`);
    const [x, y] = partes.map((p) => Number(p.replace(",", ".")));
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`Linha ${i + 1}: número inválido.`);
    return [x, y];
  });
}

function validar(f) {
  const e = {};
  const pos = (k, rotulo) => {
    if (f[k] === "" || !(Number(f[k]) > 0)) e[k] = `${rotulo} deve ser maior que zero.`;
  };
  pos("preco_milho_saca", "Preço do milho");
  pos("preco_ureia_tonelada", "Preço da ureia");
  pos("area_ha", "Área");
  if (f.dose_min === "" || Number(f.dose_min) < 0) e.dose_min = "Dose mínima não pode ser negativa.";
  if (!(Number(f.dose_max) > Number(f.dose_min))) e.dose_max = "Dose máxima deve ser maior que a mínima.";
  if (!(Number(f.teor_n_ureia) > 0 && Number(f.teor_n_ureia) <= 1)) e.teor_n_ureia = "Use um valor entre 0 e 1 (ex.: 0,45).";
  if (f.modelo === "coeficientes") {
    ["a", "b", "c"].forEach((k) => {
      if (f[k] === "" || !Number.isFinite(Number(f[k]))) e[k] = "Obrigatório.";
    });
    if (!e.a && Number(f.a) < 0) e.a = "Não pode ser negativa.";
    if (!e.a && !e.b && !e.c && !e.dose_min && !e.dose_max) {
      const [a, b, c] = [f.a, f.b, f.c].map(Number);
      const y = (n) => a + b * n - c * n * n;
      const candidatos = [Number(f.dose_min), Number(f.dose_max)];
      if (c < 0) {
        const vertice = b / (2 * c);
        if (vertice > candidatos[0] && vertice < candidatos[1]) candidatos.push(vertice);
      }
      const pior = candidatos.reduce((p, n) => (y(n) < y(p) ? n : p));
      if (y(pior) < 0)
        e.curva = `Com esses coeficientes a curva prevê produção negativa na dose de ${Math.round(pior)} kg/ha. Confira a, b e c ou reduza a dose máxima.`;
    }
  } else {
    try {
      const pts = lerPontos(f.pontosTexto);
      const distintas = new Set(pts.map((p) => p[0])).size;
      if (pts.some(([x, y]) => x < 0 || y < 0)) e.pontosTexto = "Doses e produtividades não podem ser negativas.";
      else if (distintas < Number(f.grau) + 1) e.pontosTexto = `Informe pelo menos ${Number(f.grau) + 1} doses diferentes.`;
    } catch (err) {
      e.pontosTexto = err.message;
    }
  }
  return e;
}

// `sufixo` mostra a unidade dentro do campo (à direita), economizando uma linha de rótulo.
function Campo({ rotulo, dica, erro, unidade, sufixo, children }) {
  return (
    <label className={`campo ${erro ? "campo-erro" : ""}`}>
      <span className="campo-rotulo">
        {rotulo} {unidade && <em>{unidade}</em>}
        {dica && <Dica texto={dica} />}
      </span>
      {sufixo ? (
        <span className="campo-entrada">
          {children}
          <span className="campo-sufixo" aria-hidden="true">{sufixo}</span>
        </span>
      ) : children}
      {erro && <span className="campo-msg">{erro}</span>}
    </label>
  );
}

export default function Formulario({ form, setForm, referencias, onCalcular, carregando, onLimpar }) {
  const [erros, setErros] = useState({});
  const set = (k) => (ev) => setForm({ ...form, [k]: ev.target.value });

  // id de um experimento publicado, "proprio" (Meus dados) ou "" (nada escolhido ainda)
  const escolherCaso = (id) => {
    setErros({});
    const r = referencias.find((x) => x.id === id);
    if (!r) return setForm({ ...form, referencia_id: "proprio" });
    setForm(aplicarCaso(form, r));
  };

  const limpar = () => {
    setErros({});
    onLimpar();
  };

  const enviar = (ev) => {
    ev.preventDefault();
    const e = validar(form);
    setErros(e);
    if (Object.keys(e).length) return;
    onCalcular();
  };

  return (
    // Cada etapa é um grupo: em telas altas o espaço que sobra é distribuído entre os grupos
    // (não entre um rótulo e o seu campo), e o botão fica no pé do painel.
    <form className="painel formulario" onSubmit={enviar} noValidate>
      <div className="form-grupo">
      <h2>
        <span className="etapa">1</span>Dados da lavoura
        <button type="button" className="limpar" onClick={limpar}>Limpar</button>
      </h2>

      <Casos referencias={referencias} valor={form.referencia_id} onEscolher={escolherCaso} />

      {/* equação ou pontos: só faz sentido escolher quando o usuário marcou "Meus dados" */}
      {form.referencia_id === "proprio" && (
        <Seg rotulo="Como informar a curva" valor={form.modelo}
          opcoes={[["coeficientes", "Equação"], ["pontos", "Pontos medidos"]]}
          onMudar={(k) => setForm({ ...form, modelo: k })} />
      )}

      {form.modelo === "coeficientes" ? (
        <>
        <p className="formula-mini">y(N) = a + b·N − c·N²</p>
        <div className="grade3">
          <Campo rotulo="a" dica="produção sem N, em kg/ha" erro={erros.a}>
            <input type="number" step="any" value={form.a} onChange={set("a")} />
          </Campo>
          <Campo rotulo="b" dica="resposta inicial, em kg de grão por kg de N" erro={erros.b}>
            <input type="number" step="any" value={form.b} onChange={set("b")} />
          </Campo>
          <Campo rotulo="c" dica="curvatura, em kg/ha/(kg)². Use 0 para resposta linear" erro={erros.c}>
            <input type="number" step="any" value={form.c} onChange={set("c")} />
          </Campo>
        </div>
        {erros.curva && <p className="campo-msg" role="alert">{erros.curva}</p>}
        </>
      ) : referencias.some((r) => r.id === form.referencia_id) ? (
        // caso publicado com pontos medidos: resumo compacto (para editar, escolha "Meus dados")
        <div className="campo">
          <span className="campo-rotulo">
            Médias medidas <em>kg/ha · ajuste {Number(form.grau) === 1 ? "linear" : "quadrático"}</em>
          </span>
          <ul className="chips" aria-label="Dose de N e produtividade medida">
            {pontosLidos(form.pontosTexto).map(([x, y]) => (
              <li key={x}><b>{num(x, 0)}</b> → {num(y, 0)}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className={`campo ${erros.pontosTexto ? "campo-erro" : ""}`}>
          <span className="campo-rotulo">
            Dose ; produtividade
            <Dica texto="Uma linha por parcela ou média, no formato dose;produtividade, ambos em kg/ha. Ex.: 60;4303,1" />
            <Seg className="seg-mini" rotulo="Tipo de ajuste" valor={String(form.grau)}
              opcoes={[["2", "Quadrático"], ["1", "Linear"]]}
              onMudar={(g) => setForm({ ...form, grau: Number(g) })} />
          </span>
          <textarea rows={3} value={form.pontosTexto} onChange={set("pontosTexto")} spellCheck={false}
            aria-label="Pontos medidos: dose de N e produtividade, um por linha" />
          {erros.pontosTexto && <span className="campo-msg">{erros.pontosTexto}</span>}
        </div>
      )}
      </div>

      <div className="form-grupo">
      <h2><span className="etapa">2</span>Preços e área</h2>
      <div className="grade3 grade-precos">
        <Campo rotulo="Milho" sufixo="R$/sc" dica="preço da saca de 60 kg" erro={erros.preco_milho_saca}>
          <input type="number" step="any" value={form.preco_milho_saca} onChange={set("preco_milho_saca")} aria-label="Preço do milho em R$ por saca de 60 kg" />
        </Campo>
        <Campo rotulo="Ureia" sufixo="R$/t" dica="preço da tonelada de ureia" erro={erros.preco_ureia_tonelada}>
          <input type="number" step="any" value={form.preco_ureia_tonelada} onChange={set("preco_ureia_tonelada")} aria-label="Preço da ureia em R$ por tonelada" />
        </Campo>
        <Campo rotulo="Área" sufixo="ha" erro={erros.area_ha}>
          <input type="number" step="any" value={form.area_ha} onChange={set("area_ha")} aria-label="Área plantada em hectares" />
        </Campo>
      </div>
      </div>

      <div className="form-grupo">
      <h2><span className="etapa">3</span>Doses de N <em className="h2-unidade">kg/ha</em></h2>
      <div className="grade3">
        <Campo rotulo="Mínima" erro={erros.dose_min}>
          <input type="number" step="any" value={form.dose_min} onChange={set("dose_min")} aria-label="Dose mínima de N em kg por hectare" />
        </Campo>
        <Campo rotulo="Máxima" dica="até a maior dose testada no experimento" erro={erros.dose_max}>
          <input type="number" step="any" value={form.dose_max} onChange={set("dose_max")} aria-label="Dose máxima de N em kg por hectare" />
        </Campo>
        <Campo rotulo="Atual" dica="a dose que você usa hoje, para comparação">
          <input type="number" step="any" value={form.dose_referencia} onChange={set("dose_referencia")} aria-label="Dose atual de N em kg por hectare" />
        </Campo>
      </div>
      </div>

      <details className="avancado">
        <summary>Opções avançadas</summary>
        <div className="grade2">
          <Campo rotulo="Teor de N da ureia" dica="ureia comercial = 0,45" erro={erros.teor_n_ureia}>
            <input type="number" step="any" value={form.teor_n_ureia} onChange={set("teor_n_ureia")} />
          </Campo>
          <Campo rotulo="Outros custos" unidade="R$/ha" dica="não mudam a dose ótima">
            <input type="number" step="any" value={form.custo_fixo_ha} onChange={set("custo_fixo_ha")} />
          </Campo>
        </div>
        <Campo rotulo="Nome do cenário">
          <input type="text" maxLength={120} value={form.nome} onChange={set("nome")} />
        </Campo>
      </details>

      <button className="btn-principal" type="submit" disabled={carregando}>
        {carregando && <span className="giro" aria-hidden="true" />}
        {carregando ? "Calculando…" : "Calcular dose ótima"}
      </button>
    </form>
  );
}
