import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "./api.js";
import Formulario, { lerPontos, pontosParaTexto } from "./components/Formulario.jsx";
import Recomendacao from "./components/Recomendacao.jsx";
import Grafico from "./components/Grafico.jsx";
import ComoEscolhida from "./components/ComoEscolhida.jsx";
import Sensibilidade from "./components/Sensibilidade.jsx";
import Historico from "./components/Historico.jsx";
import { aplicarCaso } from "./casos.js";

// O formulário começa zerado: o usuário escolhe um dos casos (cartões) ou digita os próprios dados.
// Só o teor de N da ureia (0,45) e os "outros custos" (0) têm valor, porque são opções avançadas.
const FORM_VAZIO = {
  nome: "",
  referencia_id: "",
  modelo: "coeficientes",
  a: "", b: "", c: "",
  pontosTexto: "", grau: 2,
  preco_milho_saca: "",
  preco_ureia_tonelada: "",
  teor_n_ureia: 0.45,
  dose_min: "", dose_max: "",
  area_ha: "",
  custo_fixo_ha: 0,
  dose_referencia: "",
};

function paraEntrada(f) {
  const n = (v) => (v === "" || v == null ? null : Number(v));
  const e = {
    nome: f.nome?.trim() || "Cenário sem nome",
    modelo: f.modelo,
    preco_milho_saca: n(f.preco_milho_saca),
    preco_ureia_tonelada: n(f.preco_ureia_tonelada),
    teor_n_ureia: n(f.teor_n_ureia),
    dose_min: n(f.dose_min),
    dose_max: n(f.dose_max),
    area_ha: n(f.area_ha),
    custo_fixo_ha: n(f.custo_fixo_ha) ?? 0,
    dose_referencia: n(f.dose_referencia),
    referencia_id: f.referencia_id && f.referencia_id !== "proprio" ? f.referencia_id : null,
  };
  if (f.modelo === "coeficientes") Object.assign(e, { a: n(f.a), b: n(f.b), c: n(f.c) });
  else Object.assign(e, { pontos: lerPontos(f.pontosTexto), grau: Number(f.grau) });
  return e;
}

function deEntrada(e) {
  return {
    ...FORM_VAZIO,
    ...e,
    a: e.a ?? "", b: e.b ?? "", c: e.c ?? "",
    pontosTexto: pontosParaTexto(e.pontos),
    grau: e.grau ?? 2,
    referencia_id: e.referencia_id ?? "proprio", // cenário salvo sem caso publicado = "Meus dados"
    dose_referencia: e.dose_referencia ?? "",
  };
}

const ABAS = [
  { id: "resultado", rotulo: "Recomendação", precisaRes: true },
  { id: "como", rotulo: "Como a solução foi escolhida", precisaRes: true },
  { id: "sens", rotulo: "Sensibilidade", precisaRes: true },
  { id: "hist", rotulo: "Cenários salvos", precisaRes: false },
];

export default function App() {
  const [form, setForm] = useState(FORM_VAZIO);
  const [referencias, setReferencias] = useState([]);
  const [res, setRes] = useState(null);
  const [historico, setHistorico] = useState([]);
  const [erro, setErro] = useState(null);
  const [info, setInfo] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [aba, setAba] = useState("resultado");
  // id do resultado que acabou de chegar: só ele ganha a animação de entrada.
  const [revelarId, setRevelarId] = useState(null);
  const trocarAba = (id) => { setRevelarId(null); setAba(id); };

  const recarregarHistorico = () => api.cenarios().then(setHistorico).catch(setErro);

  const personaRef = useRef(null);

  useEffect(() => {
    api.referencias().then(setReferencias).catch(setErro);
    recarregarHistorico();
    // fecha o cartão da persona ao clicar fora dele
    const fora = (ev) => {
      const el = personaRef.current;
      if (el?.open && !el.contains(ev.target)) el.open = false;
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, []);

  const calcular = async (f = form, abaFinal = "resultado") => {
    setErro(null); setInfo(null); setCarregando(true);
    try {
      const r = await api.calcular(paraEntrada(f));
      setRes(r);
      setRevelarId(r.id);
      setAba(abaFinal);
      recarregarHistorico();
    } catch (e) {
      setErro(e);
    } finally {
      setCarregando(false);
    }
  };

  // Atalho de demonstração: abrir a página com #demo-<id do caso>[-como|-sens|-hist][-foto]
  // já escolhe o caso e calcula. Ex.: http://localhost:8000/#demo-veloso2006_varzea
  // Serve de plano B na apresentação; "-foto" desliga as animações (capturas do relatório).
  useEffect(() => {
    const m = /^#demo-([a-z0-9_]+?)(?:-(como|sens|hist))?(-foto)?$/.exec(window.location.hash);
    if (!m || referencias.length === 0) return;
    const r = referencias.find((x) => x.id === m[1]);
    if (!r) return;
    if (m[3]) document.documentElement.classList.add("sem-animacao");
    const f = aplicarCaso(FORM_VAZIO, r);
    setForm(f);
    calcular(f, { como: "como", sens: "sens", hist: "hist" }[m[2]] ?? "resultado");
  }, [referencias]);

  const abrir = async (id) => {
    setErro(null);
    try {
      const c = await api.cenario(id);
      setForm(deEntrada(c.entrada));
      setRes({ id: c.id, entrada: c.entrada, ...c.resultado });
      setRevelarId(c.id);
      setAba("resultado");
    } catch (e) {
      setErro(e);
    }
  };

  const apagar = async (id) => {
    if (!window.confirm(`Apagar o cenário #${id}? Esta ação não pode ser desfeita.`)) return;
    try {
      await api.apagar(id);
      if (res?.id === id) setRes(null);
      recarregarHistorico();
    } catch (e) {
      setErro(e);
    }
  };

  const apagarTodos = async () => {
    const n = historico.length;
    if (!n) return;
    if (!window.confirm(`Apagar todos os ${n} cenários salvos? Esta ação não pode ser desfeita.

Dica: use "Exportar JSON" antes se quiser guardar uma cópia.`)) return;
    try {
      const r = await api.apagarTodos();
      setInfo(`${r.apagados} cenário(s) apagado(s). O resultado na tela continua disponível até você calcular de novo.`);
      recarregarHistorico();
    } catch (e) {
      setErro(e);
    }
  };

  const abaAtual = !res && aba !== "hist" ? "resultado" : aba;

  // Indicador da aba ativa: um só elemento que desliza (transform) até a aba escolhida.
  const abasRef = useRef(null);
  const [indicador, setIndicador] = useState(null);
  useLayoutEffect(() => {
    const posicionar = () => {
      const btn = abasRef.current?.querySelector('[aria-selected="true"]');
      if (btn) setIndicador((ant) => ({ x: btn.offsetLeft, w: btn.offsetWidth, animar: ant != null }));
    };
    posicionar();
    window.addEventListener("resize", posicionar);
    return () => window.removeEventListener("resize", posicionar);
  }, [abaAtual, historico.length]);

  return (
    <div className="app">
      <header className="cabecalho">
        <div className="marca">
          <svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" /><path d="M16 5c4.5 4.5 4.5 17.5 0 22c-4.5-4.5-4.5-17.5 0-22z" /></svg>
          <div>
            <h1>Dose Certa</h1>
            <p>Quanto nitrogênio colocar no milho para ganhar mais — não para produzir mais.</p>
          </div>
        </div>

        <details className="persona" ref={personaRef}>
          <summary>
            <span className="persona-avatar" aria-hidden="true">R</span>
            <span>
              <strong>Seu Raimundo</strong>
              <small>50 ha de milho · Paragominas (PA)</small>
            </span>
          </summary>
          <div className="persona-corpo">
            <p>
              Hoje aplica a dose “de costume” (~90 kg/ha de N) sem saber se o último saco de ureia se paga. Com o
              preço da ureia variando muito ao longo do ano, ele quer uma resposta simples:{" "}
              <em>quantos sacos comprar por hectare para ter o maior lucro?</em>
            </p>
            <ul className="metricas">
              <li><strong>Dose</strong> em kg de N e em sacos de ureia</li>
              <li><strong>Lucro</strong> por ha e na área toda</li>
              <li><strong>Justificativa</strong> matemática transparente</li>
            </ul>
          </div>
        </details>
      </header>

      {erro && (
        <div className="alerta erro" role="alert">
          <strong>{erro.message}</strong>
          {erro.detalhes?.length > 0 && erro.detalhes[0] !== erro.message && (
            <ul>{erro.detalhes.map((d, i) => <li key={i}>{d}</li>)}</ul>
          )}
          <button className="fechar" onClick={() => setErro(null)} aria-label="Fechar">×</button>
        </div>
      )}
      {info && (
        <div className="alerta ok" role="status">
          {info}
          <button className="fechar" onClick={() => setInfo(null)} aria-label="Fechar">×</button>
        </div>
      )}

      <main className="layout">
        <Formulario form={form} setForm={setForm} referencias={referencias} onCalcular={calcular} carregando={carregando}
          onLimpar={() => setForm(FORM_VAZIO)} />

        <div className="coluna-resultado">
          <nav className="abas-principais" role="tablist" ref={abasRef}>
            {indicador && (
              <span
                className={`abas-indicador ${indicador.animar ? "animar" : ""}`}
                aria-hidden="true"
                style={{ transform: `translateX(${indicador.x}px) scaleX(${indicador.w / 100})` }}
              />
            )}
            {ABAS.map((a) => (
              <button
                key={a.id}
                role="tab"
                aria-selected={abaAtual === a.id}
                className={abaAtual === a.id ? "ativa" : ""}
                disabled={a.precisaRes && !res}
                onClick={() => trocarAba(a.id)}
              >
                {a.rotulo}
                {a.id === "hist" && historico.length > 0 && <span className="contador">{historico.length}</span>}
              </button>
            ))}
          </nav>

          <div className={`aba-conteudo aba-${abaAtual}`} key={abaAtual}>
          {abaAtual === "resultado" &&
            (res ? (
              <>
                <Recomendacao res={res} revelar={revelarId === res.id} onVerComo={() => trocarAba("como")}>
                  <Grafico res={res} revelar={revelarId === res.id} />
                </Recomendacao>
              </>
            ) : (
              <div className="painel vazio">
                <svg className="vazio-ilustra" viewBox="0 0 120 80" aria-hidden="true">
                  <path d="M10 70 C 35 20, 70 10, 110 30" />
                  <circle cx="74" cy="16.5" r="5" />
                  <line x1="74" y1="22" x2="74" y2="70" />
                </svg>
                <p>Escolha um caso ao lado (ou informe os seus dados) e clique em <strong>Calcular dose ótima</strong>.</p>
                <p className="sutil">O cálculo usa derivadas (SymPy) para achar a dose em que o último kg de N ainda se paga.</p>
              </div>
            ))}
          {abaAtual === "como" && res && <ComoEscolhida res={res} />}
          {abaAtual === "sens" && res && <Sensibilidade res={res} />}
          {abaAtual === "hist" && (
            <Historico
              itens={historico}
              onAbrir={abrir}
              onApagar={apagar}
              onApagarTodos={apagarTodos}
              setErro={setErro}
              onImportado={(r) => {
                setInfo(`${r.importados} cenário(s) importado(s).${r.erros.length ? " Erros: " + r.erros.join("; ") : ""}`);
                recarregarHistorico();
              }}
            />
          )}
          </div>
        </div>
      </main>
    </div>
  );
}
