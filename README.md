# Dose Certa — dose ótima de nitrogênio para o milho

Sistema full stack que calcula **quanto nitrogênio (N) aplicar no milho para obter o maior lucro**, não a maior produção. O back end monta a função lucro a partir de uma curva de resposta publicada (ou dos dados de campo do produtor) e a otimiza com **SymPy** pelos critérios da 1ª e da 2ª derivada, analisando também as fronteiras do domínio. O front end mostra a recomendação em unidades práticas (kg de N, sacos de ureia, R$), o gráfico, a análise de sensibilidade e a seção **"Como a solução foi escolhida"**, com a justificativa matemática passo a passo.

> Projeto do 2º bimestre de *Resolução Diferencial de Problemas* (Prof. Pedro Girotto), Ciência da Computação, CESUPA.
>
> **Autores:** Luan Piedade de Oliveira e João Paulo Oliveira Rodrigues.
>
> **Entregas:** [relatório em PDF](docs/relatorio.pdf) · [slides em PDF](docs/slides.pdf) · código neste repositório.

---

## Sumário
1. [Problema e modelo](#1-problema-e-modelo)
2. [Requisitos](#2-requisitos)
3. [Instalação e execução](#3-instalação-e-execução)
4. [Exemplos de uso](#4-exemplos-de-uso)
5. [Reproduzir os experimentos com SymPy](#5-reproduzir-os-experimentos-com-sympy)
6. [Importar e exportar dados](#6-importar-e-exportar-dados)
7. [Estrutura do projeto e do banco](#7-estrutura-do-projeto-e-do-banco)
8. [API](#8-api)
9. [Testes e logs](#9-testes-e-logs)
10. [Referências](#10-referências)
11. [Licença](#11-licença)

---

## 1. Problema e modelo

**Persona:** Seu Raimundo, produtor de milho em Paragominas (PA), com 50 ha. Ele aplica a dose "de costume" (~90 kg/ha de N) sem saber se o último saco de ureia se paga.

| Elemento | Definição |
|---|---|
| Variável de decisão | `N`: dose de nitrogênio (kg/ha) |
| Curva de resposta | `y(N) = a + bN − cN²` (kg de grão/ha), ajustada em experimentos de campo |
| Função objetivo | `L(N) = Pm·y(N) − Pn·N − CF` (R$/ha) |
| Parâmetros | `Pm` = preço do milho (R$/kg) · `Pn` = preço da ureia / 0,45 (R$/kg de N) · `CF` = outros custos |
| Domínio | `N ∈ [N_min, N_max]`, com `N_max ≤ maior dose testada` (sem extrapolar) |
| 1ª derivada | `L'(N) = Pm(b − 2cN) − Pn = 0  ⇒  N* = (b − Pn/Pm) / (2c)` |
| 2ª derivada | `L''(N) = −2c·Pm < 0` se `c > 0` → côncava → `N*` é máximo global |
| Fronteiras | Se `N*` sai do domínio, ou se `c ≤ 0` (resposta linear ou convexa), o ótimo fica em `N_min` ou `N_max` (Teorema de Weierstrass) |
| Sensibilidade | `∂N*/∂Pn = −1/(2c·Pm) < 0` e `∂N*/∂Pm = Pn/(2c·Pm²) > 0` |

**Validação:** com a curva publicada por Veloso et al. (2006), o sistema calcula a dose de máxima produtividade em **180,41 kg/ha** com **10.445,9 kg/ha**. O artigo reporta **180 kg/ha** e **10.446 kg/ha**.

## 2. Requisitos

- **Python 3.11+** (testado com 3.13)
- **Node.js 18+** (testado com 26), necessário só para compilar o front end
- Sistemas: Windows, Linux ou macOS

Dependências Python: `fastapi`, `uvicorn`, `sympy`, `pydantic` (`backend/requirements.txt`).
Dependências de desenvolvimento: `pytest`, `httpx` (`backend/requirements-dev.txt`).
Front end: `react`, `react-dom`, `katex` e `vite` (`frontend/package.json`).

## 3. Instalação e execução

**Jeito rápido (Windows):** com o Python instalado, dê dois cliques em `iniciar.bat`. Ele cria o ambiente, instala as dependências na primeira vez e abre o sistema no navegador. Se você recebeu o projeto em `.zip`, o front end já vem compilado em `frontend/dist`, então não precisa do Node.

**Passo a passo (qualquer sistema):**

```bash
git clone <url-do-repositorio>
cd otimiza-adubo

# 1) Back end
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux/macOS:
source .venv/bin/activate
pip install -r backend/requirements.txt -r backend/requirements-dev.txt

# 2) Front end (compila para frontend/dist, que o FastAPI serve)
cd frontend
npm install
npm run build
cd ..

# 3) Rodar tudo num só comando
uvicorn app.main:app --app-dir backend --port 8000
```

Abra **http://localhost:8000**. A documentação interativa da API fica em **http://localhost:8000/docs**.

**Modo desenvolvimento** (com recarga automática do front): rode o `uvicorn` acima com `--reload` e, em outro terminal, `cd frontend && npm run dev`. Depois abra http://localhost:5173. O Vite redireciona `/api` para a porta 8000.

## 4. Exemplos de uso

### Pela interface
1. O formulário abre vazio. Clique num dos cartões de caso: **Piracicaba** (curva com pico), **Paragominas** (reta) ou **Belterra** (3 médias medidas). Cada cartão mostra o formato da curva, e o nome completo do experimento aparece ao passar o mouse. O caso preenche a curva e as doses; preços, área e dose atual só são preenchidos se estiverem vazios. O link **Limpar** zera tudo.
2. Para usar dados próprios, clique em **Meus dados** e escolha **Equação** (digite a, b e c) ou **Pontos medidos** (uma linha por média, no formato `dose;produtividade`, por exemplo `60;4303,1`, e o tipo de ajuste: quadrático ou linear).
3. Informe o preço do milho (R$/saca de 60 kg), o preço da ureia (R$/t), a área e a dose que usa hoje.
4. Clique em **Calcular dose ótima**. O resultado aparece em abas:
   - **Recomendação:** dose, sacos de ureia, lucro, ganho em relação à dose atual e o gráfico interativo;
   - **Como a solução foi escolhida:** os 7 passos da justificativa matemática, cada um com o resultado no título e as contas ao clicar (ou em "Expandir tudo");
   - **Sensibilidade:** derivadas parciais de N\* e tabela de cenários de preço (alternando entre ureia e milho);
   - **Cenários salvos:** histórico, com exportação e importação.
5. Dicas de cada campo aparecem no ícone **i**; o contexto da persona fica no cartão do canto superior direito.

### Pela API (curl)
```bash
curl -X POST http://localhost:8000/api/calcular \
  -H "Content-Type: application/json" \
  -d '{"nome":"Talhão 3","modelo":"coeficientes","a":7155.3,"b":36.479,"c":0.1011,
       "preco_milho_saca":59.87,"preco_ureia_tonelada":3000,
       "dose_min":0,"dose_max":200,"area_ha":50,"dose_referencia":90}'
```
Resposta, resumida:
```json
{
  "id": 1,
  "otimizacao": { "dose_otima": 147.37, "lucro_otimo": 9330.67, "tipo_otimo": "interior",
                   "concavidade": "côncava", "dose_met": 180.41, "faixa_tolerancia": [115.4, 179.3] },
  "resumo": { "ureia_kg_ha": 327.5, "sacos_ureia_50kg_ha": 6.55, "ganho_vs_referencia_ha": 332.01 }
}
```

Com dados de campo, o sistema faz o ajuste por mínimos quadrados:
```json
{"modelo":"pontos","grau":1,"pontos":[[0,4208.4],[60,4303.1],[180,5875.3]],
 "preco_milho_saca":59.87,"preco_ureia_tonelada":3000,"dose_min":0,"dose_max":180}
```

## 5. Reproduzir os experimentos com SymPy

O script abaixo refaz toda a análise, usando só SymPy e o módulo `app/modelo.py`:

```bash
cd backend
python scripts/reproduzir_sympy.py                       # preços padrão
python scripts/reproduzir_sympy.py --milho 65 --ureia 3500   # outros preços
```

Ele imprime:
1. **A derivação simbólica geral**: `L(N)`, `L'(N)`, `L''(N)`, `N*` em forma fechada, a dose de máxima eficiência técnica (MET), a diferença `N_MET − N*` e as derivadas parciais de `N*` em relação aos preços.
2. **A validação com os três experimentos reais** (`backend/dados/referencias.json`): compara a MET calculada com a publicada e calcula o ótimo econômico. Mostra também por que os dados de Belterra-PA não têm máximo interior (o ajuste quadrático sai convexo).
3. **A tabela de sensibilidade**, com os preços da ureia e do milho variando de −30% a +30%.

Os resultados ficam gravados em `backend/scripts/saida_validacao.json`, para usar no relatório.

Também dá para experimentar direto num terminal Python:
```python
import sympy as sp
N, a, b, c, Pm, Pn = sp.symbols("N a b c P_m P_n", real=True)
L = Pm*(a + b*N - c*N**2) - Pn*N
sp.solve(sp.diff(L, N), N)          # [(P_m*b - P_n)/(2*P_m*c)]
sp.diff(L, N, 2)                    # -2*P_m*c
```

## 6. Importar e exportar dados

| Ação | Como |
|---|---|
| Exportar todos os cenários (JSON) | botão **Exportar JSON** ou `GET /api/cenarios/exportar?formato=json` |
| Exportar resumo (CSV, separador `;`, abre no Excel) | botão **Exportar CSV** ou `GET /api/cenarios/exportar?formato=csv` |
| Importar cenários | botão **Importar JSON** ou `POST /api/cenarios/importar` |
| Apagar todos os cenários | botão **Apagar todos** (pede confirmação) ou `DELETE /api/cenarios` |

O JSON exportado tem o formato `{"cenarios": [ <entrada>, ... ]}`, em que cada `<entrada>` segue o mesmo formato do `POST /api/calcular`. Na importação, cada cenário é **recalculado** (não se confia em resultados antigos) e salvo no banco. Se algum cenário tiver erro, os demais são importados assim mesmo e a resposta lista o que falhou. Como o arquivo exportado pode ser importado de volta, ele também serve de backup.

Para **acrescentar um experimento de referência**, inclua um objeto em `backend/dados/referencias.json`, com `tipo: "coeficientes"` (a, b, c) ou `tipo: "pontos"` (lista `[dose, produtividade]`).

## 7. Estrutura do projeto e do banco

```
otimiza-adubo/
├── backend/
│   ├── app/
│   │   ├── modelo.py        # modelo matemático (SymPy): ajuste, otimização, sensibilidade
│   │   ├── servico.py       # orquestra entrada → modelo → resposta
│   │   ├── schemas.py       # validação das entradas (Pydantic)
│   │   ├── db.py            # persistência SQLite
│   │   ├── logs.py          # logs em console + arquivo rotativo
│   │   └── main.py          # rotas FastAPI, tratamento de erros, serve o front
│   ├── dados/
│   │   ├── referencias.json # experimentos publicados (dados reais)
│   │   └── adubo.db         # banco SQLite (criado na 1ª execução)
│   ├── scripts/reproduzir_sympy.py
│   ├── tests/               # pytest: modelo e API
│   └── logs/app.log         # criado na 1ª execução
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── api.js
│   │   ├── casos.js         # casos publicados e valores padrão
│   │   └── components/      # Formulario, Casos, Recomendacao, Grafico, ComoEscolhida, Sensibilidade, Historico, Dica
│   └── dist/                # build de produção (npm run build)
├── docs/
│   ├── relatorio.pdf        # relatório final (10 páginas)
│   └── slides.pdf           # slides da apresentação
└── README.md
```

**Banco (SQLite, `backend/dados/adubo.db`)**, tabela `cenarios`:

| coluna | tipo | descrição |
|---|---|---|
| `id` | INTEGER PK | identificador |
| `criado_em` | TEXT | data/hora ISO 8601 (UTC) |
| `nome` | TEXT | nome do cenário |
| `modelo` | TEXT | `coeficientes` ou `pontos` |
| `dose_otima` | REAL | N* (kg/ha) |
| `lucro_ha` | REAL | L(N*) (R$/ha) |
| `produtividade` | REAL | y(N*) (kg/ha) |
| `tipo_otimo` | TEXT | `interior` ou `fronteira` |
| `entrada_json` | TEXT | entrada completa (JSON) |
| `resultado_json` | TEXT | resultado completo (JSON) |

O caminho do banco pode ser trocado pela variável de ambiente `ADUBO_DB`, e a pasta de logs pela `ADUBO_LOG_DIR`.

## 8. API

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/saude` | verificação de funcionamento |
| GET | `/api/referencias` | experimentos publicados disponíveis |
| POST | `/api/calcular?salvar=true` | calcula e (por padrão) salva um cenário |
| GET | `/api/cenarios` | lista os cenários salvos |
| GET | `/api/cenarios/{id}` | detalhes de um cenário |
| DELETE | `/api/cenarios/{id}` | apaga um cenário |
| DELETE | `/api/cenarios` | apaga todos os cenários salvos (responde quantos foram apagados) |
| GET | `/api/cenarios/exportar?formato=json\|csv` | exporta |
| POST | `/api/cenarios/importar` | importa (JSON) |

Os erros voltam sempre no formato `{"erro": "...", "detalhes": ["..."]}`:
- **422** para entrada inválida (preço ≤ 0, domínio invertido, poucos pontos, produção sem adubo `a` negativa, curva que prevê colheita negativa em alguma dose do domínio, etc.);
- **404** para cenário inexistente;
- **500** para erro inesperado, que também é registrado com o stack trace no log.

## 9. Testes e logs

```bash
cd backend
python -m pytest -q
```
São 42 testes. Eles verificam a reprodução do resultado do artigo, a forma fechada de N\*, os sinais de L' e L'', os casos de fronteira (resposta linear, curva convexa, ponto crítico fora do domínio), a invariância à razão de preços, o ajuste por mínimos quadrados, a recusa de curvas sem sentido agronômico (`a` negativo, colheita negativa nas pontas ou no vértice, `b` negativo com aviso), a validação de entradas e o fluxo completo da API (calcular, listar, exportar, importar, apagar um e apagar todos).

Os logs vão para o console e para `backend/logs/app.log` (arquivo rotativo de 1 MB, com 3 backups). Cada requisição registra método, rota, status e tempo, e cada otimização registra N\*, L\*, o tipo do ótimo e a concavidade.

## 10. Referências

- VELOSO, M. E. da C. et al. Nitrogênio na cultura do milho cultivada em solo de várzea. In: REUNIÃO BRASILEIRA DE FERTILIDADE DO SOLO E NUTRIÇÃO DE PLANTAS, 27., 2006, Bonito, MS. *Anais*. Dourados: Embrapa Agropecuária Oeste, 2006. Disponível em: https://www.alice.cnptia.embrapa.br/alice/handle/doc/1172774
- BRASIL, E. C.; CRAVO, M. da S.; ASSUNÇÃO, E. A. Doses e épocas de aplicação da adubação nitrogenada sobre a produção de milho cultivado em latossolo amarelo distrófico. In: FERTBIO 2010, Guarapari. *Anais*. Viçosa: SBCS, 2010. Disponível em: https://www.alice.cnptia.embrapa.br/alice/handle/doc/882956
- VELOSO, C. A. C. et al. Comportamento do milho em função da densidade populacional e da adubação nitrogenada no Oeste Paraense. In: CONGRESSO NACIONAL DE MILHO E SORGO, 31., 2016, Bento Gonçalves. *Anais*. Sete Lagoas: ABMS, 2016. p. 438-443. Disponível em: https://www.alice.cnptia.embrapa.br/alice/handle/doc/1059783
- Preço do milho: Agrolink, cotação de Paragominas-PA (R$ 59,87/sc, 16/11/2026). Preço da ureia: referência ajustável. Veja a discussão no relatório.

## 11. Licença

MIT. Veja [LICENSE](LICENSE).
