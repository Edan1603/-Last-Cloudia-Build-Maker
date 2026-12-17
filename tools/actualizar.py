"""Regenera los datos de la página desde un export de Goldmine.

Uso:  python3 tools/actualizar.py ruta/al/lc_goldmine_raw.json
Hace tres cosas: genera data/*.json, los deja con un registro por línea (para que GitHub
muestre bien los cambios) y agrega al final de data/keys.json lo nuevo (personajes, arcas,
equipo, crestas), sin mover lo viejo, para que los códigos de respaldo sigan sirviendo.
"""
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, '..', 'data') + '/'
raw = sys.argv[1] if len(sys.argv) > 1 else 'lc_goldmine_raw.json'
subprocess.run([sys.executable, os.path.join(HERE, 'gen.py'), raw], check=True)
for f in ('skills', 'arks', 'items', 'units'):
    d = json.load(open(D + f + '.json'))
    open(D + f + '.json', 'w').write('[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in d) + '\n]\n')
u = json.load(open(D + 'units.json')); a = json.load(open(D + 'arks.json')); i = json.load(open(D + 'items.json')); c = json.load(open(D + 'crests.json'))
old = json.load(open(D + 'keys.json')) if os.path.exists(D + 'keys.json') else {'u': [], 'a': [], 'i': [], 'c': []}
def merge(prev, cur):
    s = set(prev); return prev + [x for x in cur if x not in s]
k = {'u': merge(old['u'], [x['n'] for x in u]), 'a': merge(old['a'], [x[0] for x in a]),
     'i': merge(old['i'], [x[0] for x in i if x[2] != 'crest']), 'c': merge(old['c'], sorted(c['stats']))}
json.dump(k, open(D + 'keys.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('Listo:', {x: len(y) for x, y in k.items()})
