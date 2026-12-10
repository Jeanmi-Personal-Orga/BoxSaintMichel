"""Exemples réels de l'API des paiements, sur les données de démonstration (docs/exemples/paiements).

Usage : python3 apps/api/scripts/payment-api-examples.py docs/exemples/paiements
Puis : npm run db:seed (la démonstration est modifiée par les saisies).
"""
import json, os, sys, urllib.request, urllib.error

API = 'http://localhost:4000'
OUT = sys.argv[1]
for sub in ('api', 'emails'):
    os.makedirs(os.path.join(OUT, sub), exist_ok=True)

def call(method, path, token=None, body=None, raw=False):
    req = urllib.request.Request(API + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={**({'authorization': f'Bearer {token}'} if token else {}),
                 **({'content-type': 'application/json'} if body is not None else {})})
    try:
        with urllib.request.urlopen(req) as r:
            data = r.read(); status = r.status
    except urllib.error.HTTPError as e:
        data = e.read(); status = e.code
    return status, (data if raw else json.loads(data))

def save(name, method, path, status, response, body=None):
    doc = {'requête': {'méthode': method, 'route': path, **({'corps': body} if body else {})},
           'statut': status, 'réponse': response}
    with open(os.path.join(OUT, 'api', name), 'w') as f:
        json.dump(doc, f, ensure_ascii=False, indent=2); f.write('\n')
    print(name, status)

_, login = call('POST', '/auth/login', body={'email': 'proprietaire@demo.loumybox.fr', 'password': 'demo1234'})
T = login['accessToken']
_, me = call('GET', '/me', T)
C = next(c['id'] for c in me['companies'] if c['name'] == 'ABCSCI')
base = f'/companies/{C}/payments'

p = f'{base}?status=LATE'
s, late = call('GET', p, T); save('01-liste-retards.json', 'GET', p.replace(C, ':companyId'), s, late)
pid = late['items'][0]['id']
path = lambda suffix='': f'{base}/{pid}{suffix}'
anon = lambda x: x.replace(C, ':companyId').replace(pid, ':paymentId')

s, r = call('GET', path(), T); save('02-detail-echeance.json', 'GET', anon(path()), s, r)
due = r['amountDueCents']
for name, body in [('03-saisie-trop-grande.json', {'amountCents': due + 100, 'paidAt': '2026-12-10', 'method': 'CASH'}),
                   ('04-saisie-partielle.json', {'amountCents': 3000, 'paidAt': '2026-12-10', 'method': 'CASH'}),
                   ('05-saisie-solde.json', {'amountCents': due - 3000, 'paidAt': '2026-12-10', 'method': 'TRANSFER'})]:
    s, r = call('POST', path('/confirm'), T, body); save(name, 'POST', anon(path('/confirm')), s, r, body)
s, pdf = call('GET', path('/receipt'), T, raw=True)
open(os.path.join(OUT, 'quittance-demo.pdf'), 'wb').write(pdf); print('quittance-demo.pdf', s, len(pdf))
s, r = call('POST', path('/cancel-confirmation'), T); save('06-annulation.json', 'POST', anon(path('/cancel-confirmation')), s, r)
s, r = call('POST', path('/cancel-confirmation'), T); save('07-annulation-sans-saisie.json', 'POST', anon(path('/cancel-confirmation')), s, r)
p = f'{base}?month=2026-12'
s, r = call('GET', p, T); save('08-liste-decembre.json', 'GET', p.replace(C, ':companyId'), s, r)

# Relance manuelle (P4) sur l'autre échéance en retard du box A03, puis une seconde, refusée.
s, late = call('GET', f'{base}?status=LATE', T)
rid = late['items'][0]['id']
rpath = f'{base}/{rid}/remind'
anon_r = lambda x: x.replace(C, ':companyId').replace(rid, ':paymentId')
s, r = call('POST', rpath, T); save('09-relance-manuelle.json', 'POST', anon_r(rpath), s, r)
s, r = call('POST', rpath, T); save('10-relance-trop-tot.json', 'POST', anon_r(rpath), s, r)

# Emails reçus par Mailpit (le plus récent de chaque sorte) : reçu partiel, quittance, relance.
seen = set()
with urllib.request.urlopen('http://localhost:8025/api/v1/messages?limit=10') as r:
    msgs = json.load(r)['messages']
for m in msgs:
    subj = m['Subject']
    names = {'Quittance de loyer': 'email-quittance.eml', 'Reçu de paiement': 'email-recu-partiel.eml'}
    name = next((n for prefix, n in names.items() if subj.startswith(prefix)), None)
    if name is None and m['To'] and 'thomas.leroy' in m['To'][0]['Address'] and subj.startswith('Loyer de'):
        name = 'email-relance-manuelle.eml'
    if name:
        if name in seen: continue
        seen.add(name)
        with urllib.request.urlopen(f"http://localhost:8025/api/v1/message/{m['ID']}/raw") as r:
            open(os.path.join(OUT, 'emails', name), 'wb').write(r.read())
        print(name, subj)
