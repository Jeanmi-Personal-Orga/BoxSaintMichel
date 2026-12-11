"""Exemples réels en lecture seule du tableau de bord, sur les données de démonstration.

Usage : python3 apps/api/scripts/dashboard-example.py docs/exemples/tableau-de-bord
Écrit api/01-tableau-de-bord.json (mois en cours), api/02-calendrier-mois-suivant.json
(?month=) et api/03-mois-invalide.json (refus 400). Ne modifie aucune donnée.
"""
import json, os, sys, urllib.error, urllib.request

API = 'http://localhost:4000'
OUT = sys.argv[1]

def call(method, path, token=None, body=None):
    req = urllib.request.Request(API + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={**({'authorization': f'Bearer {token}'} if token else {}),
                 **({'content-type': 'application/json'} if body is not None else {})})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, json.load(e)

_, login = call('POST', '/auth/login', body={'email': 'proprietaire@demo.loumybox.fr', 'password': 'demo1234'})
token = login['accessToken']
_, me = call('GET', '/me', token)
company = next(c['id'] for c in me['companies'] if c['name'] == 'ABCSCI')

def save(name, query=''):
    path = f'/companies/{company}/dashboard{query}'
    status, body = call('GET', path, token)
    doc = {'requête': {'méthode': 'GET', 'route': path.replace(company, ':companyId')},
           'statut': status, 'réponse': body}
    with open(os.path.join(OUT, 'api', name), 'w') as f:
        json.dump(doc, f, ensure_ascii=False, indent=2); f.write('\n')
    print(name, status)
    return body

current = save('01-tableau-de-bord.json')
y, m = map(int, current['rentMonth'].split('-'))
nxt = f'{y + m // 12}-{m % 12 + 1:02d}'
save('02-calendrier-mois-suivant.json', f'?month={nxt}')
save('03-mois-invalide.json', '?month=2026-13')
