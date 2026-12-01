// Cliente HTTP da API. Todas as funções lançam Error com mensagem amigável.

async function req(caminho, opcoes = {}) {
  let resp;
  try {
    resp = await fetch(caminho, {
      headers: { "Content-Type": "application/json" },
      ...opcoes,
    });
  } catch {
    throw new Error("Não foi possível falar com o servidor. Ele está rodando?");
  }
  const tipo = resp.headers.get("content-type") || "";
  const corpo = tipo.includes("application/json") ? await resp.json() : await resp.text();
  if (!resp.ok) {
    const detalhes = corpo?.detalhes?.length ? corpo.detalhes : [corpo?.erro || corpo?.detail || `Erro ${resp.status}`];
    const e = new Error(corpo?.erro || corpo?.detail || `Erro ${resp.status}`);
    e.detalhes = detalhes;
    throw e;
  }
  return corpo;
}

export const api = {
  referencias: () => req("/api/referencias"),
  calcular: (entrada) => req("/api/calcular", { method: "POST", body: JSON.stringify(entrada) }),
  cenarios: () => req("/api/cenarios"),
  cenario: (id) => req(`/api/cenarios/${id}`),
  apagar: (id) => req(`/api/cenarios/${id}`, { method: "DELETE" }),
  apagarTodos: () => req("/api/cenarios", { method: "DELETE" }),
  importar: (dados) => req("/api/cenarios/importar", { method: "POST", body: JSON.stringify(dados) }),
  urlExportar: (formato) => `/api/cenarios/exportar?formato=${formato}`,
};

const nf = (d) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
export const num = (v, d = 1) => (v == null || Number.isNaN(v) ? "—" : nf(d).format(v));
export const brl = (v, d = 2) =>
  v == null || Number.isNaN(v)
    ? "—"
    : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
