"""Gera index.html, projetos/*.html e curriculo.html a partir de conteudo.json.

Uso, na raiz do repositório:  python tools/gerar_site.py
Só usa a biblioteca padrão. Para mudar um texto ou incluir um projeto, edite
tools/conteudo.json e rode de novo; não edite os HTML gerados à mão.
"""
import hashlib
import html
import json
import re
import struct
import unicodedata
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
ESTADO = {'producao': 'Em produção', 'demo': 'Demonstração disponível', 'mvp': 'MVP', 'pesquisa': 'Pesquisa',
          'andamento': 'Em desenvolvimento', 'semdemo': 'Sem demonstração pública'}
ATUAL, PALAVRA = ' aria-current="true"', ' class="word"'


def esc(t):
    """Escapa o texto e mantém número e unidade na mesma linha."""
    return re.sub(r'(\d) (?=(?:s|ms|h|min|mil|MB|KB|px)\b)', '\\1\u00a0', html.escape(t))


# ---------- componentes ----------
def slug(t):
    """Nome de tecnologia em forma de endereço: 'Unity (C#)' vira 'unity-csharp'."""
    t = t.lower().replace('c++', 'cpp').replace('c#', 'csharp')
    t = unicodedata.normalize('NFD', t).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')


def gravar(caminho, texto):
    destino = RAIZ / caminho
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(texto, encoding='utf-8', newline='\n')


def versao(arquivo):
    """Muda com o conteúdo: evita HTML novo com CSS ou script antigo do cache."""
    b = (RAIZ / arquivo).read_bytes().replace(b'\r\n', b'\n')
    return f'{arquivo}?v={hashlib.sha256(b).hexdigest()[:8]}'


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


def imagem(raiz, arquivo, alt, sufixo='', preguicosa=True):
    """Usa a versão leve (nome + sufixo .jpg), se houver, e declara as dimensões."""
    leve = TELAS / f'{Path(arquivo).stem}{sufixo}.jpg'
    leve = leve if leve.exists() else TELAS / arquivo
    l, a = tamanho(leve)
    return f'<img src="{raiz}assets/projetos/{leve.name}" alt="{esc(alt)}" width="{l}" height="{a}"{" loading=" + chr(34) + "lazy" + chr(34) if preguicosa else ""}>'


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
<link rel="stylesheet" href="{raiz}{versao('styles.css')}">
{extra}</head>
'''


def barra(raiz, atual=None):
    """A mesma barra na página inicial e nas páginas de projeto."""
    base = f'{raiz}index.html' if raiz else ''
    itens = ''.join(
        f'<a href="{base}#{i}"{ATUAL if i == atual else ""}>{n}</a>' for i, n in SECOES)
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


def indicadores(itens, classe='stats'):
    """Números e reconhecimentos; valores em palavras ganham um tamanho menor."""
    if not itens:
        return ''
    return f'<dl class="{classe}">' + ''.join(
        f'<div><dt>{esc(x["rotulo"])}</dt><dd{"" if x["valor"][0].isdigit() else PALAVRA}>{esc(x["valor"])}</dd></div>'
        for x in itens) + '</dl>\n'


def estados(p):
    return '<span class="status">' + ''.join(
        f'<span class="st st-{e}">{ESTADO[e]}</span>' for e in p['estado']) + '</span>'


def cargos(itens):
    return '<ol class="timeline">\n' + ''.join(f'''<li class="job{' recent' if j.get('recente') else ''}">
<p class="when">{esc(j['periodo'])}</p>
<div class="what">
<h4>{esc(j['cargo'])}</h4>
<p class="where">{esc(j['onde'])}</p>
{indicadores(j.get('destaques'), 'facts')}{lista(j['itens'])}{etiquetas(j['tecnologias'])}
</div>
</li>
''' for j in itens) + '</ol>\n'


def miniatura(p, raiz):
    return f'<span class="thumb">{imagem(raiz, p["telas"][0]["arquivo"], "", "-mini")}</span>'


def dados_do_mapa(p):
    """O que o grafo e os filtros leem de cada cartão."""
    d = (f'data-slug="{p["slug"]}" data-cat="{" ".join(p["categorias"])}" data-nome="{esc(p["nome"])}" data-curto="{esc(p["curto"])}" '
         f'data-tech="{esc(",".join(p["tecnologias"]))}" data-tec="{" ".join(slug(t) for t in p["tecnologias"])}"')
    if p['demo']:
        d += f' data-demo="{esc(p["demo"])}" data-demo-rotulo="{esc(p["demo_rotulo"])}"'
    return d


def cartao_principal(p, primeiro):
    return f'''<li class="main{' first' if primeiro else ''}" {dados_do_mapa(p)}>
  <a class="card" href="projetos/{p['slug']}.html">
    {miniatura(p, '')}
    <div class="card-body">
      <p class="cat">{esc(categorias(p))}</p>
      <h4>{esc(p['nome'])}</h4>
      <p class="desc">{esc(p['cartao'])}</p>
      <p class="result">{esc(p['resultado'])}</p>
      {etiquetas(p['tecnologias'][:5])}
      <p class="foot">{estados(p)}<span class="go">Ver projeto</span></p>
    </div>
  </a>
</li>
'''


def cartao_compacto(p, raiz='', pasta='projetos/', nivel='h4'):
    """Projetos complementares e, nas páginas, projetos relacionados."""
    return f'''<li class="more" {dados_do_mapa(p) if not raiz else ''}>
  <a class="card compact" href="{pasta}{p['slug']}.html">
    {miniatura(p, raiz)}
    <div class="card-body">
      <p class="cat">{esc(categorias(p))}</p>
      <{nivel}>{esc(p['nome'])}</{nivel}>
      <p class="desc">{esc(p['cartao'])}</p>
      <p class="foot">{estados(p)}</p>
    </div>
  </a>
</li>
'''


# ---------- página inicial ----------
def mapa_em_lista():
    """A alternativa ao canvas: as mesmas relações, em texto e links."""
    def links(ps):
        return ', '.join(f'<a href="projetos/{p["slug"]}.html">{esc(p["curto"])}</a>' for p in ps)
    por_tec = {}
    for p in D['projetos']:
        for t in p['tecnologias']:
            por_tec.setdefault(t, []).append(p)
    cats = ''.join(
        f'<div><dt><a href="#projetos/{c["id"]}">{esc(c["nome"])}</a></dt>'
        f'<dd>{links([p for p in D["projetos"] if c["id"] in p["categorias"]])}</dd></div>\n' for c in D['categorias'])
    tecs = ''.join(
        f'<div><dt><a href="#projetos/tec-{slug(t)}">{esc(t)}</a></dt><dd>{links(ps)}</dd></div>\n'
        for t, ps in sorted(por_tec.items(), key=lambda x: (-len(x[1]), x[0].lower())))
    return f'''<p>As mesmas relações do mapa interativo, em texto: cada categoria e cada tecnologia, com os projetos em que aparecem.</p>
<h3>Categorias</h3>
<dl class="index">
{cats}</dl>
<h3>Tecnologias</h3>
<dl class="index">
{tecs}</dl>
'''


def pagina_inicial():
    f, a = D['formacao'], D['abertura']
    resumo = f'<p class="lead">{esc(D["apresentacao"][0])}</p>\n' + ''.join(f'<p>{esc(t)}</p>\n' for t in D['apresentacao'][1:])
    areas = ''.join(
        f'<li><a href="#projetos/{x["id"]}"><b>{esc(CATEGORIA[x["id"]])}</b><span>{esc(x["texto"])}</span></a></li>\n' for x in D['areas'])
    competencias = ''.join(f'<div><dt>{esc(c["grupo"])}</dt><dd>{etiquetas(c["etiquetas"])}</dd></div>\n' for c in D['competencias'])
    sobre = f'''{resumo}<div class="actions"><a class="btn primary" href="{PDF}" download>Baixar currículo em PDF</a><a class="btn" href="#experiencia">Ver experiência</a></div>
<h3>Áreas de atuação</h3>
<ul class="areas">
{areas}</ul>
<h3>Competências técnicas</h3>
<dl class="skills">
{competencias}</dl>
<div class="pair">
<section><h3>Formação</h3>
<p><b>{esc(f['curso'])}</b><br>{esc(f['onde'])}<br><span class="muted">{esc(f['periodo'])}</span></p></section>
<section><h3>Idiomas</h3>
<p>{esc(D['idioma'])}</p></section>
</div>
'''
    experiencia = (f'<h3>Experiência profissional</h3>\n{cargos(D["experiencia"])}'
                   f'<h3>Pesquisa e desenvolvimento</h3>\n{cargos(D["pesquisa"])}')
    filtros = '<button type="button" data-filter="todos" aria-pressed="true">Todos</button>' + ''.join(
        f'<button type="button" data-filter="{c["id"]}" aria-pressed="false">{esc(c["nome"])}</button>'
        for c in D['categorias'])
    principais = [p for p in D['projetos'] if p.get('principal')]
    outros = [p for p in D['projetos'] if not p.get('principal')]
    projetos = f'''<div class="filters" role="group" aria-label="Filtrar por categoria">{filtros}</div>
<p class="count"><span role="status">{len(D['projetos'])} projetos</span> <button type="button" class="clear" hidden>Limpar filtro</button></p>
<section class="group">
<h3>Principais</h3>
<ul class="cards">
{''.join(cartao_principal(p, i == 0) for i, p in enumerate(principais))}</ul>
</section>
<section class="group">
<h3>Outros projetos</h3>
<ul class="cards">
{''.join(cartao_compacto(p) for p in outros)}</ul>
</section>
'''
    contato = f'''<p class="lead">Procuro oportunidades em engenharia de dados, analytics e BI. Estou em Serra, ES.</p>
<dl class="contacts">
  <div><dt>E-mail</dt><dd><a href="mailto:{D['email']}">{D['email']}</a></dd></div>
  <div><dt>LinkedIn</dt><dd>{externo(D['linkedin'], 'linkedin.com/in/israel-magalhaes')}</dd></div>
  <div><dt>GitHub</dt><dd>{externo(D['github'], 'github.com/IsraelMdc')}</dd></div>
</dl>
'''
    js = "<script>document.documentElement.className='js'</script>\n"
    gravar('index.html', cabeca('Israel Magalhães do Carmo, Analytics Engineer', DESCRICAO, '', D['site'], js) + f'''<body>
{barra('')}<canvas id="grafo" aria-hidden="true"></canvas>

<section class="hero" aria-label="Apresentação">
  <div class="hero-inner">
    <h1>Israel Magalhães do Carmo</h1>
    <p class="role">{esc(a['cargo'])}</p>
    <p class="focus">{esc(a['especialidades'])}</p>
    {('<!-- ' if a.get('ocultar_proposta') else '') + '<p class="lead">' + esc(a['proposta']) + '</p>' + (' -->' if a.get('ocultar_proposta') else '')}
    <div class="actions"><a class="btn primary" href="#projetos">Explorar projetos</a><a class="btn" href="{PDF}" download>Baixar currículo</a></div>
    {indicadores(a['indicadores'], 'facts')}
    <p class="legend"><span>Mapa dos projetos:</span> <span class="k k-cat">categoria</span> <span class="k k-proj">projeto</span> <span class="k k-tech">tecnologia</span> <a href="#mapa">Ver como lista</a></p>
  </div>
</section>

<aside class="preview" id="previa" aria-label="Ponto selecionado no mapa" aria-live="polite" hidden></aside>

<main class="panels" id="conteudo">

{painel('sobre', 'Sobre', sobre, ' wide')}{painel('experiencia', 'Experiência', experiencia, ' wide')}{painel('projetos', 'Projetos', projetos, ' wide')}{painel('contato', 'Contato', contato)}{painel('mapa', 'Mapa em lista', mapa_em_lista(), ' wide')}</main>

<script src="{versao('script.js')}"></script>
</body>
</html>
''')


# ---------- páginas de projeto ----------
def secao(titulo, corpo, classe=''):
    return f'<section{classe}>\n<h2>{esc(titulo)}</h2>\n{corpo}</section>\n' if corpo else ''


def relacionados(p):
    """Os três projetos com mais tecnologias e categorias em comum."""
    def pontos(q):
        return len(set(p['tecnologias']) & set(q['tecnologias'])) + 3 * len(set(p['categorias']) & set(q['categorias']))
    outros = sorted((q for q in D['projetos'] if q is not p), key=lambda q: -pontos(q))
    return [q for q in outros if pontos(q)][:3]


def pagina_projeto(p):
    demo = externo(p['demo'], p['demo_rotulo'], 'btn primary') if p['demo'] else ''
    acoes = demo + ''.join(externo(l['url'], l['rotulo'], 'btn') for l in p['links'])
    acoes = f'<div class="actions">{acoes}</div>\n' if acoes else ''
    capa, *resto = p['telas']

    def figura(t, preguica=True):
        return (f'<figure><a href="../assets/projetos/{t["arquivo"]}">{imagem("../", t["arquivo"], t["legenda"], preguicosa=preguica)}'
                f'<span class="sr"> (abrir imagem ampliada)</span></a><figcaption>{esc(t["legenda"])}</figcaption></figure>\n')

    secoes = ''
    for s in p['secoes']:
        corpo = ''.join(f'<p>{esc(i)}</p>\n' for i in s['itens']) if s['tipo'] == 'p' else lista(s['itens'], s['tipo'])
        secoes += secao(s['titulo'], corpo)
    arquitetura = ''.join(f'<li><b>{esc(x["nome"])}</b><span>{esc(x["detalhe"])}</span></li>\n' for x in p.get('arquitetura', []))
    arquitetura = f'<ol class="flow">\n{arquitetura}</ol>\n' if arquitetura else ''
    decisoes = ''.join(
        f'<div><dt>{esc(x["escolha"])}</dt><dd>{esc(x["motivo"])}</dd>'
        + (f'<dd class="cost"><b>Custo:</b> {esc(x["custo"])}</dd>' if x.get('custo') else '') + '</div>\n'
        for x in p.get('decisoes', []))
    decisoes = f'<dl class="decisions">\n{decisoes}</dl>\n' if decisoes else ''
    tecs = '<ul class="tags">' + ''.join(
        f'<li><a href="../index.html#projetos/tec-{slug(t)}">{esc(t)}</a></li>' for t in p['tecnologias']) + '</ul>'
    cats = ', '.join(f'<a href="../index.html#projetos/{c}">{esc(CATEGORIA[c])}</a>' for c in p['categorias'])
    perto = ''.join(cartao_compacto(q, '../', '', 'h3') for q in relacionados(p))
    gravar(f'projetos/{p["slug"]}.html',
           cabeca(f'{p["nome"]} | Israel Magalhães', p['cartao'], '../', f'{D["site"]}projetos/{p["slug"]}.html') + f'''<body class="page">
{barra('../', 'projetos')}<main class="panels" id="conteudo" tabindex="-1">
<article class="panel wide project">
<header class="intro">
  <p class="cat">{estados(p)}</p>
  <h1>{esc(p['nome'])}</h1>
  <p class="sub">{esc(p['subtitulo'])}</p>
  <p class="lead">{esc(p['resumo'])}</p>
  {acoes}</header>
<div class="cover">{figura(capa, False)}</div>
<div class="columns">
<div class="main-col">
{secoes}</div>
<aside class="sheet" aria-label="Ficha do projeto">
<dl>
<div><dt>Participação</dt><dd>{esc(p['papel'])}</dd></div>
<div><dt>Categoria</dt><dd>{cats}</dd></div>
<div><dt>Tecnologias</dt><dd>{tecs}</dd></div>
<div><dt>Demonstração</dt><dd>{esc(p['nota'])}</dd></div>
</dl>
<p><a href="../index.html#no/{p['slug']}">Ver no mapa de projetos</a></p>
</aside>
</div>
{secao('Arquitetura', arquitetura)}{secao('Decisões técnicas', decisoes)}{secao(p.get('numeros_titulo', 'Resultados'), indicadores(p['numeros']))}{secao('Mais imagens', '<div class="shots">' + ''.join(figura(t) for t in resto) + '</div>' if resto else '')}{secao('Projetos relacionados', f'<ul class="cards">{chr(10)}{perto}</ul>{chr(10)}')}<p class="back"><a class="btn" href="../index.html#projetos">Voltar aos projetos</a></p>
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
