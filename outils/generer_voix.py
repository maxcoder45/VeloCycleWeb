#!/usr/bin/env python3
"""Enregistre les phrases du partenaire (Antoine et Sylvie) et les morceaux de l'annonceur (Thierry et Denise)
avec edge-tts, voix neuronales de Microsoft.

À installer une seule fois :
    python3 -m pip install edge-tts
    winget install ffmpeg            (Windows ; sur Mac : brew install ffmpeg)

Utilisation, depuis la racine du dépôt :
    python3 outils/generer_voix.py                    # essai d'écoute, confirmation, puis tout le reste
    python3 outils/generer_voix.py --refaire CF17     # refait une phrase (par son code ou son texte)
    python3 outils/generer_voix.py --tout             # refait tout
    python3 outils/generer_voix.py --voix sylvie      # une seule voix
    python3 outils/generer_voix.py --oui              # sans essai ni confirmation
    python3 outils/generer_voix.py --essai-annonceur  # écouter les voix candidates pour l'annonceur

Les phrases viennent de partenaire.js (tronc commun) et des fichiers de chaque appareil (partenaire-velo.js,
partenaire-elliptique.js, partenaire-course.js) ; les morceaux de l'annonceur, de annonceur.js (l'appli les
assemble en annonces). Chaque enregistrement est nettoyé avec ffmpeg : silence coupé au
début et à la fin, basses inutiles retirées, compression douce de la voix, puis volume mis au même niveau
pour toutes les phrases (mesure EBU R128) avec un limiteur qui empêche toute saturation. Le script écrit ensuite voix/manifeste.js (la liste pour l'appli), la page
d'écoute voix/ecoute.html, et change le numéro ?v= du manifeste dans index.html.
Après une modification de partenaire.js, relance le script : seules les phrases nouvelles ou modifiées
sont enregistrées, et les fichiers devenus inutiles sont supprimés.
"""
import argparse
import asyncio
import hashlib
import html
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import webbrowser
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DOSSIER = RACINE / 'voix'
ESSAI = DOSSIER / 'essai'
VOIX = {'antoine': 'fr-CA-AntoineNeural', 'sylvie': 'fr-CA-SylvieNeural',
        'thierry': 'fr-CA-ThierryNeural', 'denise': 'fr-FR-DeniseNeural'}
NOMS = {'antoine': 'Antoine', 'sylvie': 'Sylvie', 'thierry': 'Thierry', 'denise': 'Denise'}
PARTENAIRES = ['antoine', 'sylvie']
ANNONCEURS = ['thierry', 'denise']
CHAMP = {'antoine': 'a', 'sylvie': 's'}  # version accordée de la phrase, sinon « t »

# Débit par moment : à peine plus vif pour les efforts, posé pour la récupération et les conseils.
# Jamais plus de +10 % : au-delà, la voix devient moins naturelle. Hauteur inchangée.
DEBITS = {
    'departEffort': '+8%', 'sprint': '+10%', 'dernier': '+6%', 'finEffort': '+6%', 'finBloc': '+5%',
    'avantBloc': '+3%', 'miBloc': '+3%', 'avantDernier': '+3%', 'longEffort': '+2%',
    'recup': '-4%', 'conseil': '-2%',
}
# Moments pris pour l'essai d'écoute (une phrase de chacun, par voix).
MOMENTS_ESSAI = ['departSeance', 'departEffort', 'cote', 'sprint', 'longEffort', 'dernier', 'finBloc', 'conseil', 'annonceur']
NOMS_MOMENTS = {
    'departSeance': 'Départ de la séance', 'avantBloc': 'Avant un bloc', 'departEffort': "Départ d'un effort",
    'cote': 'Côte', 'sprint': 'Sprint', 'platDescente': 'Plat et descente', 'longEffort': 'Pendant un long effort',
    'finEffort': "Fin d'un long effort", 'miBloc': 'Mi-bloc', 'avantDernier': 'Avant-dernier',
    'dernier': 'Dernier effort', 'finBloc': 'Fin de bloc', 'recup': 'Récupération', 'conseil': 'Conseils de forme',
    'finSeance': 'Fin de séance', 'annonceur': "Annonceur (morceaux assemblés par l'appli)",
}
# Nettoyage : silence coupé au début et à la fin, passe-haut léger, puis compression douce de la voix
# (comme à la radio) : elle réduit l'écart entre les crêtes et le reste, pour que les voix aux crêtes
# fortes (Antoine) atteignent le même volume que les autres sans écrêtage.
FILTRE = ('silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.04,'
          'areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.08,areverse,'
          'highpass=f=70,acompressor=threshold=-24dB:ratio=3:attack=4:release=80:knee=4')
CIBLE = -16.0   # volume visé (LUFS), le même pour toutes les phrases et les deux voix
CRETE = 0.84    # crête maximale (≈ −1,5 dB)
SORTIE = ['-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-q:a', '3']


# Tronc commun d'abord, puis les phrases de chaque appareil (mêmes catégories : les listes s'ajoutent).
FICHIERS_PHRASES = ['partenaire.js', 'partenaire-velo.js', 'partenaire-elliptique.js', 'partenaire-course.js']


def lire_phrases():
    phrases = {}
    for nom in FICHIERS_PHRASES:
        texte = (RACINE / nom).read_text(encoding='utf-8')
        debut = texte.index('= {') + 2
        for cat, liste in json.loads(texte[debut:texte.index('\n};', debut) + 2]).items():
            phrases.setdefault(cat, []).extend(liste)
    return phrases


def lire_fragments():
    texte = (RACINE / 'annonceur.js').read_text(encoding='utf-8')
    debut = texte.index('FRAGMENTS_ANNONCEUR = [') + len('FRAGMENTS_ANNONCEUR = ')
    return json.loads(texte[debut:texte.index('\n];', debut) + 2])


def slug(texte):
    s = unicodedata.normalize('NFKD', texte).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')[:36]


def tous_les_clips(phrases, fragments=None):
    clips = []
    for cat, liste in phrases.items():
        for e in liste:
            for v in PARTENAIRES:
                t = e.get(CHAMP[v]) or e['t']
                clips.append({'c': cat, 'id': e['id'], 'v': v, 't': t, 'f': f"{e['id'].lower()}-{slug(t)}-{v}.mp3"})
    # annonceur : un clip par morceau et par voix ; le code vient du texte (il reste le même d'une fois à l'autre)
    for t in (lire_fragments() if fragments is None else fragments):
        code = 'AN-' + hashlib.sha1(t.encode('utf-8')).hexdigest()[:6].upper()
        for v in ANNONCEURS:
            clips.append({'c': 'annonceur', 'id': code, 'v': v, 't': t, 'f': f"an-{slug(t)}-{code[3:].lower()}-{v}.mp3"})
    return clips


def ffmpeg(*args):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-y', *args], capture_output=True, text=True,
                       encoding='utf-8', errors='replace')
    if r.returncode:
        raise RuntimeError(r.stderr.strip().splitlines()[-1] if r.stderr.strip() else 'ffmpeg a échoué')
    return r.stderr


def nettoyer(brut, sortie):
    """Mesure le volume de la phrase (EBU R128), puis applique le gain exact pour atteindre la cible.
    Un limiteur à anticipation retient les rares crêtes brèves au-dessus du maximum, sans écrêtage audible."""
    mesure = ffmpeg('-i', str(brut), '-af', f'{FILTRE},loudnorm=print_format=json', '-f', 'null', '-')
    try:
        niveau = float(json.loads(mesure[mesure.rindex('{'):mesure.rindex('}') + 1])['input_i'])
    except (ValueError, KeyError):
        niveau = CIBLE  # phrase trop courte pour être mesurée : on la laisse telle quelle
    gain = max(-12.0, min(18.0, CIBLE - niveau))
    ffmpeg('-i', str(brut), '-af', f'{FILTRE},volume={gain:.2f}dB,alimiter=limit={CRETE}:attack=2:release=40:level=false',
           *SORTIE, str(sortie))


async def enregistrer(clip, dossier, limite):
    import edge_tts
    async with limite:
        with tempfile.TemporaryDirectory() as tmp:
            brut = Path(tmp) / 'brut.mp3'
            for essai in range(3):
                try:
                    debit = DEBITS.get(clip['c'], '+0%')
                    await edge_tts.Communicate(clip['t'], VOIX[clip['v']], rate=debit).save(str(brut))
                    break
                except Exception as e:  # réseau capricieux : on réessaie
                    if essai == 2:
                        raise SystemExit(f"Échec pour « {clip['t']} » ({clip['v']}) : {e}")
                    await asyncio.sleep(2)
            await asyncio.to_thread(nettoyer, brut, dossier / clip['f'])


async def enregistrer_tout(clips, dossier):
    dossier.mkdir(parents=True, exist_ok=True)
    limite = asyncio.Semaphore(4)
    fait = 0

    async def un(c):
        nonlocal fait
        await enregistrer(c, dossier, limite)
        fait += 1
        print(f"  {fait}/{len(clips)}  {NOMS[c['v']]} : {c['t']}")
    await asyncio.gather(*(un(c) for c in clips))


def page_ecoute(clips, titre, chemin, prefixe=''):
    """Page HTML : chaque phrase avec un lecteur par voix, rangées par moment."""
    par_id = {}
    for c in clips:
        par_id.setdefault((c['c'], c['id']), {})[c['v']] = c
    lignes, cat_prec = [], None
    for (cat, ident), vs in par_id.items():
        if cat != cat_prec:
            lignes.append(f'<tr><th colspan="3">{html.escape(NOMS_MOMENTS.get(cat, cat))}</th></tr>')
            cat_prec = cat
        cellules = ''.join(
            f'<td><div>{html.escape(vs[v]["t"])}</div><audio controls preload="none" src="{prefixe}{vs[v]["f"]}"></audio></td>'
            if v in vs else '<td></td>' for v in VOIX)
        lignes.append(f'<tr><td class="id">{ident}</td>{cellules}</tr>')
    entetes = ''.join(f'<th>{NOMS[v]}</th>' for v in VOIX)
    chemin.write_text(f"""<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(titre)}</title>
<style>
body {{ font-family: system-ui, sans-serif; background: #0d1424; color: #e8edf7; margin: 2rem auto; max-width: 980px; padding: 0 1rem; }}
table {{ border-collapse: collapse; width: 100%; }}
th {{ text-align: left; padding: 1.2rem .4rem .4rem; color: #8fa0c2; }}
td {{ padding: .5rem .4rem; border-top: 1px solid #22304d; vertical-align: top; }}
td.id {{ color: #8fa0c2; width: 4rem; }}
audio {{ width: 100%; height: 34px; margin-top: .3rem; }}
</style></head><body>
<h1>{html.escape(titre)}</h1>
<p>Code de la phrase, puis la version de chaque voix (partenaire : Antoine et Sylvie ; annonceur : Thierry et Denise).
Pour refaire une phrase : <code>python3 outils/generer_voix.py --refaire CODE</code></p>
<table><tr><th></th>{entetes}</tr>{''.join(lignes)}</table>
</body></html>
""", encoding='utf-8')


# ---------- Essai des voix candidates pour l'annonceur (V3.4) ----------
# L'annonceur aura une voix d'homme et une voix de femme, autres qu'Antoine et Sylvie (le partenaire).
CANDIDATES = [
    ('Thierry', 'Homme · Québec', 'fr-CA-ThierryNeural'),
    ('Jean', 'Homme · Québec', 'fr-CA-JeanNeural'),
    ('Henri', 'Homme · France', 'fr-FR-HenriNeural'),
    ('Fabrice', 'Homme · Suisse', 'fr-CH-FabriceNeural'),
    ('Gérard', 'Homme · Belgique', 'fr-BE-GerardNeural'),
    ('Denise', 'Femme · France', 'fr-FR-DeniseNeural'),
    ('Vivienne', 'Femme · France', 'fr-FR-VivienneMultilingualNeural'),
    ('Ariane', 'Femme · Suisse', 'fr-CH-ArianeNeural'),
    ('Charline', 'Femme · Belgique', 'fr-BE-CharlineNeural'),
]
# Phrases d'essai : dites d'un seul tenant, sauf « assemble » : des morceaux enregistrés à part puis
# enchaînés, comme l'appli le fera (les annonces changent avec la séance).
PHRASES_ANNONCEUR = [
    ('depart', 'Départ', ['Bonne séance. Première étape : Échauffement. Résistance 3.']),
    ('entier', 'Annonce, phrase entière', ['Ensuite : Côte, 5 fois 40 secondes. Monte la résistance à 8, bras actifs.']),
    ('assemble', 'Même annonce, en morceaux', ['Ensuite :', 'Côte,', '5 fois', '40 secondes.', 'Monte la résistance à 8,', 'bras actifs.']),
    ('course', 'Course', ['La suite : Course, 6 fois 1 minute. On court.']),
    ('d15', 'Fin d\'effort', ['Dernières 15 secondes.']),
    ('pince', 'Tapis', ["Branche la pince d'arrêt d'urgence de ton tapis avant de partir."]),
]
DOSSIER_ESSAI_ANNONCEUR = RACINE / 'outils' / 'essai-annonceur'


def pause_apres(morceau):
    """Silence entre deux morceaux, selon la ponctuation (en secondes)."""
    return 0.32 if morceau.endswith(('.', '!', '?')) else 0.16 if morceau.endswith((',', ':')) else 0.06


async def essai_annonceur():
    import edge_tts
    dossier = DOSSIER_ESSAI_ANNONCEUR
    shutil.rmtree(dossier, ignore_errors=True)
    dossier.mkdir(parents=True)
    limite = asyncio.Semaphore(4)

    async def morceau(texte, code_voix, sortie):
        async with limite:
            with tempfile.TemporaryDirectory() as tmp:
                brut = Path(tmp) / 'brut.mp3'
                for essai in range(3):
                    try:
                        await edge_tts.Communicate(texte, code_voix).save(str(brut))
                        break
                    except Exception as e:
                        if essai == 2:
                            raise SystemExit(f'Échec pour « {texte} » ({code_voix}) : {e}')
                        await asyncio.sleep(2)
                await asyncio.to_thread(nettoyer, brut, sortie)

    async def une_phrase(nom, code_voix, cle, morceaux):
        sortie = dossier / f'{slug(nom)}-{cle}.mp3'
        if len(morceaux) == 1:
            await morceau(morceaux[0], code_voix, sortie)
        else:
            parts = [dossier / f'{slug(nom)}-{cle}-{i}.mp3' for i in range(len(morceaux))]
            await asyncio.gather(*(morceau(m, code_voix, f) for m, f in zip(morceaux, parts)))
            # enchaînement avec de courts silences, comme dans l'appli
            entrees, filtres = [], []
            for i, (m, f) in enumerate(zip(morceaux, parts)):
                entrees += ['-i', str(f)]
                filtres.append(f'[{i}]apad=pad_dur={pause_apres(m) if i < len(parts) - 1 else 0}[a{i}]')
            chaine = ';'.join(filtres) + ';' + ''.join(f'[a{i}]' for i in range(len(parts))) + f'concat=n={len(parts)}:v=0:a=1'
            await asyncio.to_thread(ffmpeg, *entrees, '-filter_complex', chaine, *SORTIE, str(sortie))
            for f in parts:
                f.unlink()
        print(f'  {nom} : {" ".join(morceaux)}')
        return sortie

    print(f"Essai de l'annonceur : {len(CANDIDATES)} voix × {len(PHRASES_ANNONCEUR)} phrases…")
    await asyncio.gather(*(une_phrase(nom, code, cle, morceaux)
                           for nom, _, code in CANDIDATES for cle, _, morceaux in PHRASES_ANNONCEUR))

    entetes = ''.join(f'<th>{html.escape(titre)}<div class="t">{html.escape(" ".join(m))}</div></th>'
                      for _, titre, m in PHRASES_ANNONCEUR)
    lignes = ''.join(
        f'<tr><td class="nom"><b>{html.escape(nom)}</b><div class="t">{html.escape(genre)}</div></td>'
        + ''.join(f'<td><audio controls preload="none" src="{slug(nom)}-{cle}.mp3"></audio></td>' for cle, _, _ in PHRASES_ANNONCEUR)
        + '</tr>' for nom, genre, _ in CANDIDATES)
    page = dossier / 'ecoute.html'
    page.write_text(f"""<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cardio Coach Intérieur · voix de l'annonceur</title>
<style>
body {{ font-family: system-ui, sans-serif; background: #0d1424; color: #e8edf7; margin: 2rem; }}
table {{ border-collapse: collapse; }}
th {{ text-align: left; padding: .4rem; color: #8fa0c2; vertical-align: bottom; min-width: 11rem; }}
td {{ padding: .4rem; border-top: 1px solid #22304d; }}
.t {{ font-weight: 400; font-size: .8rem; color: #8fa0c2; }}
td.nom {{ white-space: nowrap; }}
audio {{ width: 11rem; height: 34px; }}
</style></head><body>
<h1>Voix de l'annonceur : essai</h1>
<p>Choisis une voix d'homme et une voix de femme. Compare surtout « phrase entière » et « en morceaux » :
l'appli assemblera les annonces à partir de morceaux.</p>
<table><tr><th></th>{entetes}</tr>{lignes}</table>
</body></html>
""", encoding='utf-8')
    print(f'\nÉcoute l\'essai dans ton navigateur : {page}')
    webbrowser.open(page.as_uri())
    print("Ce dossier d'essai n'est pas à pousser (il est ignoré par git).")


def demander(question):
    try:
        return input(question).strip().lower() in ('o', 'oui', 'y', 'yes')
    except EOFError:
        return False


def verifier_outils():
    try:
        import edge_tts  # noqa: F401
    except ImportError:
        raise SystemExit('Module edge-tts introuvable pour ce Python. Installe-le avec le même Python :\n'
                         f'    "{sys.executable}" -m pip install edge-tts')
    if not shutil.which('ffmpeg'):
        raise SystemExit("ffmpeg est introuvable. Installe-le, puis ouvre un nouveau terminal :\n"
                         "    Windows : winget install ffmpeg\n    Mac : brew install ffmpeg\n"
                         "    Linux : sudo apt install ffmpeg")


def ecrire_manifeste(clips):
    presents = [c for c in clips if (DOSSIER / c['f']).exists()]
    contenu = ("// Fichier généré par outils/generer_voix.py : les phrases du partenaire et les morceaux de l'annonceur enregistrés (dossier voix/).\n"
               'const CLIPS = [\n' + ''.join(f'  {json.dumps(c, ensure_ascii=False)},\n' for c in presents) + '];\n')
    (DOSSIER / 'manifeste.js').write_text(contenu, encoding='utf-8')
    page_ecoute(presents, 'Cardio Coach Intérieur · voix enregistrées', DOSSIER / 'ecoute.html')
    # nouveau numéro pour le manifeste dans index.html : le téléphone ne garde pas l'ancienne liste en cache
    index = RACINE / 'index.html'
    version = hashlib.sha1(contenu.encode('utf-8')).hexdigest()[:8]
    page = index.read_text(encoding='utf-8')
    nouvelle = re.sub(r'(voix/manifeste\.js\?v=)[^"]*', rf'\g<1>{version}', page)
    if nouvelle != page:
        index.write_text(nouvelle, encoding='utf-8')
    return presents


async def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--voix', default=','.join(VOIX), help='voix à enregistrer, séparées par des virgules')
    p.add_argument('--refaire', nargs='+', metavar='PHRASE', help='codes (ex. CF17) ou textes des phrases à refaire')
    p.add_argument('--tout', action='store_true', help='refaire toutes les phrases')
    p.add_argument('--oui', action='store_true', help="sans essai d'écoute ni confirmation")
    p.add_argument('--essai-annonceur', action='store_true', help="enregistre un essai des voix candidates pour l'annonceur")
    args = p.parse_args()
    if args.essai_annonceur:
        verifier_outils()
        await essai_annonceur()
        return
    voix = [v.strip() for v in args.voix.split(',') if v.strip()]
    for v in voix:
        if v not in VOIX:
            raise SystemExit(f'Voix inconnue : {v} (connues : {", ".join(VOIX)})')

    clips = tous_les_clips(lire_phrases())
    DOSSIER.mkdir(exist_ok=True)
    cibles = {r.lower() for r in args.refaire or []}
    vise = lambda c: c['id'].lower() in cibles or c['t'].lower() in cibles  # noqa: E731
    if cibles and not any(vise(c) for c in clips):
        raise SystemExit(f"Aucune phrase ne correspond à : {', '.join(args.refaire)}")
    a_faire = [c for c in clips if c['v'] in voix
               and (args.tout or (vise(c) if cibles else not (DOSSIER / c['f']).exists()))]

    if a_faire:
        verifier_outils()
        # Essai d'écoute avant une grosse génération
        if not args.oui and len(a_faire) > 16:
            echantillon = []
            for v in voix:
                for cat in MOMENTS_ESSAI:
                    n = 4 if cat == 'annonceur' else 1
                    echantillon += [c for c in a_faire if c['v'] == v and c['c'] == cat][:n]
            shutil.rmtree(ESSAI, ignore_errors=True)
            print(f"Essai d'écoute : {len(echantillon)} phrases…")
            await enregistrer_tout(echantillon, ESSAI)
            page = ESSAI / 'ecoute.html'
            page_ecoute(echantillon, "Cardio Coach Intérieur · essai d'écoute", page)
            print(f'\nÉcoute l\'essai dans ton navigateur : {page}')
            webbrowser.open(page.as_uri())
            if not demander(f'Ça te convient ? Enregistrer les {len(a_faire)} phrases ? (o/n) '):
                print("Rien d'autre n'est enregistré. Dis ce qui ne va pas, on ajuste, puis relance le script.")
                return
            for c in echantillon:  # déjà faites : on les garde
                shutil.move(str(ESSAI / c['f']), str(DOSSIER / c['f']))
            shutil.rmtree(ESSAI, ignore_errors=True)
            a_faire = [c for c in a_faire if c not in echantillon]
        print(f'{len(a_faire)} phrases à enregistrer…')
        await enregistrer_tout(a_faire, DOSSIER)
    else:
        print('Toutes les phrases sont déjà enregistrées.')

    # ménage : fichiers qui ne correspondent plus à aucune phrase
    gardes = {c['f'] for c in clips}
    for vieux in DOSSIER.glob('*.mp3'):
        if vieux.name not in gardes:
            vieux.unlink()
    presents = ecrire_manifeste(clips)
    print(f'\nvoix/manifeste.js : {len(presents)} enregistrements ; index.html mis à jour.')
    print('Écoute le tout dans voix/ecoute.html, puis pousse le dossier voix/ et index.html.')


if __name__ == '__main__':
    asyncio.run(main())
