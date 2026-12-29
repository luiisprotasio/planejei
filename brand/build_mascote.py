"""Vetoriza as cenas do Nó (mascote/fonte/*.png) em SVG chapado, tema claro e escuro.

Uso: python3 brand/build_mascote.py   (precisa de Pillow)
"""
import math
from pathlib import Path

OUT = Path(__file__).parent / 'mascote'
# ordem de pintura: cada camada cobre a anterior
COLORS = {'body': ('#FFFFFF', '#201F1F'), 'soft': ('#E2DFDF', '#4A4646'), 'aid': ('#625E5E', '#ABA6A6'), 'cap': ('#3D3A3A', '#5F5A5A'),
          'ink': ('#141414', '#F5F5F5'), 'red': ('#C8102E', '#C8102E'), 'check': ('#8A5A00', '#F2BE3E')}
CAP = (285, 260, 620, 440)
# cap: área do capelo; soft: áreas em que o cinza claro é do objeto e não sombra; holes: vãos que mostram o fundo; dots: pontos da trilha a padronizar
SCENES = {
    'boas-vindas': dict(alt='Nó caminha na trilha, acena e segura a bola vermelha, a próxima etapa', holes=[(530, 660)]),
    'comeco': dict(alt='Nó olha para o primeiro ponto da trilha', cap=(120, 255, 460, 440)),
    'recomendacao': dict(alt='Nó aponta para o cartão de uma matéria', holes=[(500, 650)], dots=[(326, 736, 25)]),
    'conferir': dict(alt='Nó examina com a lupa um dado que falta conferir', soft=[(690, 455, 800, 580)], holes=[(500, 650)]),
    'pre-requisito': dict(alt='Nó coça a cabeça diante de uma etapa trancada', soft=[(636, 595, 745, 745)], holes=[(500, 650), (690, 640), (632, 440)]),
    'concluido': dict(alt='Nó pula sobre a trilha completa, com o capelo no ar', cap=(275, 150, 600, 330), dots=[(507, 777, 25), (595, 830, 25), (773, 770, 25)]),
    'espera': dict(alt='Nó descansa sentado na trilha', holes=[(395, 566), (626, 566), (572, 613)], dots=[(144, 624, 25)]),
    'conversa-ia': dict(alt='Nó conversa com um robô pequeno', cap=(170, 290, 490, 480), soft=[(655, 490, 850, 775)], holes=[(385, 690), (746, 724)]),
}


def smooth(points):
    """Contorno fechado em curvas, com cantos preservados."""
    n, d = len(points), []
    def corner(i):
        (ax, ay), (bx, by), (cx, cy) = points[i - 1], points[i], points[(i + 1) % n]
        turn = abs(math.atan2(cy - by, cx - bx) - math.atan2(by - ay, bx - ax))
        return min(turn, 2 * math.pi - turn) > .9
    sharp = [corner(i) for i in range(n)]
    def handle(i, j, sign):
        if sharp[i]: return points[i]
        (px, py), (qx, qy), (x, y), (ox, oy) = points[i - 1], points[(i + 1) % n], points[i], points[j]
        chord = math.hypot(qx - px, qy - py) or 1
        k = sign * math.hypot(ox - x, oy - y) / 3 / chord
        return x + (qx - px) * k, y + (qy - py) * k
    f = lambda p: f'{p[0]:.1f} {p[1]:.1f}'
    for i in range(n):
        j = (i + 1) % n
        d.append(f'C{f(handle(i, j, 1))} {f(handle(j, i, -1))} {f(points[j])}')
    return f'M{f(points[0])}{"".join(d)}Z'


def simplify(pts, eps):
    keep, stack = {0, len(pts) - 1}, [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        size = math.hypot(x2 - x1, y2 - y1)
        best, at = eps, None
        for i in range(a + 1, b):
            x, y = pts[i]
            dist = abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / size if size else math.hypot(x - x1, y - y1)
            if dist > best: best, at = dist, i
        if at: keep.add(at); stack += [(a, at), (at, b)]
    return [pts[i] for i in sorted(keep)]


def trace(field, level, min_area=14):
    """Contornos (marching squares) de onde field < level."""
    w, h = field.size
    v, nxt = list(field.getdata()), {}
    cases = {1: ['LT'], 2: ['TR'], 3: ['LR'], 4: ['RB'], 5: ['LT', 'RB'], 6: ['TB'], 7: ['LB'], 8: ['BL'], 9: ['BT'], 10: ['TR', 'BL'], 11: ['BR'], 12: ['RL'], 13: ['RT'], 14: ['TL']}
    for y in range(h - 1):
        o = y * w
        if min(v[o:o + 2 * w]) >= level: continue
        for x in range(w - 1):
            a, b, c, e = v[o + x], v[o + x + 1], v[o + w + x + 1], v[o + w + x]
            k = (a < level) | (b < level) << 1 | (c < level) << 2 | (e < level) << 3
            if k in (0, 15): continue
            side = {'T': (2 * x + 1, 2 * y), 'R': (2 * x + 2, 2 * y + 1), 'B': (2 * x + 1, 2 * y + 2), 'L': (2 * x, 2 * y + 1)}
            for s, t in cases[k]: nxt[side[s]] = side[t]
    def point(key):
        X, Y = key
        x, y = X // 2, Y // 2
        p = v[y * w + x]
        q = v[y * w + x + 1] if X % 2 else v[(y + 1) * w + x]
        t = (level - p) / (q - p)
        return (x + t, y) if X % 2 else (x, y + t)
    paths = []
    while nxt:
        start = key = next(iter(nxt)); loop = []
        while key in nxt: loop.append(point(key)); key = nxt.pop(key)
        assert key == start, 'contorno aberto'
        if abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(loop, loop[1:] + loop[:1]))) / 2 < min_area: continue
        far = max(range(len(loop)), key=lambda i: math.dist(loop[0], loop[i]))
        ring = simplify(loop[:far + 1], .7)[:-1] + simplify(loop[far:] + loop[:1], .7)[:-1]
        if len(ring) > 2: paths.append(smooth(ring))
    return ''.join(paths)


def layers(img, cap=CAP, soft=(), holes=(), dots=(), **_):
    from PIL import Image, ImageChops, ImageDraw, ImageFilter
    img, blur = img.convert('RGB'), ImageFilter.GaussianBlur(.7)
    draw = ImageDraw.Draw(img)
    for x, y, r in dots: draw.ellipse((x - r, y - r, x + r, y + r), fill='#141414')
    r, g, b = img.split()
    gray, white = img.convert('L'), Image.new('L', img.size, 255)
    def only(field, boxes):
        out = white.copy()
        for box in boxes: out.paste(field.crop(box), box[:2])
        return out
    back = gray.point(lambda p: 255 if p > 200 else 0)
    for seed in [(0, 0), *holes]:
        assert back.getpixel(seed) == 255, seed
        ImageDraw.floodfill(back, seed, 128)
    back = back.point(lambda p: 255 if p == 128 else 0).filter(ImageFilter.MaxFilter(5))
    outside = gray.copy(); outside.paste(255, cap)
    return {'body': trace(back.filter(blur), 128), 'soft': trace(only(gray, soft).filter(blur), 240, 60), 'aid': trace(outside.filter(blur), 150),
            'cap': trace(only(gray, [cap]).filter(blur), 128), 'ink': trace(gray.filter(blur), 42),
            'red': trace(ImageChops.invert(ImageChops.subtract(r, ImageChops.lighter(g, b))).filter(blur), 255 - 72),
            'check': trace(ImageChops.invert(ImageChops.subtract(ImageChops.darker(r, g), b)).filter(blur), 255 - 40)}


def face(img):
    """Só corpo, rosto e capelo, a partir da pose oficial."""
    from PIL import Image, ImageDraw
    img = img.convert('RGB')
    cx, cy, q = 507, 491.5, 132.5  # círculo do corpo medido na fonte
    keep = Image.new('L', img.size, 0); d = ImageDraw.Draw(keep)
    d.ellipse((cx - q, cy - q, cx + q, cy + q), fill=255); d.rectangle((290, 250, 620, 400), fill=255); d.rectangle((370, 390, 440, 432), fill=255); d.rectangle((314, 380, 357, 495), fill=255)
    out = Image.new('RGB', img.size, 'white'); out.paste(img, mask=keep)
    d = ImageDraw.Draw(out)
    d.rectangle((cx - q, 500, cx - q + 36, 550), fill='white'); d.rectangle((cx + q - 9, 490, cx + q, 540), fill='white')
    d.arc((cx - q, cy - q, cx + q, cy + q), -5, 200, fill='#141414', width=8)
    return out
    back = gray.point(lambda p: 255 if p > 200 else 0)
    for seed in [(0, 0), *holes]:
        assert back.getpixel(seed) == 255, seed
        ImageDraw.floodfill(back, seed, 128)
    back = back.point(lambda p: 255 if p == 128 else 0).filter(ImageFilter.MaxFilter(5))
    outside = gray.copy(); outside.paste(255, cap)
    return {'body': trace(back.filter(blur), 128), 'soft': trace(only(gray, soft).filter(blur), 240, 60), 'aid': trace(outside.filter(blur), 150),
            'cap': trace(only(gray, [cap]).filter(blur), 128), 'ink': trace(gray.filter(blur), 42),
            'red': trace(ImageChops.invert(ImageChops.subtract(r, ImageChops.lighter(g, b))).filter(blur), 255 - 72),
            'check': trace(ImageChops.invert(ImageChops.subtract(ImageChops.darker(r, g), b)).filter(blur), 255 - 40)}


def face(img):
    """Só corpo, rosto e capelo, a partir da pose oficial."""
    from PIL import Image, ImageDraw
    img = img.convert('RGB')
    cx, cy, q = 507, 491.5, 132.5  # círculo do corpo medido na fonte
    keep = Image.new('L', img.size, 0); d = ImageDraw.Draw(keep)
    d.ellipse((cx - q, cy - q, cx + q, cy + q), fill=255); d.rectangle((290, 250, 620, 400), fill=255); d.rectangle((370, 390, 440, 432), fill=255); d.rectangle((314, 380, 357, 495), fill=255)
    out = Image.new('RGB', img.size, 'white'); out.paste(img, mask=keep)
    d = ImageDraw.Draw(out)
    d.rectangle((cx - q, cy + 8, cx - q + 32, cy + 60), fill='white'); d.rectangle((cx + q - 14, cy, cx + q, cy + 40), fill='white')
    d.arc((cx - q, cy - q, cx + q, cy + q), -5, 200, fill='#141414', width=9)
    return out


def svg(name, theme='light'):
    return (OUT / f'no-{name}-{theme}.svg').read_text().strip()


if __name__ == '__main__':
    import xml.etree.ElementTree as ET
    from PIL import Image
    jobs = [(n, Image.open(OUT / 'fonte' / f'no-{n}.png'), s, '102 100 820 820') for n, s in SCENES.items()]
    jobs.append(('rosto', face(jobs[0][1]), dict(alt='Nó, mascote do Planejei'), '272 252 388 388'))
    for name, img, spec, box in jobs:
        paths = layers(img, **spec)
        for i, theme in enumerate(('light', 'dark')):
            art = ''.join(f'<path fill="{COLORS[k][i]}" fill-rule="evenodd" d="{d}"/>' for k, d in paths.items() if d)
            doc = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}" role="img" aria-label="{spec["alt"]}">{art}</svg>'
            ET.fromstring(doc)
            (OUT / f'no-{name}-{theme}.svg').write_text(doc + '\n')
        print(name, len(doc) // 1024, 'KB')
