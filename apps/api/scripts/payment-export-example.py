"""Exemples réels en lecture seule sur les données de démonstration : export et suivi du mois.

Usage : python3 apps/api/scripts/payment-export-example.py docs/exemples/paiements 2026-12
Écrit export-<mois>.csv (le CSV tel que l'API le renvoie), export-<mois>.txt (en-têtes HTTP)
et api/11-suivi-du-mois.json (la liste que lit la page « Suivi des paiements »).
"""
import json, os, sys, urllib.request

API = 'http://localhost:4000'
OUT, MONTH = sys.argv[1], sys.argv[2]

def call(method, path, token=None, body=None):
    req = urllib.request.Request(API + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={**({'authorization': f'Bearer {token}'} if token else {}),
                 **({'content-type': 'application/json'} if body is not None else {})})
    return urllib.request.urlopen(req)

with call('POST', '/auth/login', body={'email': 'proprietaire@demo.loumybox.fr', 'password': 'demo1234'}) as r:
    token = json.load(r)['accessToken']
with call('GET', '/me', token) as r:
    company = next(c['id'] for c in json.load(r)['companies'] if c['name'] == 'ABCSCI')
with call('GET', f'/companies/{company}/payments/export?month={MONTH}', token) as r:
    csv = r.read()
    headers = '\n'.join(f'{k}: {r.headers[k]}' for k in ('content-type', 'content-disposition', 'cache-control'))
open(os.path.join(OUT, f'export-{MONTH}.csv'), 'wb').write(csv)
open(os.path.join(OUT, f'export-{MONTH}.txt'), 'w').write(
    f'GET /companies/:companyId/payments/export?month={MONTH}\n\nHTTP 200\n{headers}\n')
print(f'export-{MONTH}.csv', len(csv), 'octets')

path = f'/companies/{company}/payments?month={MONTH}&limit=200'
with call('GET', path, token) as r:
    listing = json.load(r)
doc = {'requête': {'méthode': 'GET', 'route': path.replace(company, ':companyId')},
       'statut': 200, 'réponse': listing}
with open(os.path.join(OUT, 'api', '11-suivi-du-mois.json'), 'w') as f:
    json.dump(doc, f, ensure_ascii=False, indent=2); f.write('\n')
print('11-suivi-du-mois.json', len(listing['items']), 'échéances')
