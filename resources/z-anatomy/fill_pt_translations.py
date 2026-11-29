# -*- coding: utf-8 -*-
"""
Preenche traduções em Português no z_anatomy_index.json a partir do TA2.csv.

Cobre:
  - entradas sem tradução (name_pt vazio)
  - entradas que apenas copiaram o inglês (fallback antigo)
  - sub-objectos do Z-Anatomy com sufixos de parte/lateralidade
    (ex.: "Temporalis muscle.o1l", "Tibialis anterior muscle.e2r"),
    resolvidos pelo nome-base no TA2.
  - poucos casos de dados contaminados na coluna PT do TA2 (ex.: "Atrium gauche").

Uso:
    python fill_pt_translations.py           # dry-run (só estatísticas)
    python fill_pt_translations.py --apply   # grava JSON e copia para o frontend
"""
import json
import os
import re
import shutil
import sys

BASE = os.path.dirname(os.path.abspath(__file__))
TA2_PATH = os.path.join(BASE, 'extracted', 'TA2.csv')
RES_JSON = os.path.normpath(os.path.join(BASE, 'exports', 'metadata', 'z_anatomy_index.json'))
SRC_JSON = os.path.normpath(os.path.join(
    BASE, '..', '..', 'frontend', 'public', 'models', 'anatomy', 'metadata', 'z_anatomy_index.json'))
DIST_JSON = os.path.normpath(os.path.join(
    BASE, '..', '..', 'frontend', 'dist', 'models', 'anatomy', 'metadata', 'z_anatomy_index.json'))

# Tokens de parte/lateralidade/numeração anexados com ponto: .l .r .s .j .001 .o1l .e2r ...
TOKEN_RE = re.compile(r'\.[A-Za-z0-9]{1,5}$')

# Correcções pontuais de linhas contaminadas na coluna PT do TA2 (por ta2_id).
PT_OVERRIDES = {
    '4054': ('Átrio esquerdo', 'Atrium sinistrum'),  # TA2 trazia "Atrium gauche" (francês)
}


def strip_tokens(name):
    """Remove sufixos anexados com ponto, repetidamente (ex.: '.o1l', '.001')."""
    s = str(name or '').strip()
    for _ in range(4):
        ns = TOKEN_RE.sub('', s)
        if ns == s:
            break
        s = ns
    return s.strip()


def clean_base(name):
    return re.sub(r'\s+', ' ', strip_tokens(name).lower())


def load_ta2():
    by_en = {}
    by_id = {}
    with open(TA2_PATH, 'r', encoding='utf-8-sig', errors='ignore') as f:
        for line in f:
            line = line.strip().strip('"').strip()
            if not line:
                continue
            parts = line.split(';')
            if len(parts) < 6:
                continue
            tid, en, la, fr, es, pt = [p.strip() for p in parts[:6]]
            if tid == 'TA2ID':
                continue
            rec = {'id': tid, 'en': en, 'la': la, 'pt': pt, 'es': es, 'fr': fr}
            if en:
                by_en[en.lower()] = rec
            if tid:
                by_id[tid] = rec
    return by_en, by_id


def main(apply):
    by_en, by_id = load_ta2()
    print('TA2: {} termos (por id: {})'.format(len(by_en), len(by_id)))

    with open(SRC_JSON, 'r', encoding='utf-8') as f:
        doc = json.load(f)
    organs = doc.get('organs') or {}
    print('organs no índice:', len(organs))

    stats = {
        'total': 0, 'pt_missing': 0, 'pt_eq_en': 0,
        'resolved_by_id': 0, 'resolved_by_en': 0, 'resolved_by_part': 0,
        'pt_changed': 0, 'la_changed': 0, 'id_filled': 0, 'still_untranslated': 0,
    }

    for key, info in organs.items():
        if not isinstance(info, dict):
            continue
        stats['total'] += 1
        en = (info.get('name_en') or key).strip()
        base = clean_base(en)
        existing_pt = (info.get('name_pt') or '').strip()
        existing_la = (info.get('name_la') or '').strip()
        tid = info.get('ta2_id')
        tid_s = str(tid).strip() if tid else ''

        if not existing_pt:
            stats['pt_missing'] += 1
        elif existing_pt.lower() == en.lower() or existing_pt.lower() == base:
            stats['pt_eq_en'] += 1

        # Correcção explícita por id
        if tid_s in PT_OVERRIDES:
            pt_fix, la_fix = PT_OVERRIDES[tid_s]
            if existing_pt.lower() != pt_fix.lower():
                info['name_pt'] = pt_fix
                existing_pt = pt_fix
                stats['pt_changed'] += 1
            if la_fix and existing_la.lower() != la_fix.lower():
                info['name_la'] = la_fix
                existing_la = la_fix
                stats['la_changed'] += 1
            continue

        need_pt = (not existing_pt) or existing_pt.lower() == en.lower() or existing_pt.lower() == base
        need_la = (not existing_la) or existing_la.lower() == en.lower() or existing_la.lower() == base
        if not need_pt and not need_la and tid_s:
            continue

        rec = None
        if tid_s:
            rec = by_id.get(tid_s)
            if rec:
                stats['resolved_by_id'] += 1
        if not rec:
            rec = by_en.get(en.lower()) or by_en.get(base)
            if rec:
                stats['resolved_by_en'] += 1
        if not rec:
            # nome-base sem sufixos de parte/lateralidade, por ex. ".o1l"/".e2r"
            rec = by_en.get(strip_tokens(en).lower())
            if rec:
                stats['resolved_by_part'] += 1

        if not rec:
            if not existing_pt:
                stats['still_untranslated'] += 1
            continue

        ta2_pt = (rec.get('pt') or '').strip()
        ta2_la = (rec.get('la') or '').strip()

        if not tid_s and rec.get('id'):
            info['ta2_id'] = rec['id']
            stats['id_filled'] += 1

        if ta2_pt and need_pt and ta2_pt.lower() != existing_pt.lower():
            info['name_pt'] = ta2_pt
            existing_pt = ta2_pt
            stats['pt_changed'] += 1

        if ta2_la and need_la and ta2_la.lower() != existing_la.lower():
            info['name_la'] = ta2_la
            existing_la = ta2_la
            stats['la_changed'] += 1

    print('--- estatísticas ---')
    for k, v in stats.items():
        print('  {:<20} {}'.format(k, v))

    if not apply:
        print('\n(dry-run — use --apply para gravar)')
        return

    for path in (RES_JSON, SRC_JSON):
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(doc, f, indent=2, ensure_ascii=False)
        print('gravado:', path)
    if os.path.exists(DIST_JSON):
        shutil.copyfile(SRC_JSON, DIST_JSON)
        print('copiado para dist:', DIST_JSON)


if __name__ == '__main__':
    main('--apply' in sys.argv)
