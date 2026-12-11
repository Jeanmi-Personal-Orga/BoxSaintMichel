import { describe, expect, it } from 'vitest';
import { applicationAcceptedEmail, mail } from './applications.ts';
import { footerLines, preheader, withLayout } from './layout.ts';
import { smtpOptions } from './mailer.ts';

const options = { webUrl: 'https://app.loumybox.fr' };

describe('mise en page des emails', () => {
  const message = applicationAcceptedEmail({
    to: 'lucas@exemple.fr',
    unitReference: 'B01',
    companyName: 'CFVSCI',
    paymentReference: 'LBX-B01',
    leaseLink: 'https://app.loumybox.fr/espace/bail/1?a=1&b=2',
  });
  const email = withLayout(message, options);

  it('part au nom de la société', () => {
    expect(message.fromName).toBe('CFVSCI via Loumybox');
  });

  it('fait un document HTML complet, avec l’action principale en bouton', () => {
    expect(email.html).toMatch(/^<!DOCTYPE html>/);
    expect(email.html).toContain('<html lang="fr">');
    expect(email.html).toContain('<title>Votre demande pour le box B01 est acceptée</title>');
    // Le lien reste échappé, et devient un bouton.
    expect(email.html).toContain(
      'href="https://app.loumybox.fr/espace/bail/1?a=1&#38;b=2" style="display:inline-block',
    );
    expect(email.html).not.toContain('<p><a href=');
    expect(email.html).toContain('<p style="margin:0 0 16px">CFVSCI a accepté');
  });

  it('montre la première phrase en aperçu et un pied qui dit qui écrit', () => {
    expect(email.html).toContain(
      '<div style="display:none;max-height:0;overflow:hidden;opacity:0">CFVSCI a accepté votre demande pour le box B01.</div>',
    );
    expect(email.html).toContain('Email envoyé par Loumybox pour le compte de CFVSCI.');
    expect(email.html).toContain('>app.loumybox.fr</a>');
    expect(email.text).toMatch(
      /Lire et signer le bail : https:\/\/app\.loumybox\.fr\/espace\/bail\/1\?a=1&b=2\n\n--\nEmail envoyé par Loumybox pour le compte de CFVSCI\.\n.*\nhttps:\/\/app\.loumybox\.fr\n$/,
    );
  });

  it('échappe ce qui vient des utilisateurs', () => {
    const own = withLayout(mail('a@exemple.fr', 'Objet <b>', ['Bonjour <script>']), options);
    expect(own.html).toContain('<title>Objet &#60;b&#62;</title>');
    expect(own.html).not.toContain('<script>');
    expect(footerLines(undefined)[0]).toBe(
      'Email envoyé par Loumybox, la gestion en ligne des box de stockage.',
    );
    expect(preheader('\n\n  Première ligne\nSuite')).toBe('Première ligne');
  });
});

describe('transport SMTP', () => {
  const base = {
    host: 'smtp.exemple.fr',
    port: 587,
    secure: false,
    auth: null,
    from: 'Loumybox <no-reply@loumybox.fr>',
    dkim: null,
  };

  it('Mailpit en local : sans identifiants ni TLS', () => {
    const local = smtpOptions({ ...base, host: 'mailpit', port: 1025 });
    expect(local).toMatchObject({ host: 'mailpit', port: 1025, secure: false, requireTLS: false });
    expect(local).not.toHaveProperty('auth');
  });

  it('avec des identifiants : STARTTLS exigé, jamais en clair', () => {
    const prod = smtpOptions({ ...base, auth: { user: 'u', pass: 'p' } });
    expect(prod).toMatchObject({ secure: false, requireTLS: true, auth: { user: 'u', pass: 'p' } });
    expect(
      smtpOptions({ ...base, port: 465, secure: true, auth: { user: 'u', pass: 'p' } }),
    ).toMatchObject({ secure: true, requireTLS: false });
  });

  it('signe en DKIM si une clé est fournie', () => {
    const dkim = { domainName: 'loumybox.fr', keySelector: 'loumybox', privateKey: 'clé' };
    expect(smtpOptions({ ...base, dkim })).toMatchObject({ dkim });
  });
});
