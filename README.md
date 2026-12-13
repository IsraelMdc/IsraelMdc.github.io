# Israel Magalhães do Carmo

Currículo e projetos, publicados em https://israelmdc.github.io/.

O site publicado é HTML, CSS e JavaScript puros, sem dependências. As páginas são geradas por um script Python que só usa a biblioteca padrão.

## Como editar

1. Mude os textos ou inclua um projeto em `tools/conteudo.json`.
2. Rode `python tools/gerar_site.py` na raiz do repositório.
3. Confira com `python -m http.server` em http://localhost:8000.

Não edite `index.html`, `curriculo.html` nem `projetos/*.html` à mão: o gerador os sobrescreve.

| Arquivo | O que é |
|---|---|
| `tools/conteudo.json` | Todos os textos: resumo, experiência, competências e projetos |
| `tools/gerar_site.py` | Monta as páginas |
| `styles.css` | Sistema visual; cores, fontes, espaços e durações ficam no topo |
| `script.js` | Painéis, filtros e o grafo, que é montado a partir dos cartões de projeto |
| `curriculo.html` | Versão para impressão, de onde sai o PDF em `assets/` (imprimir em A4 pelo navegador) |

Telas de projeto ficam em `assets/projetos/`. Se existir um `.jpg` com o mesmo nome do `.png`, a página mostra o `.jpg` e o clique abre o original. Todo projeto precisa de pelo menos uma imagem em `telas`: a primeira vira a miniatura do cartão, lida de `<nome>-mini.jpg` (640 px de largura).
