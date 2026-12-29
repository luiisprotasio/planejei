"""Desenha o Nó, mascote do Planejei, em 8 cenas e no rosto. Uso: python3 brand/build_mascote.py"""
from pathlib import Path

OUT = Path(__file__).parent / 'mascote'
THEMES = {'light': dict(ink='#141414', body='#FFFFFF', aid='#625E5E', red='#C8102E', check='#8A5A00'),
          'dark': dict(ink='#F5F5F5', body='#201F1F', aid='#ABA6A6', red='#C8102E', check='#F2BE3E')}
R = 62  # raio do corpo; o traço (8) é 1/16 do diâmetro

FACES = {'smile': '<path d="M-13 17Q0 29 13 17"/>', 'calm': '<path d="M-9 20Q0 25 9 20"/>',
         'think': '<path d="M-7 22L8 19"/>', 'happy': '<path d="M-18 14Q0 36 18 14"/>'}


def cap(tilt=-8, lift=0):
    return (f'<g transform="translate(0 {-lift}) rotate({tilt} 0 -60)"><path d="M-42 -45C-28 -57 28 -57 42 -45L39 -80H-39Z" fill="{{ink}}"/>'
            '<path d="M0 -106L80 -81L0 -56L-80 -81Z" fill="{ink}" stroke="{body}" stroke-width="3" stroke-linejoin="round"/>'
            '<path d="M0 -81L-66 -79V-46" fill="none" stroke="{red}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="-66" cy="-38" r="9" fill="{red}"/></g>')


def limb(start, ctrl, end, foot=False):
    (x, y), (a, b), (c, d) = start, ctrl, end
    tip = f'<ellipse cx="{c}" cy="{d}" rx="13" ry="8"/>' if foot else f'<circle cx="{c}" cy="{d}" r="11"/>'
    return f'<path d="M{x} {y}Q{a} {b} {c} {d}" fill="none"/>', tip


def no(x, y, left, right, legs=(((-24, 80), (-28, 110)), ((24, 80), (28, 110))), face='smile', look=(0, 0), shut=False, front='', hat=None):
    """left/right = (controle, mão), relativos ao centro do corpo. front = braços à frente do corpo: 'l', 'r'."""
    arms = {'l': limb((-59, 16), *left), 'r': limb((59, 16), *right)}
    feet = [limb((-22, 56), *legs[0], True), limb((22, 56), *legs[1], True)]
    back = ''.join(p + t for p, t in feet) + ''.join(p for k, (p, _) in arms.items() if k not in front)
    fore = ''.join(p for k, (p, _) in arms.items() if k in front) + ''.join(t for _, t in arms.values())
    eyes = ('<path d="M-29 0Q-21 -9 -13 0M13 0Q21 -9 29 0"/>' if shut else
            '<g fill="{ink}" stroke="none"><ellipse cx="-20" cy="-2" rx="6" ry="9"/><ellipse cx="20" cy="-2" rx="6" ry="9"/></g>')
    return (f'<g transform="translate({x} {y})"><g fill="{{body}}" stroke="{{ink}}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">{back}'
            f'<circle r="{R}"/><g transform="translate({look[0]} {look[1]})" fill="none" stroke-width="7">{eyes}{FACES[face]}</g></g>{hat or cap()}'
            f'<g fill="{{body}}" stroke="{{ink}}" stroke-width="8" stroke-linecap="round">{fore}</g></g>')


def line(d, dash=False): return f'<path d="{d}" fill="none" stroke="{{aid}}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"{" stroke-dasharray=\'1 13\'" if dash else ""}/>'
def done(x, y): return f'<circle cx="{x}" cy="{y}" r="10" fill="{{ink}}"/>'
def nxt(x, y, r=14): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{{red}}"/>'
def todo(x, y): return f'<circle cx="{x}" cy="{y}" r="9" fill="{{body}}" stroke="{{aid}}" stroke-width="5"/>'


REST_L, REST_R = ((-88, 28), (-80, 56)), ((88, 28), (80, 56))
SCENES = {
    'boas-vindas': ('Nó acena e segura a bola vermelha, a próxima etapa',
        line('M34 286L104 264H218') + line('M218 264L286 240', True) + done(34, 286) + done(104, 264) + todo(286, 240)
        + nxt(258, 90, 19) + no(160, 144, ((-98, 14), (-98, -28)), ((94, 26), (97, -22)))),
    'comeco': ('Nó olha para o primeiro ponto da trilha',
        line('M28 264H190') + line('M204 264L250 238L296 250', True) + nxt(196, 264) + todo(250, 238) + todo(296, 250)
        + no(106, 144, REST_L, ((92, 20), (92, 48)), look=(12, 6), face='calm')),
    'recomendacao': ('Nó aponta para o cartão de uma matéria',
        line('M28 264H196') + done(28, 264) + '<g fill="none" stroke="{aid}" stroke-width="6" stroke-linecap="round"><rect x="236" y="96" width="68" height="92" rx="10"/><path d="M252 148H288M252 166H274"/></g>' + nxt(256, 122, 10)
        + no(112, 144, REST_L, ((84, 16), (96, 0)), look=(12, 0))),
    'conferir': ('Nó examina com a lupa um dado que falta conferir',
        line('M28 264H212') + done(28, 264) + '<path d="M232 196L212 218" stroke="{ink}" stroke-width="10" stroke-linecap="round"/><circle cx="256" cy="168" r="36" fill="{body}" stroke="{ink}" stroke-width="8"/><path d="M256 150V172M256 186V186.1" stroke="{check}" stroke-width="9" stroke-linecap="round"/>'
        + no(124, 144, REST_L, ((92, 42), (86, 76)), look=(12, 0), face='think')),
    'pre-requisito': ('Nó coça a cabeça diante de uma etapa trancada',
        line('M28 264H172') + line('M188 264H302', True) + done(28, 264) + '<g fill="{body}" stroke="{aid}" stroke-width="6" stroke-linecap="round"><path d="M230 206V188a19 19 0 0 1 38 0V206" fill="none"/><rect x="218" y="204" width="62" height="48" rx="9"/><path d="M249 224V233"/></g>'
        + no(106, 144, REST_L, ((112, 0), (60, -30)), look=(10, 2), face='think', front='r')),
    'concluido': ('Nó pula no alto da serra com o capelo no ar',
        '<path d="M14 306L64 280L112 296L166 266L226 292L306 268V312H14Z" fill="{aid}" opacity=".18"/>' + line('M14 306L64 280L112 296L166 266L226 292L306 268') + ''.join(done(*p) for p in ((64, 280), (112, 296), (166, 266), (226, 292), (306, 268)))
        + no(160, 158, ((-100, 6), (-96, -38)), ((100, 6), (96, -38)), legs=(((-28, 78), (-58, 78)), ((28, 78), (58, 78))), face='happy', shut=True, hat=cap(10, 40))),
    'espera': ('Nó descansa sentado na trilha',
        line('M24 238H232') + line('M246 238L294 214', True) + done(24, 238) + todo(294, 214)
        + no(138, 172, ((-94, 30), (-78, 58)), ((94, 30), (78, 58)), legs=(((-28, 80), (-30, 104)), ((28, 80), (30, 104))), shut=True, face='calm')),
    'conversa-ia': ('Nó conversa com um robô pequeno',
        line('M28 264H296') + done(28, 264) + '<g fill="{body}" stroke="{ink}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M234 244V258M262 244V258M248 180V166"/><rect x="214" y="180" width="68" height="62" rx="16"/></g><g fill="{ink}"><circle cx="248" cy="162" r="7"/><circle cx="237" cy="208" r="5.5"/><circle cx="259" cy="208" r="5.5"/></g><path d="M238 224H258" stroke="{ink}" stroke-width="5" stroke-linecap="round"/>'
        '<path d="M212 76H290a12 12 0 0 1 12 12V118a12 12 0 0 1-12 12H226L208 142V130a12 12 0 0 1-8-12V88a12 12 0 0 1 12-12Z" fill="{body}" stroke="{aid}" stroke-width="6" stroke-linejoin="round"/><g fill="{aid}"><circle cx="231" cy="103" r="5"/><circle cx="251" cy="103" r="5"/><circle cx="271" cy="103" r="5"/></g>'
        + no(102, 144, REST_L, ((92, 26), (88, 0)), look=(12, 4))),
}


def svg(name, theme='light'):
    if name == 'rosto':
        label, box = 'Nó, mascote do Planejei', '0 0 184 184'
        art = f'<g transform="translate(92 114)"><g fill="{{body}}" stroke="{{ink}}" stroke-width="8" stroke-linecap="round"><circle r="{R}"/><g fill="none" stroke-width="7"><g fill="{{ink}}" stroke="none"><ellipse cx="-20" cy="-2" rx="6" ry="9"/><ellipse cx="20" cy="-2" rx="6" ry="9"/></g>{FACES["smile"]}</g></g>{cap()}</g>'
    else:
        (label, art), box = SCENES[name], '0 0 320 320'
    for k, v in THEMES[theme].items():
        art = art.replace('{%s}' % k, v)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}" role="img" aria-label="{label}">{art}</svg>'


if __name__ == '__main__':
    import xml.etree.ElementTree as ET
    OUT.mkdir(exist_ok=True)
    for n in [*SCENES, 'rosto']:
        for t in THEMES:
            s = svg(n, t)
            ET.fromstring(s)
            assert '{' not in s, n
            (OUT / f'no-{n}-{t}.svg').write_text(s + '\n')
    print(len(list(OUT.glob('*.svg'))), 'arquivos')
