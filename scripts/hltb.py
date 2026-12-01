#!/usr/bin/env python3
"""Duración de los juegos (historia principal) desde HowLongToBeat.
Busca los juegos del catálogo y de Descubrir y guarda catalog/hltb.json: {titulo_normalizado: horas}.
La app lo usa para rellenar la duración de cualquier juego con ese título que no la tenga."""
import json, re, sys, time, unicodedata, difflib
from pathlib import Path
from howlongtobeatpy import HowLongToBeat

R = Path(__file__).resolve().parent.parent
OUT = R / 'catalog' / 'hltb.json'

def fold(s):
    s = unicodedata.normalize('NFD', str(s or '').lower())
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn').replace('ñ', 'n')
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()

def games():
    out = {}
    for t in json.loads((R / 'catalog' / 'titles.json').read_text(encoding='utf-8')).values():
        if t.get('type') == 'game' and t.get('title'): out[fold(t['title'])] = (t['title'], t.get('year'))
    d = json.loads((R / 'catalog' / 'discover.json').read_text(encoding='utf-8'))
    for x in d.get('items', []):
        if x.get('type') == 'game' and x.get('title'):
            out.setdefault(fold(x['title']), (x.get('orig') or x['title'], x.get('year')))
    return out

def main():
    old = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    res = dict(old.get('h', {})); miss = dict(old.get('miss', {}))
    now = int(time.time()); todo = games(); hl = HowLongToBeat(); done = 0; fails = 0
    for k, (title, year) in todo.items():
        if k in res or (k in miss and now - miss[k] < 30 * 86400): continue
        q = re.sub(r'\s*[:\-–]\s*(edici[oó]n|remaster|remake).*$', '', title, flags=re.I)
        try:
            r = hl.search(q) or []
        except Exception as e:
            print('error', title, e); fails += 1
            if fails > 8: break
            time.sleep(3); continue
        best = None
        for x in r:
            if not x.main_story: continue
            sim = max(x.similarity or 0, difflib.SequenceMatcher(None, fold(x.game_name), fold(q)).ratio())
            if year and x.release_world and abs(int(x.release_world) - int(year)) > 1: sim -= 0.25
            if sim >= 0.72 and (not best or sim > best[0]): best = (sim, x)
        if best:
            res[k] = round(best[1].main_story * 2) / 2; miss.pop(k, None); print('ok', title, '→', best[1].game_name, res[k])
        else:
            miss[k] = now; print('sin datos', title)
        done += 1; time.sleep(1.2)
    OUT.write_text(json.dumps({'h': dict(sorted(res.items())), 'miss': miss}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{done} buscados, {len(res)} con duración')

if __name__ == '__main__':
    main()
