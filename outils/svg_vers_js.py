#!/usr/bin/env python3
"""Convertit les illustrations SVG (dossier illustrations/) en pieces.js pour l'appli.

Usage, depuis la racine du dépôt :  python3 outils/svg_vers_js.py

Chaque groupe <g id="..."> de premier niveau devient une pièce : ses formes (chemins SVG,
avec leur classe de couleur) et ses pivots, en coordonnées locales du groupe (la
translation de mise en page de la planche est ignorée). Les segments de la queue de
cheval (qdc-seg-N) deviennent des pièces à part. Les styles CSS donnent les couleurs
et traits par défaut ; l'appli remplace les couleurs de la tenue.
"""
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SOURCES = ['femme.svg', 'homme.svg', 'velo.svg', 'decor.svg', 'effets.svg', 'mains.svg']
NS = '{http://www.w3.org/2000/svg}'


def nombre(v):
    return float(v) if v is not None else 0.0


def fmt(x):
    s = f'{x:.2f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def chemin(el):
    """Chemin SVG (attribut d) pour un élément de forme."""
    tag = el.tag.replace(NS, '')
    a = el.attrib
    if tag == 'path':
        return ' '.join(a['d'].split())
    if tag == 'circle':
        cx, cy, r = nombre(a.get('cx')), nombre(a.get('cy')), nombre(a.get('r'))
        return (f'M {fmt(cx - r)},{fmt(cy)} A {fmt(r)},{fmt(r)} 0 1 0 {fmt(cx + r)},{fmt(cy)} '
                f'A {fmt(r)},{fmt(r)} 0 1 0 {fmt(cx - r)},{fmt(cy)} Z')
    if tag == 'line':
        return (f'M {fmt(nombre(a.get("x1")))},{fmt(nombre(a.get("y1")))} '
                f'L {fmt(nombre(a.get("x2")))},{fmt(nombre(a.get("y2")))}')
    if tag == 'ellipse':
        cx, cy, rx, ry = (nombre(a.get(k)) for k in ('cx', 'cy', 'rx', 'ry'))
        return (f'M {fmt(cx - rx)},{fmt(cy)} A {fmt(rx)},{fmt(ry)} 0 1 0 {fmt(cx + rx)},{fmt(cy)} '
                f'A {fmt(rx)},{fmt(ry)} 0 1 0 {fmt(cx - rx)},{fmt(cy)} Z')
    if tag in ('polygon', 'polyline'):
        v = [float(n) for n in re.split(r'[\s,]+', a.get('points', '').strip()) if n]
        pts = [f'{fmt(v[i])},{fmt(v[i + 1])}' for i in range(0, len(v) - 1, 2)]
        return 'M ' + ' L '.join(pts) + (' Z' if tag == 'polygon' else '')
    if tag == 'rect':
        x, y, w, h = (nombre(a.get(k)) for k in ('x', 'y', 'width', 'height'))
        r = min(nombre(a.get('rx')), w / 2, h / 2)
        if r <= 0:
            return f'M {fmt(x)},{fmt(y)} h {fmt(w)} v {fmt(h)} h {fmt(-w)} Z'
        return (f'M {fmt(x + r)},{fmt(y)} H {fmt(x + w - r)} A {fmt(r)},{fmt(r)} 0 0 1 {fmt(x + w)},{fmt(y + r)} '
                f'V {fmt(y + h - r)} A {fmt(r)},{fmt(r)} 0 0 1 {fmt(x + w - r)},{fmt(y + h)} '
                f'H {fmt(x + r)} A {fmt(r)},{fmt(r)} 0 0 1 {fmt(x)},{fmt(y + h - r)} '
                f'V {fmt(y + r)} A {fmt(r)},{fmt(r)} 0 0 1 {fmt(x + r)},{fmt(y)} Z')
    return None


def styles(racine):
    """Règles CSS simples : .classe { fill: …; stroke: …; stroke-width: …; fill-opacity: … }"""
    css = ''.join(el.text or '' for el in racine.iter(NS + 'style'))
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    res = {}
    for nom, corps in re.findall(r'\.([\w-]+)\s*\{([^}]*)\}', css):
        props = dict((k.strip(), v.strip()) for k, v in
                     (p.split(':', 1) for p in corps.split(';') if ':' in p))
        s = {}
        if props.get('fill', 'none') != 'none':
            s['f'] = props['fill']
        if 'fill-opacity' in props:
            s['o'] = float(props['fill-opacity'])
        if props.get('stroke', 'none') != 'none' and nom != 'pivot-marker':
            s['s'] = props['stroke']
            s['w'] = float(props.get('stroke-width', 1))
            if 'stroke-opacity' in props:
                s['so'] = float(props['stroke-opacity'])
        res[nom] = s
    return res


def piece(groupe):
    formes, pivots = [], {}

    def parcourir(el, dans_pivots=False):
        for e in el:
            tag = e.tag.replace(NS, '')
            if tag == 'g':
                if e.get('id', '').startswith('qdc-seg-'):
                    continue  # pièce à part
                parcourir(e, dans_pivots or 'pivots' in e.get('class', ''))
            elif dans_pivots:
                if e.get('id'):
                    pivots[e.get('id').replace('pivot-', '')] = [nombre(e.get('cx')), nombre(e.get('cy'))]
            else:
                d = chemin(e)
                if d:
                    formes.append({'c': e.get('class', ''), 'd': d})

    parcourir(groupe)
    return {'pivots': pivots, 'formes': formes}


def main():
    pieces, style = {}, {}
    for nom in SOURCES:
        racine = ET.parse(RACINE / 'illustrations' / nom).getroot()
        for cle, s in styles(racine).items():
            style.setdefault(cle, s)
        for g in racine.findall(NS + 'g'):
            pieces[g.get('id')] = piece(g)
            for seg in g.iter(NS + 'g'):
                if seg.get('id', '').startswith('qdc-seg-'):
                    pieces[seg.get('id')] = piece(seg)
    sortie = ('// Fichier généré par outils/svg_vers_js.py à partir du dossier illustrations/ : ne pas modifier à la main.\n'
              f'const STYLES_PIECES = {json.dumps(style, ensure_ascii=False)};\n'
              'const PIECES = {\n' +
              ''.join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)},\n' for k, v in pieces.items()) +
              '};\n')
    (RACINE / 'pieces.js').write_text(sortie, encoding='utf-8')
    print(f'pieces.js : {len(pieces)} pièces')


if __name__ == '__main__':
    main()
