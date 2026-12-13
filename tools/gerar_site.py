"""Gera index.html, projetos/*.html e curriculo.html a partir de conteudo.json.

Uso, na raiz do repositório:  python tools/gerar_site.py
Só usa a biblioteca padrão. Para mudar um texto ou incluir um projeto, edite
tools/conteudo.json e rode de novo; não edite os HTML gerados à mão.
"""
import html
import json
import struct
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
D = json.loads((RAIZ / 'tools' / 'conteudo.json').read_text(encoding='utf-8'))
TELAS = RAIZ / 'assets' / 'projetos'
PDF = 'assets/Curriculo_Israel_Magalhaes.pdf'
CATEGORIA = {c['id']: c['nome'] for c in D['categorias']}
SECOES = [('sobre', 'Sobre'), ('experiencia', 'Experiência'), ('projetos', 'Projetos'), ('contato', 'Contato')]
DESCRICAO = ('Analytics Engineer com foco em engenharia de dados e Business Intelligence: '
             'pipelines em Python e PostgreSQL, modelagem e Power BI. Currículo e projetos.')
FONTES = '''<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Play:wght@400;700&family=Source+Sans+3:wght@400;600&display=swap" rel="stylesheet">'''
ICONE_EXTERNO = ('<svg class="ext" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2h6v6M10 2 3 9" fill="none" '
                 'stroke="currentColor" stroke-width="1.5"/></svg><span class="sr"> (abre em nova aba)</span>')
esc = html.escape


# ---------- componentes ----------
def gravar(caminho, texto):
    destino = RAIZ / caminho
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(texto, encoding='utf-8', newline='\n')


def lista(itens, tag='ul'):
    return f'<{tag}>\n' + ''.join(f'  <li>{esc(i)}</li>\n' for i in itens) + f'</{tag}>\n'


def etiquetas(itens):
    return '<ul class="tags">' + ''.join(f'<li>{esc(i)}</li>' for i in itens) + '</ul>'


def externo(url, rotulo, classe=''):
    c = f' class="{classe}"' if classe else ''
    return f'<a{c} href="{esc(url)}" target="_blank" rel="noopener">{esc(rotulo)}{ICONE_EXTERNO}</a>'


def categorias(p):
    return ', '.join(CATEGORIA[c] for c in p['categorias'])


def tamanho(arquivo):
    """Largura e altura de um JPEG ou PNG, para reservar o espaço da imagem."""
    b = arquivo.read_bytes()
    if b[:4] == b'\x89PNG':
        return struct.unpack('>II', b[16:24])
    i = 2
    while i < len(b):
        marca, n = b[i + 1], struct.unpack('>H', b[i + 2:i + 4])[0]
        if 0xC0 <= marca <= 0xC3:
            a, l = struct.unpack('>HH', b[i + 5:i + 9])
            return l, a
        i += 2 + n
    raise ValueError(arquivo)


def imagem(raiz, arquivo, alt, sufixo=''):
    """Usa a versão leve (nome + sufixo .jpg), se houver, e declara as dimensões."""
    leve = TELAS / f'{Path(arquivo).stem}{sufixo}.jpg'
    leve = leve if leve.exists() else TELAS / arquivo
    l, a = tamanho(leve)
    return f'<img src="{raiz}assets/projetos/{leve.name}" alt="{esc(alt)}" width="{l}" height="{a}" loading="lazy">'


def cabeca(titulo, descricao, raiz, url, extra=''):
    return f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(titulo)}</title>
<meta name="description" content="{esc(descricao)}">
<meta name="theme-color" content="#0F1830">
<meta property="og:title" content="{esc(titulo)}">
<meta property="og:description" content="{esc(descricao)}">
<meta property="og:type" content="website">
<meta property="og:url" content="{url}">
<link rel="icon" href="{raiz}favicon.svg" type="image/svg+xml">
{FONTES}
<link rel="stylesheet" href="{raiz}styles.css">
{extra}</head>
'''


def barra(raiz, atual=None):
    """A mesma barra na página inicial (com painel aberto) e nas páginas de projeto."""
    base = f'{raiz}index.html' if raiz else ''
    itens = ''.join(
        f'<a href="{base}#{i}"{" aria-current=" + chr(34) + "true" + chr(34) if i == atual else ""}>{n}</a>'
        for i, n in SECOES)
    return f'''<a class="skip" href="#conteudo">Pular para o conteúdo</a>
<header class="bar">
  <div class="bar-inner">
    <a class="brand" href="{base or '#'}"><img src="{raiz}favicon.svg" alt="" width="28" height="28"><span>Israel Magalhães</span><span class="sr">, voltar ao início</span></a>
    <nav class="bar-nav" aria-label="Seções">{itens}</nav>
    <a class="btn bar-cv" href="{raiz}{PDF}" download>Baixar currículo</a>
  </div>
</header>
'''


def painel(id_, titulo, corpo, classe=''):
    return f'''<article class="panel{classe}" id="{id_}">
  <div class="panel-head">
    <h2 tabindex="-1">{titulo}</h2>
    <button type="button" class="close">Fechar</button>
  </div>
  <div class="panel-body">
{corpo}  </div>
</article>

'''


def cargos(itens):
    return ''.join(f'''<section class="job">
<h4>{esc(j['cargo'])}</h4>
<p class="where">{esc(j['onde'])}, {esc(j['periodo'])}</p>
{lista(j['itens'])}</section>
''' for j in itens)


def cartao(p):
    destaque = p['slug'] in ('gabinete-digital', 'cadastro-de-pessoas')
    foto = f'<span class="thumb">{imagem("", p["telas"][0]["arquivo"], "", "-mini")}</span>\n      ' if destaque else ''
    resultado = f'<p class="result">{esc(p["resultado"])}</p>\n      ' if p.get('resultado') else ''
    tem_demo = p['demo'] and p['demo_rotulo'] == 'Demo gratuita'
    demo = '<span>Com demo</span>' if tem_demo else ''
    dados = f'data-cat="{" ".join(p["categorias"])}" data-nome="{esc(p["nome"])}" data-curto="{esc(p["curto"])}" data-tech="{esc(",".join(p["tecnologias"]))}"'
    if p['demo']:
        dados += f' data-demo="{esc(p["demo"])}" data-demo-rotulo="{esc(p["demo_rotulo"])}"'
    return f'''  <li{' class="feature"' if destaque else ''} {dados}>
    <a class="card" href="projetos/{p['slug']}.html">
      {foto}<p class="cat">{esc(categorias(p))}</p>
      <h3>{esc(p['nome'])}</h3>
      <p class="desc">{esc(p['cartao'])}</p>
      {resultado}{etiquetas(p['tecnologias'][:4])}
      <p class="foot"><span class="go">Ver projeto</span>{demo}</p>
    </a>
  </li>
'''


# ---------- página inicial ----------
def pagina_inicial():
    f = D['formacao']
    competencias = ''.join(f'<dt>{esc(c["grupo"])}</dt><dd>{esc(c["itens"])}</dd>\n' for c in D['competencias'])
    sobre = f'''<p>{esc(D['resumo'])}</p>
<div class="actions"><a class="btn primary" href="{PDF}" download>Baixar currículo em PDF</a><a class="btn" href="#projetos">Ver projetos</a></div>
<h3>Competências</h3>
<dl class="skills">
{competencias}</dl>
<h3>Formação</h3>
<p>{esc(f['curso'])}<br><span class="muted">{esc(f['onde'])}, {esc(f['periodo'])}</span></p>
<h3>Idioma</h3>
<p>{esc(D['idioma'])}</p>
'''
    experiencia = (f'<h3>Experiência profissional</h3>\n{cargos(D["experiencia"])}'
                   f'<h3>Pesquisa e desenvolvimento</h3>\n{cargos(D["pesquisa"])}')
    filtros = '<button type="button" data-filter="todos" aria-pressed="true">Todos</button>' + ''.join(
        f'<button type="button" data-filter="{c["id"]}" aria-pressed="false">{esc(c["nome"])}</button>'
        for c in D['categorias'])
    n = len(D['projetos'])
    projetos = f'''<div class="filters" role="group" aria-label="Filtrar por categoria">{filtros}</div>
<p class="count" role="status">{n} projetos</p>
<ul class="cards">
{''.join(cartao(p) for p in D['projetos'])}</ul>
'''
    contato = f'''<p>Procuro oportunidades em engenharia de dados, analytics e BI. Estou em Serra, ES.</p>
<dl class="contacts">
  <div><dt>E-mail</dt><dd><a href="mailto:{D['email']}">{D['email']}</a></dd></div>
  <div><dt>LinkedIn</dt><dd>{externo(D['linkedin'], 'linkedin.com/in/israel-magalhaes')}</dd></div>
  <div><dt>GitHub</dt><dd>{externo(D['github'], 'github.com/IsraelMdc')}</dd></div>
</dl>
'''
    menu = ''.join(f'<a href="#{i}">{nome}</a>' for i, nome in SECOES)
    js = "<script>document.documentElement.className='js'</script>\n"
    gravar('index.html', cabeca('Israel Magalhães do Carmo, Analytics Engineer', DESCRICAO, '', D['site'], js) + f'''<body>
{barra('')}<canvas id="grafo" aria-hidden="true"></canvas>

<section class="hero" aria-label="Apresentação">
  <div class="hero-inner">
    <h1>Israel Magalhães do Carmo</h1>
    <ul class="role"><li>Analytics Engineer</li><li>Engenharia de Dados</li><li>Business Intelligence</li></ul>
    <p class="lead">Levo o dado da origem ao painel: pipelines em Python e PostgreSQL, modelagem e Power BI.</p>
    <nav class="menu" aria-label="Seções">{menu}</nav>
    <p class="hero-cv"><a class="btn primary" href="{PDF}" download>Baixar currículo</a></p>
    <p class="hint">Cada ponto do fundo é um projeto, uma categoria ou uma tecnologia. Selecione um para explorar.</p>
  </div>
</section>

<aside class="preview" id="previa" aria-label="Ponto selecionado no mapa" aria-live="polite" hidden></aside>

<main class="panels" id="conteudo">

{painel('sobre', 'Sobre', sobre)}{painel('experiencia', 'Experiência', experiencia)}{painel('projetos', 'Projetos', projetos, ' wide')}{painel('contato', 'Contato', contato)}</main>

<script src="script.js"></script>
</body>
</html>
''')


# ---------- páginas de projeto ----------
def pagina_projeto(p):
    acoes = externo(p['demo'], p['demo_rotulo'], 'btn primary') if p['demo'] else ''
    acoes += ''.join(externo(l['url'], l['rotulo'], 'btn') for l in p['links'])
    acoes = f'<div class="actions">{acoes}</div>\n' if acoes else ''
    numeros = ''
    if p['numeros']:
        numeros = '<dl class="stats">\n' + ''.join(
            f'<div><dt>{esc(x["rotulo"])}</dt><dd{"" if x["valor"][0].isdigit() else " class=" + chr(34) + "word" + chr(34)}>{esc(x["valor"])}</dd></div>\n'
            for x in p['numeros']) + '</dl>\n'
    secoes = ''
    for s in p['secoes']:
        corpo = ''.join(f'<p>{esc(i)}</p>\n' for i in s['itens']) if s['tipo'] == 'p' else lista(s['itens'], s['tipo'])
        secoes += f'<section>\n<h2>{esc(s["titulo"])}</h2>\n{corpo}</section>\n'
    telas = ''
    if p['telas']:
        telas = '<section>\n<h2>Telas</h2>\n<div class="shots">\n' + ''.join(
            f'<figure><a href="../assets/projetos/{t["arquivo"]}">{imagem("../", t["arquivo"], t["legenda"])}</a>'
            f'<figcaption>{esc(t["legenda"])}</figcaption></figure>\n' for t in p['telas']) + '</div>\n</section>\n'
    gravar(f'projetos/{p["slug"]}.html',
           cabeca(f'{p["nome"]} | Israel Magalhães', p['cartao'], '../', f'{D["site"]}projetos/{p["slug"]}.html') + f'''<body class="page">
{barra('../', 'projetos')}<main class="panels" id="conteudo" tabindex="-1">
<article class="panel wide project">
  <p class="cat">{esc(categorias(p))}</p>
  <h1>{esc(p['nome'])}</h1>
  <p class="meta">{esc(p['subtitulo'])}. {esc(p['papel'])}</p>
  <p class="lead">{esc(p['resumo'])}</p>
  {acoes}<p class="note">{esc(p['nota'])}</p>
  {numeros}{secoes}<section>
<h2>Tecnologias</h2>
{etiquetas(p['tecnologias'])}
</section>
{telas}  <p class="back"><a class="btn" href="../index.html#projetos">Voltar aos projetos</a></p>
</article>
</main>
</body>
</html>
''')


# ---------- currículo para impressão (origem do PDF) ----------
def curriculo():
    def blocos(itens):
        return ''.join(f'<div class="job"><p class="jt"><span><b>{esc(j["cargo"])}</b>, {esc(j["onde"])}</span>'
                       f'<span class="per">{esc(j["periodo"])}</span></p>{lista(j["itens"])}</div>\n' for j in itens)
    f, site, email = D['formacao'], D['site'], D['email']
    gravar('curriculo.html', f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Currículo de Israel Magalhães do Carmo</title>
{FONTES}
<style>
@page {{ size: A4; margin: 10mm 14mm; }}
body {{ font: 9.3pt/1.32 "Source Sans 3", "Segoe UI", sans-serif; color: #1B2340; max-width: 182mm; margin: 0 auto; padding: 8mm; }}
@media print {{ body {{ padding: 0; }} }}
h1 {{ font: 700 20pt "Play", sans-serif; margin: 0; }}
.role {{ font: 400 10.5pt "Play", sans-serif; color: #336791; margin: 2pt 0 4pt; }}
.contact {{ margin: 0 0 6pt; }}
a {{ color: #1B2340; }}
h2 {{ font: 700 11pt "Play", sans-serif; color: #336791; border-bottom: 1px solid #336791; margin: 8pt 0 4pt; padding-bottom: 1pt; break-after: avoid; }}
p {{ margin: 0 0 4pt; }}
ul {{ margin: 0 0 5pt; padding-left: 13pt; }}
li {{ margin-bottom: 1.5pt; }}
.job {{ break-inside: avoid; }}
.jt {{ display: flex; justify-content: space-between; gap: 10pt; margin-bottom: 2pt; }}
.per {{ white-space: nowrap; color: #56607A; }}
</style>
</head>
<body>
<h1>Israel Magalhães do Carmo</h1>
<p class="role">Analytics Engineer | Engenharia de Dados | Business Intelligence</p>
<p class="contact">Serra, ES | <a href="mailto:{email}">{email}</a> | <a href="{D['linkedin']}">linkedin.com/in/israel-magalhaes</a> | <a href="{D['github']}">github.com/IsraelMdc</a> | <a href="{site}">israelmdc.github.io</a></p>
<h2>Resumo profissional</h2>
<p>{esc(D['resumo'])}</p>
<h2>Experiência profissional</h2>
{blocos(D['experiencia'])}<h2>Pesquisa e desenvolvimento</h2>
{blocos(D['pesquisa'])}<h2>Competências técnicas</h2>
{''.join(f'<p><b>{esc(c["grupo"])}:</b> {esc(c["itens"])}</p>' for c in D['competencias'])}
<h2>Formação acadêmica</h2>
<p class="jt"><span><b>{esc(f['curso'])}</b>, {esc(f['onde'])}</span><span class="per">{esc(f['periodo'])}</span></p>
<h2>Idiomas</h2>
<p>{esc(D['idioma'])}</p>
</body>
</html>
''')


if __name__ == '__main__':
    pagina_inicial()
    for projeto in D['projetos']:
        pagina_projeto(projeto)
    curriculo()
    print(f'{len(D["projetos"])} projetos gerados')
