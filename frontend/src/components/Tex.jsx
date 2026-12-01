import katex from "katex";

// Renderiza uma fórmula LaTeX (vinda do SymPy ou escrita à mão).
export default function Tex({ children, bloco = false }) {
  const html = katex.renderToString(String(children ?? ""), {
    displayMode: bloco,
    throwOnError: false,
    strict: "ignore",
  });
  return <span className={bloco ? "tex tex-bloco" : "tex"} dangerouslySetInnerHTML={{ __html: html }} />;
}
