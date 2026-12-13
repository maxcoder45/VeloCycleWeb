#!/usr/bin/env python3
"""Crée les enregistrements des mots d'énergie de la coach avec edge-tts (voix neuronales de Microsoft).

Installation (une seule fois) :   python3 -m pip install edge-tts
Utilisation, depuis la racine du dépôt :
    python3 outils/generer_voix.py                     # Sylvie et Antoine (français du Canada)
    python3 outils/generer_voix.py --voix sylvie       # une seule voix
    python3 outils/generer_voix.py --refaire           # recrée aussi les fichiers déjà présents

Les textes viennent de energie.js. Chaque fichier est nommé d'après son moment, son texte et sa voix
(ex. voix/depart-allez-allez-sylvie.mp3), puis la liste est écrite dans voix/manifeste.js pour l'appli.
Après avoir modifié energie.js, relancer le script : seuls les nouveaux textes sont créés, et les
fichiers qui ne servent plus sont supprimés.

Autres voix françaises possibles (à ajouter dans VOIX) : fr-CA-JeanNeural, fr-CA-ThierryNeural,
fr-FR-DeniseNeural, fr-FR-HenriNeural, fr-FR-EloiseNeural.
"""
import argparse
import asyncio
import json
import re
import sys
import unicodedata
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DOSSIER = RACINE / 'voix'
VOIX = {'sylvie': 'fr-CA-SylvieNeural', 'antoine': 'fr-CA-AntoineNeural'}
# Débit et hauteur par moment : plus vif pour les efforts, plus posé pour la récupération.
REGLAGES = {
    'depart':  ('+12%', '+4Hz'),
    'sprint':  ('+18%', '+6Hz'),
    'dernier': ('+12%', '+5Hz'),
    'bravo':   ('+8%', '+4Hz'),
    'tienbon': ('+10%', '+3Hz'),
    'recup':   ('-5%', '+0Hz'),
    'fin':     ('+5%', '+3Hz'),
}


def lire_energie():
    texte = (RACINE / 'energie.js').read_text(encoding='utf-8')
    return json.loads(texte[texte.index('{'):texte.rindex('}') + 1])


def nom_fichier(moment, texte, voix):
    s = unicodedata.normalize('NFKD', texte).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')[:40]
    return f'{moment}-{s}-{voix}.mp3'


async def creer(texte, voix, debit, hauteur, chemin):
    import edge_tts
    await edge_tts.Communicate(texte, VOIX[voix], rate=debit, pitch=hauteur).save(str(chemin))


async def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--voix', default=','.join(VOIX), help='voix à créer, séparées par des virgules (défaut : toutes)')
    p.add_argument('--refaire', action='store_true', help='recréer les fichiers déjà présents')
    args = p.parse_args()
    voix_choisies = [v.strip() for v in args.voix.split(',') if v.strip()]
    for v in voix_choisies:
        if v not in VOIX:
            raise SystemExit(f'Voix inconnue : {v} (connues : {", ".join(VOIX)})')

    try:
        import edge_tts  # noqa: F401
    except ImportError:
        raise SystemExit('Module edge-tts introuvable pour ce Python. Installe-le avec le même Python :\n'
                         f'    "{sys.executable}" -m pip install edge-tts')

    DOSSIER.mkdir(exist_ok=True)
    clips, a_faire = [], []
    for moment, textes in lire_energie().items():
        debit, hauteur = REGLAGES.get(moment, ('+0%', '+0Hz'))
        for texte in textes:
            for v in VOIX:  # toutes les voix vont au manifeste si leur fichier existe
                f = nom_fichier(moment, texte, v)
                clips.append({'c': moment, 't': texte, 'v': v, 'f': f})
                if v in voix_choisies and (args.refaire or not (DOSSIER / f).exists()):
                    a_faire.append((texte, v, debit, hauteur, DOSSIER / f))

    print(f'{len(a_faire)} enregistrements à créer…')
    for i, (texte, v, debit, hauteur, chemin) in enumerate(a_faire, 1):
        for essai in range(3):
            try:
                await creer(texte, v, debit, hauteur, chemin)
                break
            except Exception as e:  # réseau capricieux : on réessaie
                if essai == 2:
                    raise SystemExit(f'Échec pour « {texte} » ({v}) : {e}')
                await asyncio.sleep(2)
        print(f'  {i}/{len(a_faire)}  {chemin.name}')

    # ménage : fichiers qui ne correspondent plus à aucun texte
    gardes = {c['f'] for c in clips}
    for vieux in DOSSIER.glob('*.mp3'):
        if vieux.name not in gardes and any(vieux.name.endswith(f'-{v}.mp3') for v in voix_choisies):
            vieux.unlink()
    presents = [c for c in clips if (DOSSIER / c['f']).exists()]
    contenu = ('// Fichier généré par outils/generer_voix.py : la liste des mots d\'énergie enregistrés (dossier voix/).\n'
               'const CLIPS = [\n' + ''.join(f'  {json.dumps(c, ensure_ascii=False)},\n' for c in presents) + '];\n')
    (DOSSIER / 'manifeste.js').write_text(contenu, encoding='utf-8')
    print(f'voix/manifeste.js : {len(presents)} enregistrements. Change le numéro ?v= dans index.html, puis pousse le dossier voix/.')


if __name__ == '__main__':
    asyncio.run(main())
