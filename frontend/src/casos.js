// Regras para preencher o formulário a partir de um caso publicado
// (usadas pelos cartões do formulário e pelo atalho de demonstração #demo-<id>).

// Preços de referência (nov/2026), área e dose atual da persona. Só entram nos
// campos que ainda estão vazios: o que o usuário já digitou não é sobrescrito.
export const PADRAO_AO_ESCOLHER = { preco_milho_saca: 59.87, preco_ureia_tonelada: 3000, area_ha: 50, dose_referencia: 90 };

const vazio = (v) => v === "" || v == null;

export const pontosParaTexto = (pts) => (pts || []).map(([x, y]) => `${x};${y}`).join("\n");

export function aplicarCaso(form, r) {
  const padrao = Object.fromEntries(
    Object.entries(PADRAO_AO_ESCOLHER).map(([k, v]) => [k, vazio(form[k]) ? v : form[k]])
  );
  return {
    ...form,
    ...padrao,
    referencia_id: r.id,
    nome: r.titulo,
    modelo: r.tipo,
    a: r.a ?? "",
    b: r.b ?? "",
    c: r.c ?? "",
    pontosTexto: pontosParaTexto(r.pontos),
    grau: r.grau ?? 2,
    dose_min: r.dose_min,
    dose_max: r.dose_max,
  };
}
