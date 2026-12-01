import { useRef } from "react";
import { api, brl, num } from "../api.js";

export default function Historico({ itens, onAbrir, onApagar, onApagarTodos, onImportado, setErro }) {
  const arquivo = useRef(null);

  const importar = async (ev) => {
    const f = ev.target.files?.[0];
    ev.target.value = "";
    if (!f) return;
    try {
      const dados = JSON.parse(await f.text());
      const corpo = Array.isArray(dados) ? { cenarios: dados } : dados;
      const r = await api.importar(corpo);
      onImportado(r);
    } catch (e) {
      setErro(e instanceof SyntaxError ? { message: "Arquivo não é um JSON válido." } : e);
    }
  };

  return (
    <section className="painel historico">
      <div className="hist-topo">
        <h2>Cenários salvos</h2>
        <div className="hist-acoes">
          <a className="btn-sec" href={api.urlExportar("json")} download>Exportar JSON</a>
          <a className="btn-sec" href={api.urlExportar("csv")} download>Exportar CSV</a>
          <button className="btn-sec" onClick={() => arquivo.current?.click()}>Importar JSON</button>
          <input ref={arquivo} type="file" accept="application/json,.json" hidden onChange={importar} />
          <button className="btn-sec perigo" onClick={onApagarTodos} disabled={itens.length === 0}>Apagar todos</button>
        </div>
      </div>
      {itens.length === 0 ? (
        <p className="sutil">Nenhum cenário ainda. Cada cálculo é salvo automaticamente no banco SQLite.</p>
      ) : (
        <table className="tabela">
          <thead>
            <tr><th>#</th><th>Cenário</th><th>Data</th><th>N* (kg/ha)</th><th>Lucro (R$/ha)</th><th></th></tr>
          </thead>
          <tbody>
            {itens.map((c) => (
              <tr key={c.id}>
                <td>{c.id}</td>
                <td>{c.nome}</td>
                <td>{new Date(c.criado_em).toLocaleString("pt-BR")}</td>
                <td>{num(c.dose_otima, 1)}</td>
                <td>{brl(c.lucro_ha, 0)}</td>
                <td className="acoes">
                  <button className="link" onClick={() => onAbrir(c.id)}>abrir</button>
                  <button className="link perigo" onClick={() => onApagar(c.id)}>apagar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
