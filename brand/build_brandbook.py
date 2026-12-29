"""Gera brandbook.html a partir dos SVGs e de tokens.css. Uso: python3 brand/build_brandbook.py"""
import re
from pathlib import Path

import build_mascote as mascote

B = Path(__file__).parent
read = lambda n: (B / n).read_text().strip()
LOGO, ICON = read('planejei-logo-light.svg'), read('planejei-icon-light.svg')
G = {p.stem: p.read_text().strip() for p in (B / 'grafismos').glob('*.svg')}
UF = {t: read(f'ufmg-{t}.svg') for t in ('light', 'dark')}
INK, RED, OFF = '#141414', '#C8102E', '#F5F5F5'


def tint(s, ink, red): return s.replace(INK, '§').replace(RED, red).replace('§', ink)
def logo(ink=INK, red=RED): return tint(LOGO, ink, red)
def icon(ink=INK, red=RED): return tint(ICON, ink, red)
def word(ink=INK, red=RED): return logo(ink, red).replace('viewBox="0 0 479 118"', 'viewBox="119 0 360 118"')
def tlogo(t): return logo(OFF if t == 'dark' else INK)


IC = {'done': '<path d="M3 8.5L6.5 12L13 4.5"/>', 'open': '<circle cx="8" cy="8" r="5.5"/>',
      'lock': '<path d="M4 7.5h8v5.5h-8zM5.5 7.5V5a2.5 2.5 0 0 1 5 0v2.5"/>', 'check': '<path d="M8 3v6M8 12.4v.1"/>',
      'x': '<path d="M4 4L12 12M12 4L4 12"/>'}
def ic(k): return f'<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{IC[k]}</svg>'
def tag(k, t): return f'<span class="tag {k}">{ic(k)}{t}</span>'
def mat(c, n, k, t, h=60): return f'<div class="mat {"lk" if k == "lock" else ""}"><small>{c} · {h} h</small><b>{n}</b>{tag(k, t)}</div>'


pages = []
def page(html, dark=False, cls=''):
    n = len(pages) + 1
    pages.append(f'<section class="pg {"dk" if dark else ""} {cls}" data-theme="{"dark" if dark else "light"}">'
                 f'<div class="bar top"><span>Manual de marca · Planejei</span><i></i><span class="r">2026</span></div>{html}'
                 f'<div class="bar bot"><span>Identidade visual</span><i></i><span class="r">{n:02d}</span></div></section>')
def head(k, t, side=''): return f'<header class="hd"><div><p class="k">{k}</p><h2>{t}</h2></div>{f"<p class=side>{side}</p>" if side else ""}</header>'
def body(html, style): return f'<div class="bd" style="{style}">{html}</div>'
MINI = '<svg class="mini" viewBox="0 0 230 44"><path d="M8 30L56 14L104 30L152 14L214 14" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><g fill="currentColor"><circle cx="8" cy="30" r="7"/><circle cx="56" cy="14" r="7"/><circle cx="104" cy="30" r="7"/><circle cx="152" cy="14" r="7"/></g><circle cx="214" cy="14" r="10" fill="#C8102E"/></svg>'
sec = 0
def divider(t, d):
    global sec
    sec += 1
    page(f'<div class="ghost">{icon("#FFFFFF", "#FFFFFF")}</div><div class="div"><b class="num">{sec:02d}</b><div><p class="k">Seção {sec:02d}</p><h2>{t}</h2><p class="lead">{d}</p>{MINI}</div></div>', True)


# ---------- telas de estudo ----------
def nav(t): return f'<div class="nav"><span class="lg">{tlogo(t)}</span><span>Matérias</span><span class="on">Meu plano</span><span class="sp"></span><span class="ghostb">Entrar</span><span class="uf"><small>para cursos da</small>{UF[t]}</span></div>'
def home(t): return f'''<div class="site" data-theme="{t}">{nav(t).replace(' class="on"', '')}<div class="hero"><div><h1>O curso inteiro num só plano.</h1><p>Veja as matérias do seu curso na UFMG, simule os próximos semestres e receba sugestões para a área que você quer seguir.</p><span class="btn">Montar meu plano</span></div><div class="art">{G['fachada']}</div></div><div class="ft">Projeto independente, sem vínculo oficial com a UFMG.</div></div>'''
def plan(t): return f'''<div class="site" data-theme="{t}">{nav(t)}<div class="pl"><div class="ph"><div><h1>Meu plano</h1><p>Ciência da Computação · 2024</p></div><div class="tr">{G['trilha-progresso']}</div></div><div class="cols">
<div><h3>3º semestre</h3>{mat('DCC221', 'Estrutura de Dados', 'done', 'Concluída')}{mat('EST032', 'Probabilidade', 'done', 'Concluída')}{mat('DCC639', 'Álgebra Linear Computacional', 'done', 'Concluída')}</div>
<div><h3>4º semestre</h3>{mat('DCC206', 'Algoritmos I', 'open', 'Liberada')}{mat('DCC006', 'Organização de Computadores I', 'open', 'Liberada')}{mat('DCC129', 'Fundamentos da Teoria da Computação', 'open', 'Liberada')}</div>
<div><h3>5º semestre</h3>{mat('DCC207', 'Algoritmos II', 'lock', 'Falta DCC206')}{mat('DCC024', 'Linguagens de Programação', 'open', 'Liberada')}{mat('DCC080', 'Cibersegurança', 'check', 'Conferir pré-requisito')}</div></div></div></div>'''
def phone(t, inner): return f'<div class="phone" data-theme="{t}"><div class="scr">{inner}</div></div>'
def mob(t): return phone(t, f'<div class="mh"><span class="lg">{tlogo(t)}</span></div><h1>Meu plano</h1><p>4º semestre</p><div class="tr">{G["trilha-progresso"]}</div>{mat("DCC206", "Algoritmos I", "open", "Liberada")}{mat("DCC006", "Organização de Computadores I", "open", "Liberada")}{mat("DCC207", "Algoritmos II", "lock", "Falta DCC206")}<span class="btn">Adicionar matéria</span>')


# ---------- páginas ----------
page(f'''<div class="cover"><div><h1>Manual<br><em>de marca</em></h1><p class="lead">Identidade visual, voz e base de interface do site que ajuda estudantes da UFMG a planejar o curso.</p>
<dl><div><dt>Marca</dt><dd>Planejei</dd></div><div><dt>Território</dt><dd>Cursos da UFMG</dd></div><div><dt>Versão</dt><dd>2026 · v1.2</dd></div></dl></div>
<div class="cc"><div class="ci">{icon(OFF)}</div><div class="cw">{word(OFF)}</div><p>O curso inteiro num só plano.</p></div></div>''', True)

page(f'''<div class="intro"><div><h1>Apresen&shy;tação</h1>{MINI}</div><div class="card pad"><h3 class="big">Um manual curto para manter tudo com a mesma cara.</h3>
<p>O Planejei mostra as matérias do seu curso, deixa você simular os próximos semestres e sugere caminhos. A decisão é sempre de quem estuda.</p>
<p>Aqui estão a logo, as cores, a letra, os desenhos e o jeito de escrever. Consulte antes de criar uma tela, um post ou um adesivo.</p>
<ol class="toc">{''.join(f"<li><b>{i:02d}</b>{t}</li>" for i, t in enumerate(['Conceito', 'Cores', 'Tipografia', 'Logo', 'Grafismos', 'Mascote', 'Produto e interface', 'Tom de voz', 'Aplicações', 'Arquivos'], 1))}</ol></div></div>''')

divider('Conceito', 'Para que o Planejei existe e que ideias guiam o desenho e o texto.')
page(head('01 · Propósito', 'Planejar o curso com clareza') + body(f'''<div class="quote"><p>Ajudar estudantes da UFMG a enxergar o curso inteiro e a escolher as próximas matérias <em>com mais segurança.</em></p><div>{icon(OFF)}</div></div>
<div class="card pad"><h3>Clareza</h3><p>Pré-requisitos, carga e núcleos aparecem juntos, em palavras simples. Quando falta um dado, o site avisa.</p></div>
<div class="card pad"><h3>Autonomia</h3><p>O site recomenda matérias e explica o motivo. Quem monta o plano é a pessoa, no ritmo dela.</p></div>
<div class="card pad"><h3>Pertencimento</h3><p>As cores e o “n” cursivo lembram a UFMG. O Planejei continua sendo um projeto independente.</p></div>''', 'grid-template:1.7fr 1fr/repeat(3,1fr);font-size:24px'))

divider('Cores', 'Vermelho e preto vêm da UFMG. As outras cores têm uma função cada.')
def rgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def cmyk(h):
    if h == RED: return (0, 100, 100, 15)
    c = [v / 255 for v in rgb(h)]; k = 1 - max(c)
    return tuple(round(100 * (1 - v - k) / (1 - k)) for v in c) + (round(100 * k),)
def sw(n, h, d):
    lum = sum(a * b for a, b in zip((.3, .59, .11), rgb(h)))
    r, c = rgb(h), cmyk(h)
    return f'<div class="sw"><div style="background:{h};color:{"#141414" if lum > 140 else "#fff"}"><span>{n}</span><b>{h}</b></div><p>{d}</p><code>RGB {r[0]} {r[1]} {r[2]}<br>CMYK {c[0]} {c[1]} {c[2]} {c[3]}</code></div>'
page(head('02 · Paleta principal', 'Vermelho, tinta e concreto', 'O vermelho aparece pouco e sempre chama para algo: a marca, o botão principal, a próxima matéria.') + body(
    sw('Vermelho Planejei', RED, 'Marca, botão principal e próxima matéria') + sw('Tinta', INK, 'Títulos, textos e fundo do tema escuro') + sw('Concreto', '#625E5E', 'Texto de apoio e legendas') + sw('Parede', '#F5F4F4', 'Cartões e áreas de apoio') + sw('Branco', '#FFFFFF', 'Fundo do tema claro')
    + '<div class="card rule"><p><b>Um botão vermelho por tela.</b> Os outros ficam em contorno.</p><p><b>Vermelho não preenche áreas grandes</b> no site. Em cartaz e adesivo, pode.</p><p><b>CMYK é ponto de partida.</b> Peça prova de cor antes de imprimir.</p></div>', 'grid-template:1fr auto/repeat(5,1fr)'))

def th(t, n, rows):
    return f'<div class="theme" data-theme="{t}"><h3>{n}</h3>' + ''.join(f'<div style="background:{h};color:{c}"><span>{a}</span><code>{h}</code></div>' for a, h, c in rows) + '</div>'
def st(k, n, a, b): return f'<li>{tag(k, n)}<code>{a}</code><code>{b}</code></li>'
page(head('02 · Temas e estados', 'Claro e escuro, com o mesmo sentido', 'Todo texto tem contraste de pelo menos 4,5 para 1. Todo estado tem cor, ícone e palavra.') + body(
    th('light', 'Tema claro', [('Fundo', '#FFFFFF', INK), ('Cartão', '#F5F4F4', INK), ('Texto', INK, '#fff'), ('Apoio', '#625E5E', '#fff'), ('Marca', RED, '#fff'), ('Link e erro', RED, '#fff')])
    + th('dark', 'Tema escuro', [('Fundo', INK, '#fff'), ('Cartão', '#201F1F', '#fff'), ('Texto', OFF, INK), ('Apoio', '#ABA6A6', INK), ('Marca', RED, '#fff'), ('Link e erro', '#FF6B7A', INK)])
    + f'''<div class="card pad"><h3>Estados da matéria</h3><ul class="st"><li class="th"><span></span><small>Claro</small><small>Escuro</small></li>{st('done', 'Concluída', '#23704A', '#6CC799')}{st('open', 'Liberada', '#1B5A8C', '#7DB8E8')}{st('check', 'Conferir dado', '#8A5A00', '#F2BE3E')}{st('lock', 'Falta pré-requisito', '#625E5E', '#ABA6A6')}</ul>
<p>Verde Campus, Azul Lagoa e Amarelo Ipê só aparecem como estado. Eles não decoram a página nem entram na logo.</p></div>''', 'grid-template-columns:1fr 1fr 1.15fr'))

divider('Tipografia', 'Uma família só, fácil de ler em listas longas de matérias.')
page(head('03 · Família tipográfica', 'Ubuntu Sans', 'Letra aberta, com curvas próximas às do nome Planejei. Pode ser usada e distribuída com o site.') + body(f'''
<div class="card pad aa"><div class="row"><b>Aa</b><p>Números claros, úteis para códigos e carga horária.</p></div><p class="abc"><b>ABCDEFGHIJKLMNOPQRSTUVWXYZ</b><br>abcdefghijklmnopqrstuvwxyz<br>0123456789 áéíóúãõç!?</p><p class="cod">DCC206 · Algoritmos I · 60 h</p></div>
<div class="card pad scale"><h3>Escala do site</h3><div style="font:700 60px/1.15 var(--f)">Título da página<small>48 a 60 px · 700</small></div><div style="font:700 36px/1.2 var(--f)">Título de seção<small>28 a 36 px · 700</small></div><div style="font:600 24px/1.3 var(--f)">Nome da matéria<small>18 a 24 px · 600</small></div><div style="font:400 20px/1.5 var(--f)">Texto corrido e explicações<small>16 a 20 px · 400</small></div><div style="font:500 16px/1.4 var(--f)">DCC206 · 60 h<small>14 a 16 px · 500</small></div>
<p class="note">Use maiúscula só no começo da frase. O nome Planejei é sempre a logo desenhada; em texto corrido, escreva “Planejei” com a mesma letra do parágrafo.</p></div>''', 'grid-template-columns:1fr 1.1fr'))

divider('Logo', 'O que a logo quer dizer, como usar e o que evitar.')
NCROP = logo().replace('viewBox="0 0 479 118"', 'viewBox="249 34 65 72"')
page(head('04 · Significado', 'Um visto feito de matérias ligadas') + body(f'''<div class="card ctr" style="grid-row:span 3"><div style="width:680px">{logo()}</div></div>
<div class="card item"><div>{icon()}</div><p><b>O visto</b>Três pontos ligados, como matérias e seus pré-requisitos, formam um “✓”. A bola vermelha é a próxima etapa.</p></div>
<div class="card item"><div>{NCROP}</div><p><b>O “n” com barra</b>Letra cursiva e barra vermelha, em conversa com o “M” da UFMG. O desenho é próprio do Planejei.</p></div>
<div class="card item"><div style="background:none"><b style="font-size:64px">✓.</b></div><p><b>O nome</b>“Planejei” é o alívio de quem já resolveu o semestre. Na logo, sempre em minúsculas.</p></div>'''.replace('<b style="font-size:64px">✓.</b>', word().replace('viewBox="119 0 360 118"', 'viewBox="380 0 99 118"')), 'grid-template-columns:1.1fr 1fr;grid-auto-rows:1fr'))

VERT = f'<div class="vert"><div>{icon()}</div><div>{word()}</div></div>'
def var(h, n, u): return f'<div class="card var"><div>{h}</div><p><b>{n}</b>{u}</p></div>'
page(head('04 · Versões', 'Quatro formatos, dois temas') + body(
    var(f'<span style="width:330px">{logo()}</span>', 'Horizontal', 'Header, documentos e assinatura') + var(VERT, 'Vertical', 'Capas, cartazes e camisetas') + var(f'<span style="width:300px">{word()}</span>', 'Só o nome', 'Quando o visto já está por perto') + var(f'<span style="width:160px">{icon()}</span>', 'Só o visto', 'Aba, celular e foto de perfil')
    + f'<div class="card ctr" style="grid-column:span 2"><div style="width:440px">{logo()}</div></div><div class="ctr dkbox" style="grid-column:span 2"><div style="width:440px">{logo(OFF)}</div></div>', 'grid-template:1.55fr 1fr/repeat(4,1fr)'))

def bgb(c, l, n, d=False): return f'<div class="ctr cap" style="background:{c};color:{"#141414" if d else "#fff"}"><div style="width:360px">{l}</div><small>{n}</small></div>'
W = '#FFFFFF'
page(head('04 · Fundos', 'Onde a logo funciona', 'Em fundo vermelho, azul ou verde, use a versão toda branca. Em carimbo e gravação, use uma cor só.') + body(
    bgb(W, logo(), 'Colorida em branco', True) + bgb('#F5F4F4', logo(), 'Colorida em Parede', True) + bgb(INK, logo(OFF), 'Colorida em Tinta')
    + bgb(RED, logo(W, W), 'Branca em Vermelho') + bgb('#1B5A8C', logo(W, W), 'Branca em Azul Lagoa') + bgb('#23704A', logo(W, W), 'Branca em Verde Campus')
    + bgb(W, logo(INK, INK), 'Uma cor: Tinta', True).replace('ctr cap"', 'ctr cap" data-w="1"') + bgb(W, logo(RED, RED), 'Uma cor: Vermelho', True) + bgb(INK, logo(W, W), 'Uma cor: branca'), 'grid-template:repeat(3,1fr)/repeat(3,1fr)'))

page(head('04 · Medidas', 'Espaço livre e tamanho mínimo') + body(f'''<div class="card pad prot"><h3>Espaço livre</h3><p>Deixe em volta da logo, no mínimo, o diâmetro da bola vermelha. Nada entra nessa faixa.</p><div class="ctr"><div class="zone"><div class="in">{logo()}</div><span class="dm a"></span><span class="dm b"></span><span class="dm c"></span><span class="dm d"></span></div></div><p class="lg2"><span class="dm"></span> diâmetro da bola = espaço livre</p></div>
<div class="card pad mins"><h3>Tamanho mínimo</h3><p>Abaixo disso, a barra e os pontos começam a sumir.</p>
<div><span style="width:120px">{logo()}</span><p><b>120 px ou 30 mm de largura</b>Logo horizontal</p></div><div><span style="width:80px">{word()}</span><p><b>80 px ou 22 mm de largura</b>Só o nome</p></div><div><span style="width:20px">{icon()}</span><p><b>20 px ou 6 mm</b>Só o visto</p></div><div><span style="width:16px">{icon()}</span><p><b>16 px</b>Só na aba do navegador</p></div></div>''', 'grid-template-columns:1.35fr 1fr'))

def bad(h, n, d): return f'<div class="card bad"><div>{h}</div><p>{tag("x", n)}{d}</p></div>'
page(head('04 · Usos incorretos', 'O que não fazer com a logo') + body(
    bad(f'<span style="width:380px;transform:scaleY(.5)">{logo()}</span>', 'Esticar ou achatar', 'Mude o tamanho sempre na mesma proporção.')
    + bad(f'<span style="width:340px">{logo("#1B5A8C", "#F2BE3E")}</span>', 'Trocar as cores', 'Use só as versões da página de fundos.')
    + bad(f'<span class="low" style="width:340px">{logo()}</span>', 'Apagar no fundo', 'O nome precisa ser lido de primeira.')
    + bad(f'<span style="width:340px;filter:drop-shadow(0 12px 10px rgba(0,0,0,.5))">{logo()}</span>', 'Pôr sombra ou brilho', 'A logo é chapada, sem efeitos.')
    + bad('<span class="fake"><i>✓</i> Planejei</span>', 'Escrever com outra letra', 'O nome é um desenho. Use o arquivo.')
    + bad(f'<span class="glue"><span style="width:240px">{logo()}</span><span style="width:110px">{UF["light"]}</span></span>', 'Colar na logo da UFMG', 'Juntas, parecem uma marca oficial.'), 'grid-template:1fr 1fr/repeat(3,1fr)'))

page(head('04 · Logo da UFMG', 'Um aviso de alcance, no canto', 'A logo da universidade informa quais cursos o site cobre. Ela não assina o projeto.') + body(f'''<div class="card pad uflab"><h3>Como aparece no site</h3><div class="hdr" data-theme="light"><span style="width:210px">{logo()}</span><span class="uf"><small>para cursos da</small>{UF['light']}</span></div><div class="hdr" data-theme="dark"><span style="width:210px">{logo(OFF)}</span><span class="uf"><small>para cursos da</small>{UF['dark']}</span></div><p class="foot">Projeto independente, sem vínculo oficial com a UFMG.</p><p>Essa frase fica no rodapé de todas as páginas.</p></div>
<div class="card pad rules"><h3>Regras</h3><ul><li>Use o arquivo oficial, sem mudar cor, forma ou proporção.</li><li>Escreva “para cursos da” logo acima.</li><li>Mantenha 60 px de largura ou mais.</li><li>Deixe livre, em volta, quatro vezes a altura da barra do “M”.</li><li>Ponha a logo do Planejei no lado oposto, sempre maior.</li><li>Não use o brasão da universidade.</li></ul><div class="warn">{tag('check', 'Pendente')}<p>O uso da logo por um projeto independente ainda precisa ser confirmado com o Cedecom, da UFMG, antes da publicação. Mostre também o “n” com barra.</p></div></div>''', 'grid-template-columns:1.25fr 1fr'))

divider('Grafismos', 'Desenhos feitos de pontos, linhas e barra, como a logo.')
def two(k): return f'<div class="gz" data-theme="light">{G[k]}</div><div class="gz" data-theme="dark">{G[k]}</div>'
page(head('05 · Grafismo principal', 'Trilha', 'Cada ponto é uma matéria. Cada linha é um <span class="nb">pré-requisito.</span> O caminho escolhido fica forte.') + body(f'''{two('trilha')}<div class="card pad prog" style="grid-column:span 2"><div><h3>Trilha de progresso</h3><p>Ponto cheio: matéria concluída. Ponto vermelho: a próxima. Ponto vazio: ainda falta. No site, a trilha vem acompanhada do número de horas em texto.</p></div><div class="tr">{G['trilha-progresso']}</div></div>''', 'grid-template:1.3fr 1fr/1fr 1fr'))
page(head('05 · Grafismos de apoio', 'Fachada, Serra e Barra') + body(f'''<div class="gz lab" data-theme="dark" style="grid-row:span 2">{G['fachada']}<p><b>Fachada</b>A trilha passa pelas janelas de um prédio modernista. É a arte do topo do site. Ainda é um estudo e será ajustada com fotos da Reitoria.</p></div>
<div class="gz lab" data-theme="light">{G['serra']}<p><b>Serra</b>A trilha vira o horizonte de Belo Horizonte. Para o rodapé e o plano concluído.</p></div><div class="gz lab" data-theme="light">{G['barra']}<p><b>Barra</b>A barra do “n” mostra quanto de cada grupo já foi cumprido.</p></div>''', 'grid-template:1.35fr 1fr/1.25fr 1fr'))
page(head('05 · Padrão', 'Vistos', 'O símbolo repetido, com poucos em destaque. Bom para capa e fundo de post, sem texto por cima.') + body(f'<div class="tile" data-theme="light">{G["vistos"] * 12}</div><div class="tile" data-theme="dark">{G["vistos"] * 12}</div>', 'grid-template-columns:1fr 1fr'))

divider('Mascote', 'Nó, o ponto da Trilha que ganhou rosto e capelo.')
def cena(n, t='light'): return mascote.svg(n, t)
page(head('06 · Personagem', 'Oi, eu sou o Nó') + body(f'''<div class="card ctr nohero">{cena('boas-vindas')}</div><div class="nocol"><div class="card pad"><h3>De onde vem</h3><p>Na Trilha, cada matéria é um ponto, e em um grafo cada ponto se chama nó. O mascote é um deles. O pingente do capelo repete o vermelho da logo.</p></div>
<div class="card pad"><h3>Como ele é</h3><p>Um colega veterano, calmo e acolhedor. Já se enrolou com pré-requisito e hoje ajuda quem está montando o semestre. Comemora junto e não dá bronca.</p></div>
<div class="card pad"><h3>Para que serve</h3><p>Acompanha os momentos em que dá para travar: começar o plano, achar um problema, esperar. Também aparece na divulgação.</p></div></div>''', 'grid-template-columns:1.1fr 1fr'))

def cota(n, t): return f'<li><b>{n}</b>{t}</li>'
page(head('06 · Construção', 'Um círculo, um traço e um capelo', 'D é o diâmetro do corpo. Todas as medidas partem dele e crescem juntas.') + body(f'''<div class="card pad noface"><div>{mascote.svg('rosto')}</div></div>
<div class="card pad"><h3>Medidas</h3><ul class="cota">{cota('D', 'Corpo: círculo perfeito')}{cota('D ÷ 33', 'Contorno do corpo e do capelo')}{cota('D ÷ 19', 'Traço de braços e pernas')}{cota('1,15 D', 'Largura do capelo')}{cota('120 px', 'Tamanho mínimo de uma cena')}{cota('32 px', 'Tamanho mínimo do rosto')}</ul></div>
<div class="card pad"><h3>Cores</h3><table class="notab"><tr><th></th><th>Claro</th><th>Escuro</th></tr><tr><td>Traço e rosto</td><td>#141414</td><td>#F5F5F5</td></tr><tr><td>Capelo</td><td>#3D3A3A</td><td>#5F5A5A</td></tr><tr><td>Corpo</td><td>#FFFFFF</td><td>#201F1F</td></tr><tr><td>Pingente e próxima etapa</td><td>#C8102E</td><td>#C8102E</td></tr><tr><td>Cenário</td><td>#625E5E</td><td>#ABA6A6</td></tr></table><p>Sem sombra, degradê ou textura. Cor de estado só entra no ícone da cena, nunca no corpo.</p></div>
<div class="card nosz"><span style="width:200px">{cena('boas-vindas')}</span><span style="width:120px">{cena('boas-vindas')}</span><span style="width:48px">{mascote.svg('rosto')}</span><span style="width:32px">{mascote.svg('rosto')}</span></div><div class="nosz dkbox" style="grid-column:span 2;border-radius:16px">{''.join(f'<span style="width:190px">{cena(n, "dark")}</span>' for n in ('boas-vindas', 'conferir', 'pre-requisito', 'concluido', 'conversa-ia'))}</div>''', 'grid-template:1fr 236px/1fr 1fr 1.25fr'))

CENAS = [('boas-vindas', 'Boas-vindas', 'Primeiro acesso. É a pose oficial.'), ('comeco', 'Por onde começo?', 'Plano vazio.'), ('recomendacao', 'Recomendação', 'Ao lado de uma matéria sugerida.'), ('conferir', 'Conferir no SIGA', 'Falta um dado ou ele pode estar errado.'),
         ('pre-requisito', 'Falta pré-requisito', 'Matéria ainda trancada.'), ('concluido', 'Plano concluído', 'Todas as matérias distribuídas.'), ('espera', 'Espera', 'Carregando ou sem conexão.'), ('conversa-ia', 'Conversa com a IA', 'Convite para usar a própria IA.')]
page(head('06 · Cenas', 'Oito momentos do estudante', 'O vermelho é sempre a próxima etapa. Ponto cheio já foi feito, ponto vazio ainda falta.') + body(''.join(f'<div class="card cena"><div>{cena(n)}</div><p><b>{t}</b>{d}</p></div>' for n, t, d in CENAS), 'grid-template:1fr 1fr/repeat(4,1fr)'))

def vazio(n, t, d, b, th='light'): return f'<div class="vz" data-theme="{th}"><div>{cena(n, th)}</div><h3>{t}</h3><p>{d}</p><span class="btn">{b}</span></div>'
page(head('06 · Uso', 'O texto explica, o Nó acompanha', 'Estudos de tela. Se a ilustração sumir, a mensagem continua completa.') + body(
    vazio('comeco', 'Seu plano está vazio', 'Comece pelas matérias do 1º semestre.', 'Adicionar matérias') + vazio('conferir', 'Não achamos o pré-requisito', 'Confira no SIGA antes da matrícula.', 'Ver matéria', 'dark')
    + '''<div class="card pad rules"><h3>Pode</h3><ul><li>Uma cena por tela, perto da mensagem.</li><li>Sumir em telas pequenas, se faltar espaço.</li><li>Mover por até 220 ms. Quem pede menos movimento no sistema vê a cena parada.</li></ul><h3>Evite</h3><ul><li>Usar no lugar da logo ou encostado nela.</li><li>Encostar na logo da UFMG ou vestir o Nó com ela.</li><li>Deixar fixo no canto, como botão de ajuda.</li><li>Mostrar susto, choro ou bronca.</li><li>Tirar o capelo. Só no plano concluído ele voa.</li></ul></div>''', 'grid-template-columns:1fr 1fr 1.1fr'))

divider('Produto e interface', 'Estudos de tela e as peças que se repetem no site.')
page(head('07 · Estudo de telas', 'Início no tema claro, plano no escuro', 'São estudos para orientar o desenho. O site ainda não foi construído.') + body(f'<div class="win">{home("light")}</div><div class="win">{plan("dark")}</div><p class="cp">Título curto, uma frase de apoio e um botão. A arte fica ao lado e some no celular.</p><p class="cp">Um semestre por coluna. O estado de cada matéria vem escrito no cartão.</p>', 'grid-template:auto auto/1fr 1fr;align-content:center;row-gap:20px'))
page(head('07 · Componentes', 'As peças do site') + body(f'''<div class="card pad" ><h3>Botões</h3><div class="wrap"><span class="btn">Montar meu plano</span><span class="btn hov">Ao passar o mouse</span><span class="ghostb">Ver matéria</span></div><h3>Cartão de matéria</h3><div class="mg">{mat('DCC221', 'Estrutura de Dados', 'done', 'Concluída')}{mat('DCC206', 'Algoritmos I', 'open', 'Liberada')}{mat('DCC207', 'Algoritmos II', 'lock', 'Falta DCC206')}{mat('DCC080', 'Cibersegurança', 'check', 'Conferir pré-requisito')}</div></div>
<div class="card pad rules"><h3>Formas</h3><ul><li>Cartões com canto de 12 px, botões e campos com 8 px, etiquetas com 6 px.</li><li>Sem sombra e sem cartão dentro de cartão. A separação vem do fundo e do espaço.</li><li>Área de toque de pelo menos 44 px.</li></ul><h3>Ícones</h3><ul><li>Traço simples, ponta redonda, 2 px em uma grade de 16.</li><li>Ícone de estado vem sempre com texto. Emoji não entra no lugar de ícone.</li></ul><h3>Movimento</h3><ul><li>150 ms em botões e 220 ms em painéis.</li><li>A trilha pode se desenhar uma vez, ao abrir o plano.</li><li>Quem pede menos movimento no sistema vê tudo parado.</li></ul></div>''', 'grid-template-columns:1.1fr 1fr'))

divider('Tom de voz', 'Como o Planejei escreve: direto, calmo e honesto sobre o que não sabe.')
def li(k, xs): return ''.join(f'<li>{ic(k)}{x}</li>' for x in xs)
page(head('08 · Identidade verbal', 'Fale como colega que já passou por isso') + body(f'''<div class="say red"><small>Assinatura</small><p>O curso inteiro num só plano.</p></div><div class="say"><small>Campanha</small><p>E o próximo semestre? Planejei.</p></div><div class="say"><small>Recomendação</small><p>Combina com Dados e IA. Quer incluir?</p></div>
<div class="card pad vox" style="grid-column:span 3"><div><h3>Escreva assim</h3><ul class="ok">{li('done', ['Falta DCC206 para cursar esta matéria.', 'Não achamos o pré-requisito. Confira no SIGA antes da matrícula.', 'Seu plano está vazio. Comece pelas matérias do 1º semestre.', 'Você pode mudar tudo depois.'])}</ul></div><div><h3>Evite</h3><ul class="no">{li('x', ['Erro: dependência não satisfeita.', 'Você está atrasando o seu curso!', 'Nenhum registro encontrado.', 'Este é o melhor plano para você.'])}</ul></div><div><h3>Combinados</h3><p>Diga “matéria”, “semestre” e “plano”. Fale com “você” e prefira “estudante”, que serve para todo mundo. Recomendação sempre explica o motivo.</p></div></div>''', 'grid-template:1fr 1.15fr/repeat(3,1fr)'))

divider('Aplicações', 'A marca no site, no celular, na divulgação e em objetos.')
page(head('09 · Digital', 'Site no computador e no celular') + body(f'<div class="stage" data-theme="light"><div class="lap"><div class="win">{home("dark")}</div></div>{mob("light")}</div>', ''))
def tabm(t): return f'<div class="tabm" data-theme="{t}"><span>{icon(OFF if t == "dark" else INK)}</span>Meu plano · Planejei</div>'
page(head('09 · Ícones', 'Aba, celular e perfil') + body(f'''<div class="card ctr col"><h3>Aba do navegador</h3>{tabm('light')}{tabm('dark')}</div><div class="card ctr col"><h3>Ícone no celular</h3><div class="wrap"><span class="app" style="background:#fff">{icon()}</span><span class="app" style="background:{INK}">{icon(OFF)}</span></div><p>O visto ocupa 60% da largura.</p></div><div class="card ctr col"><h3>Foto de perfil</h3><span class="app rd" style="background:{RED}">{icon(W, W)}</span><p>Vermelho com visto branco, para aparecer na lista.</p></div>''', 'grid-template-columns:repeat(3,1fr)'))
page(head('09 · Divulgação', 'A resposta é sempre a logo') + body(f'''<div class="post" style="background:{RED};color:#fff"><p>E o próximo semestre?</p><div>{logo(W, W)}</div></div><div class="post" style="background:{INK};color:#fff"><p>As optativas?</p><div>{logo(OFF)}</div></div><div class="post" style="background:#fff"><p>Os <span class="nb">pré-requisitos?</span></p><div class="pt">{G['trilha']}</div><div>{logo()}</div></div>''', 'grid-template-columns:repeat(3,1fr)'))
page(head('09 · Objetos', 'Caderno, bolsa e adesivos', 'Ideias de aplicação. Nada aqui foi produzido.') + body(f'''<div class="obj" style="background:#E2DFDF"><div class="book"><div class="tileb" data-theme="dark">{G['vistos'] * 6}</div><span>{logo(OFF)}</span></div></div><div class="obj" style="background:#F5F4F4"><div class="bag"><i></i><div>{icon()}{word()}</div></div></div><div class="obj" style="background:{INK}"><div class="stk s1">{logo()}</div><div class="stk s2" style="background:{RED}">{icon(W, W)}</div><div class="stk s3">{G['serra']}</div></div>''', 'grid-template-columns:repeat(3,1fr)'))

divider('Arquivos', 'O que vem no kit e quando usar cada formato.')
def fm(n, t, d, f): return f'<div class="card pad fm"><b class="ext">{n}</b><h3>{t}</h3><p>{d}</p><code>{f}</code></div>'
page(head('10 · Kit de marca', 'Qual arquivo usar') + body(
    fm('SVG', 'Logo, grafismos e mascote', 'Primeira opção para o site e para impressão. Aumenta sem perder qualidade.', 'planejei-logo-light.svg<br>mascote/no-boas-vindas-light.svg')
    + fm('PNG', 'Logo sem fundo', 'Para apresentação, documento e rede social, onde o SVG não abre.', 'logo-png/')
    + fm('PDF', 'Este manual', 'Para consultar e mandar a quem for criar peças com a marca.', 'Planejei_Brandbook_2026_v1.2.pdf')
    + fm('CSS', 'Cores do site', 'Variáveis dos temas claro e escuro, com as cores de estado.', 'tokens.css')
    + fm('TTF', 'Ubuntu Sans', 'Um arquivo com todos os pesos. A licença acompanha a fonte.', 'fontes/UbuntuSans.ttf')
    + fm('ICO', 'Ícone da aba', 'SVG que troca de cor junto com o tema do sistema.', 'favicon.svg').replace('>ICO<', '>SVG<'), 'grid-template:1fr 1fr/repeat(3,1fr)'))
page(f'<div class="end"><div style="width:760px">{logo(OFF)}</div><p>O curso inteiro num só plano.</p>{MINI}<small>Projeto independente, sem vínculo oficial com a UFMG.</small></div>', True)

def vert(ink=INK): return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 270" role="img" aria-label="Planejei">' + icon(ink).replace('<svg ', '<svg x="110" y="0" width="140" height="140" ') + word(ink).replace('<svg ', '<svg x="0" y="152" width="360" height="118" ') + '</svg>')
for name, svg in {'logo-branca': logo(W, W), 'logo-tinta': logo(INK, INK), 'logo-vermelha': logo(RED, RED), 'nome-light': word(), 'nome-dark': word(OFF),
                  'vertical-light': vert(), 'vertical-dark': vert(OFF), 'icon-branco': icon(W, W)}.items():
    (B / f'planejei-{name}.svg').write_text(svg + '\n')

CSS = read('tokens.css') + '''
@font-face{font-family:"Ubuntu Sans Kit";src:url(fontes/UbuntuSans.ttf);font-weight:100 800}
@page{size:1920px 1080px;margin:0}
*{box-sizing:border-box;margin:0;padding:0}html{-webkit-print-color-adjust:exact;--f:"Ubuntu Sans Kit",sans-serif}
body{font:400 22px/1.45 var(--f);background:#888}svg{display:block;width:100%;height:auto}ul,ol{list-style:none}code{font:500 18px/1.5 var(--f);font-variant-numeric:tabular-nums}
.pg{position:relative;width:1920px;height:1080px;overflow:hidden;background:#EFEDED;color:var(--text);break-after:page}.pg:last-child{break-after:auto}.pg.dk{background:#141414}
.bar{position:absolute;left:48px;right:48px;height:44px;border:1px solid #C9C4C4;display:flex;font:600 16px/42px var(--f)}.dk .bar{border-color:#4A4646}.top{top:28px}.bot{bottom:28px}.bar i{flex:1;border:solid;border-color:inherit;border-width:0 1px}.bar span{padding:0 24px}.bar .r{width:140px;text-align:center}
.hd{position:absolute;top:96px;left:72px;right:72px;height:104px;display:flex;justify-content:space-between;align-items:flex-end;gap:60px}.k{font:600 20px/1.3 var(--f);color:var(--accent-text)}h2{font:700 54px/1.15 var(--f);letter-spacing:-.015em}.side{max-width:680px;color:var(--muted);text-wrap:balance;text-align:right}.nb{white-space:nowrap}
.bd{position:absolute;top:226px;left:72px;right:72px;bottom:100px;display:grid;gap:22px}.card{background:#fff;border-radius:16px;min-width:0;min-height:0}.pad{padding:36px}.pad>p{color:var(--muted)}h3{font:700 28px/1.25 var(--f);margin-bottom:12px}
.ctr{display:flex;align-items:center;justify-content:center;border-radius:16px}.col{flex-direction:column;gap:32px;padding:36px;text-align:center;color:var(--muted)}.col h3{color:var(--text)}
.mini{width:230px;margin-top:34px}.lead{font-size:30px;line-height:1.4;color:var(--muted)}
.cover{position:absolute;inset:0 110px;display:grid;grid-template-columns:1fr 560px;gap:120px;align-items:center}.cover h1{font:700 136px/1.02 var(--f);letter-spacing:-.03em;margin-bottom:36px}.cover em{font-style:normal;color:#FF6B7A}.cover .lead{max-width:760px}.cover dl{display:flex;gap:64px;margin-top:48px;padding-top:32px;border-top:1px solid #4A4646}.cover dt{font-size:18px;color:var(--muted)}.cover dd{font:600 24px/1.4 var(--f)}
.cc{background:#201F1F;border-radius:36px;padding:72px 60px;text-align:center;color:var(--muted)}.ci{width:260px;margin:0 auto 44px}.cw{width:400px;margin:0 auto 24px}
.intro{position:absolute;inset:0 90px;display:grid;grid-template-columns:1fr 900px;gap:70px;align-items:center}.intro h1{font:700 112px/1.05 var(--f);letter-spacing:-.03em;hyphens:none}.intro .pad{padding:56px}.big{font-size:38px;margin-bottom:22px}.intro .pad p{margin-bottom:18px;font-size:24px}.toc{display:grid;grid-template-columns:repeat(3,1fr);gap:14px 24px;margin-top:28px;padding-top:28px;border-top:1px solid var(--line);font-weight:500}.toc b{color:var(--brand);margin-right:12px}
.div{position:absolute;inset:0 120px;display:flex;align-items:center;gap:110px}.num{font:700 400px/1 var(--f);letter-spacing:-.05em;color:var(--brand)}.div h2{font-size:104px;margin:8px 0 24px}.div .lead{max-width:760px}.ghost{position:absolute;right:-90px;bottom:-130px;width:640px;opacity:.045}
.quote{grid-column:span 3;background:#141414;color:#F5F5F5;border-radius:16px;padding:0 80px;display:flex;align-items:center;justify-content:space-between;gap:100px}.quote p{font:700 46px/1.35 var(--f);max-width:1250px}.quote em{font-style:normal;color:#FF6B7A}.quote div{width:180px;flex:none}
.sw{background:#fff;border-radius:16px;overflow:hidden;display:flex;flex-direction:column}.sw div{flex:1;padding:26px;display:flex;flex-direction:column;justify-content:space-between;font-weight:600}.sw div b{font-size:36px}.sw p{padding:22px 26px 14px;height:104px;color:var(--muted);font-size:20px}.sw code{padding:0 26px 24px}.rule{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,1fr);gap:40px;padding:26px 36px;font-size:20px}
.theme{border-radius:16px;padding:32px;background:var(--bg);color:var(--text);display:flex;flex-direction:column;gap:12px}.theme div{flex:1;border-radius:10px;display:flex;justify-content:space-between;align-items:center;padding:0 22px;font-weight:600;outline:1px solid var(--line);outline-offset:-1px}
.st{margin:14px 0 30px}.st li{display:grid;grid-template-columns:1fr 100px 100px;align-items:center;gap:20px;padding:20px 0;border-bottom:1px solid var(--line)}.st .th{padding:0 0 8px}.st small{color:var(--muted);font-size:18px}
.tag{display:inline-flex;gap:7px;align-items:center;font:600 1em/1.3 var(--f);border-radius:6px;padding:4px 10px;width:max-content}.ic{width:.95em;height:.95em;flex:none}.tag.done{color:var(--done);background:var(--done-bg)}.tag.open{color:var(--open);background:var(--open-bg)}.tag.check{color:var(--check);background:var(--check-bg)}.tag.lock{color:var(--muted);padding-left:0}.tag.x{color:var(--error);background:var(--error-bg)}
.aa{display:flex;flex-direction:column;justify-content:space-between}.aa .row{display:flex;align-items:center;gap:50px;color:var(--muted)}.aa .row b{font:700 260px/1 var(--f);color:var(--brand);letter-spacing:-.04em}.aa .abc{font-size:33px;line-height:1.6;color:var(--text);letter-spacing:.03em;padding-top:28px;border-top:1px solid var(--line)}.aa .cod{font:600 36px/1.4 var(--f);color:var(--text)}
.scale{display:flex;flex-direction:column}.scale>div{flex:1;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line)}.scale small{font:400 19px/1.3 var(--f);color:var(--muted);letter-spacing:0}.note{margin-top:26px;font-size:20px}
.item{display:flex;align-items:center;gap:36px;padding:30px 36px}.item>div{width:150px;height:150px;flex:none;border-radius:14px;background:#F5F4F4;display:flex;align-items:center;justify-content:center}.item svg{width:104px;max-height:120px}.item p{color:var(--muted)}.item p b,.var p b,.mins p b,.lab p b{display:block;color:var(--text);font-size:1.18em;margin-bottom:4px}
.var{display:flex;flex-direction:column;text-align:center;padding:30px}.var>div{flex:1;display:flex;align-items:center;justify-content:center}.var p{color:var(--muted);font-size:20px}.vert div:first-child{width:130px;margin:0 auto 22px}.vert div:last-child{width:260px}.dkbox{background:#141414}
.cap{position:relative}.cap small{position:absolute;left:24px;bottom:16px;font-size:18px}
.prot{display:flex;flex-direction:column}.prot .ctr{flex:1}.zone{position:relative;border:2px dashed var(--brand);background:#FBE6E9;padding:49px;border-radius:4px}.zone .in{width:690px;background:#fff}.dm{width:49px;height:49px;border-radius:50%;border:2px solid var(--brand);display:inline-block;flex:none}.zone .dm{position:absolute}.dm.a{left:0;top:calc(50% - 25px)}.dm.b{right:0;top:calc(50% - 25px)}.dm.c{top:0;left:calc(50% - 25px)}.dm.d{bottom:0;left:calc(50% - 25px)}.lg2{display:flex;align-items:center;gap:16px}.lg2 .dm{width:28px;height:28px}
.mins{display:flex;flex-direction:column}.mins>div{flex:1;display:grid;grid-template-columns:150px 1fr;gap:36px;align-items:center;border-top:1px solid var(--line)}.mins>p{margin-bottom:20px}.mins div p{color:var(--muted);font-size:20px}.mins svg{width:100%}
.bad{display:flex;flex-direction:column;padding:26px 30px}.bad>div{flex:1;display:flex;align-items:center;justify-content:center}.bad p{color:var(--muted);font-size:20px}.bad .tag{display:flex;font-size:21px;margin-bottom:8px}.low svg{opacity:.13}.fake{font:italic 700 58px "Liberation Serif",serif}.fake i{font:58px "DejaVu Sans"}.glue{display:flex;align-items:center;gap:2px}
.uf{display:flex;flex-direction:column;gap:6px;width:96px;flex:none}.uf small{font:500 14px/1 var(--f);white-space:nowrap}.uflab{display:flex;flex-direction:column;gap:20px}.uflab h3{margin:0}.hdr{flex:1;background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:12px;padding:0 44px;display:flex;align-items:center;justify-content:space-between}.hdr .uf{width:110px}.foot{font-weight:600;color:var(--text)!important}.uflab p{font-size:20px}
.rules li{position:relative;padding:0 0 16px 28px;color:var(--muted)}.rules li:before{content:"";position:absolute;left:2px;top:.52em;width:10px;height:10px;border-radius:50%;background:var(--brand)}.rules ul+h3{margin-top:18px}.warn{background:var(--check-bg);border-radius:12px;padding:22px 24px;margin-top:14px;font-size:20px}.warn .tag{padding-left:0}
.gz{background:var(--bg);color:var(--text);border-radius:16px;padding:44px;display:flex;align-items:center;justify-content:center;min-height:0;min-width:0}.prog{display:grid;grid-template-columns:1fr 1.25fr;gap:70px;align-items:center}.prog p{color:var(--muted)}.lab{flex-direction:column;gap:26px;justify-content:space-between}.lab svg{flex:1;min-height:0}.lab p{color:var(--muted);align-self:stretch}
.tile{background:var(--bg);color:var(--text);border-radius:16px;overflow:hidden;display:grid;grid-template-columns:repeat(4,250px);justify-content:center;align-content:center}
.btn,.ghostb{display:inline-block;border-radius:8px;font:600 20px/1.2 var(--f);padding:15px 24px;background:var(--brand);color:#fff}.hov{background:var(--brand-hover)}.ghostb{background:none;color:var(--text);box-shadow:inset 0 0 0 1.5px var(--control)}.wrap{display:flex;gap:18px;flex-wrap:wrap;margin-bottom:34px}.col .wrap{margin:0;gap:36px}
.mg{display:grid;grid-template-columns:1fr 1fr;gap:18px}.mat{background:var(--surface);border-radius:12px;padding:18px 20px;display:flex;flex-direction:column;gap:6px;align-items:flex-start;font-size:18px}.mat small{color:var(--muted);font-size:.95em}.mat b{font-weight:600;font-size:1.18em;line-height:1.25}.mat .tag{margin-top:8px}.mat.lk{background:none;outline:1.5px dashed var(--control);outline-offset:-1.5px}.mg .mat{padding:34px 28px;font-size:20px}
.win{border-radius:14px;overflow:hidden;outline:1px solid #C9C4C4;height:547px}.site{zoom:.729;width:1200px;height:750px;background:var(--bg);color:var(--text);display:flex;flex-direction:column;font-size:19px}.nav{display:flex;align-items:center;gap:32px;padding:22px 40px;font-weight:500}.nav .lg{width:170px;margin-right:14px}.nav .sp{flex:1}.nav .on{font-weight:700;box-shadow:0 4px 0 var(--brand)}.nav .ghostb{padding:12px 20px;font-size:18px}.hero{flex:1;display:grid;grid-template-columns:1fr 560px;gap:44px;align-items:center;padding:0 40px}.hero h1{font:700 62px/1.08 var(--f);letter-spacing:-.025em;margin-bottom:20px}.hero p{color:var(--muted);font-size:21px;margin-bottom:28px}.ft{padding:20px 40px;color:var(--muted);font-size:16px}
.pl{padding:14px 40px;flex:1}.ph{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}.ph h1{font:700 42px/1.1 var(--f)}.ph p{color:var(--muted)}.ph .tr{width:440px}.cols{display:grid;grid-template-columns:repeat(3,1fr);gap:22px}.cols h3{font-size:21px}.cols .mat{margin-bottom:12px;min-height:134px;padding:14px 18px;font-size:17px}.cp{color:var(--muted);padding:0 6px}
.phone{width:350px;height:710px;border-radius:48px;background:#2B2828;padding:13px;flex:none}.scr{height:100%;border-radius:36px;background:var(--bg);color:var(--text);padding:32px 22px;font-size:17px;overflow:hidden}.mh .lg{width:140px;display:block;margin-bottom:14px}.scr h1{font:700 32px/1.2 var(--f)}.scr>p{color:var(--muted)}.scr .mat{margin-bottom:10px;padding:8px 14px;gap:3px;font-size:16px}.scr .tr{margin:8px 0}.scr .btn{display:block;text-align:center;font-size:18px;margin-top:14px}.scr .mat .tag{margin-top:4px}
.stage{background:#fff;border-radius:16px;display:flex;align-items:center;justify-content:center;gap:90px}.lap{border:16px solid #2B2828;border-bottom-width:30px;border-radius:22px;background:#2B2828}.lap .win{height:660px;outline:0;border-radius:6px}.lap .site{zoom:.88}
.tabm{display:flex;align-items:center;gap:14px;width:400px;padding:18px 22px;border-radius:14px 14px 0 0;background:var(--bg);color:var(--text);border:1px solid var(--line);font-size:20px}.tabm span{width:26px}.app{width:190px;height:190px;border-radius:44px;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 1px var(--line)}.app svg{width:60%}.app.rd{border-radius:50%;width:260px;height:260px;box-shadow:none}
.say{background:#fff;border-radius:16px;padding:34px 36px;display:flex;flex-direction:column;justify-content:space-between}.say small{font-size:20px;color:var(--muted)}.say p{font:700 42px/1.2 var(--f);letter-spacing:-.01em;text-wrap:balance}.say.red{background:var(--brand);color:#fff}.say.red small{color:#fff}.vox{display:grid;grid-template-columns:1.15fr 1fr .9fr;gap:50px}.vox li{display:flex;gap:14px;align-items:baseline;padding:9px 0}.vox .ic{width:20px;height:20px;position:relative;top:3px}.ok .ic{color:var(--done)}.no .ic{color:var(--error)}.vox p{color:var(--muted)}
.post{border-radius:16px;padding:56px 48px;display:flex;flex-direction:column;justify-content:space-between}.post p{font:700 66px/1.05 var(--f);letter-spacing:-.03em}.post>div:last-child{width:400px}
.obj{border-radius:16px;position:relative;display:flex;align-items:center;justify-content:center;overflow:hidden}.book{width:390px;height:560px;border-radius:8px 22px 22px 8px;background:#141414;position:relative;overflow:hidden;border-left:22px solid #000}.tileb{color:#F5F5F5;display:grid;grid-template-columns:repeat(2,200px)}.book span{position:absolute;left:0;right:0;bottom:0;background:#141414;padding:44px 50px}.bag{width:400px;height:450px;background:#fff;margin-top:150px;position:relative;border-radius:4px 4px 14px 14px;display:flex;align-items:center;justify-content:center;border:1px solid #C9C4C4}.bag i{position:absolute;bottom:100%;left:100px;width:200px;height:190px;border:18px solid #D9D4D4;border-bottom:0;border-radius:100px 100px 0 0}.bag svg:first-child{width:170px;margin:0 auto 24px}.bag div{width:260px}
.stk{position:absolute;background:#fff;border:9px solid #fff;border-radius:22px;color:#141414}.s1{width:380px;padding:30px;top:90px;left:90px;transform:rotate(-6deg)}.s2{width:220px;height:220px;border-radius:50%;padding:34px;top:285px;right:80px}.s3{width:390px;padding:22px 0 0;bottom:80px;left:70px;transform:rotate(4deg);overflow:hidden}
.fm{display:flex;flex-direction:column}.ext{background:#141414;color:#fff;border-radius:8px;padding:8px 16px;width:max-content;font-size:24px;margin-bottom:24px}.fm code{margin-top:auto;color:var(--text)}
.nohero svg{width:720px}.nocol{display:grid;gap:22px}.nocol p{font-size:24px}.nocol h3{font-size:32px}.noface{display:flex;align-items:center;justify-content:center}.noface div{width:350px}
.cota li{display:grid;grid-template-columns:110px 1fr;gap:16px;align-items:baseline;padding:11px 0;border-bottom:1px solid var(--line);color:var(--muted);font-size:20px}.cota b{color:var(--text);font-size:22px}.notab{width:100%;border-collapse:collapse;margin-bottom:16px;font-size:20px}.notab td,.notab th{text-align:left;padding:7px 0;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}.notab th{font-weight:400;color:var(--muted)}
.nosz{display:flex;align-items:center;justify-content:space-evenly;padding:0 20px}.cena{display:flex;flex-direction:column;align-items:center;padding:14px 28px 24px;text-align:center}.cena div{width:232px}.cena p{color:var(--muted);font-size:20px}.cena b{display:block;color:var(--text);font-size:24px}
.vz{background:var(--bg);color:var(--text);border-radius:16px;padding:36px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}.vz>div{width:340px}.vz h3{font-size:32px;margin-top:10px}.vz p{color:var(--muted);margin-bottom:28px}
.end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:32px;color:var(--muted)}.end p{margin-top:50px}.end small{font-size:20px;margin-top:44px}.end .mini{color:#F5F5F5}
'''
(B / 'brandbook.html').write_text(f'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Planejei: manual de marca 2026</title><style>{CSS}</style></head><body>{"".join(pages)}</body></html>')
print(len(pages), 'páginas')
