import { describe, expect, it } from 'vitest';
import { reminderEmail, type ReminderEmailInput } from '../emails/reminders.ts';
import { daysLate, dueReminderLevel, reminderLevel } from './reminders.ts';

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe('niveau des relances', () => {
  it('exemple du document Paiements : échéance le 5, relances les 10, 20 janvier et 4 février', () => {
    const due = d('2027-01-05');
    expect(reminderLevel(daysLate(due, d('2027-01-09')))).toBe(0);
    expect(reminderLevel(daysLate(due, d('2027-01-10')))).toBe(1);
    expect(reminderLevel(daysLate(due, d('2027-01-19')))).toBe(1);
    expect(reminderLevel(daysLate(due, d('2027-01-20')))).toBe(2);
    expect(reminderLevel(daysLate(due, d('2027-02-03')))).toBe(2);
    expect(reminderLevel(daysLate(due, d('2027-02-04')))).toBe(3);
    expect(reminderLevel(daysLate(due, d('2027-06-01')))).toBe(3);
  });

  it('chaque niveau une seule fois ; après une interruption, seul le plus haut part', () => {
    expect(dueReminderLevel(5, [])).toBe(1);
    expect(dueReminderLevel(6, [1])).toBeNull();
    expect(dueReminderLevel(15, [1])).toBe(2);
    expect(dueReminderLevel(20, [])).toBe(2); // pas de niveau 1 en rattrapage
    expect(dueReminderLevel(31, [1, 2])).toBe(3);
    expect(dueReminderLevel(90, [1, 2, 3])).toBeNull(); // Loumybox s'arrête au niveau 3
    expect(dueReminderLevel(16, [0, 0])).toBe(2); // les relances manuelles ne comptent pas
    expect(dueReminderLevel(4, [])).toBeNull();
  });
});

describe('emails de relance', () => {
  const input = (level: 1 | 2 | 3, over: Partial<ReminderEmailInput['payment']> = {}) =>
    reminderEmail({
      to: 'sophie@example.test',
      level,
      tenantFirstName: 'Sophie',
      company: { name: 'ABCSCI', email: 'abcsci@loumybox.fr', address: null },
      unitReference: 'A07',
      paymentReference: 'LBX-A07',
      payment: {
        kind: 'RENT',
        period: d('2027-01-01'),
        dueDate: d('2027-01-05'),
        remainingCents: 8500,
        ...over,
      },
    });

  it('objets et phrases de la charte éditoriale', () => {
    const one = input(1);
    expect(one.subject).toBe('Loyer de janvier 2027 : paiement en attente');
    expect(one.text).toMatch(
      /Sauf erreur de notre part, le loyer de janvier 2027 du box A07 \(85,00\s€\) n’a pas encore été reçu\./,
    );
    expect(one.text).toContain('LBX-A07');
    expect(one.text).toContain('Si vous avez déjà payé, ne tenez pas compte de ce message.');
    expect(one.fromName).toBe('ABCSCI via Loumybox');
    expect(one.replyTo).toBe('abcsci@loumybox.fr');

    const two = input(2);
    expect(two.subject).toBe('Loyer de janvier 2027 toujours en attente');
    expect(two.text).toContain('dû le 5 janvier');
    expect(two.text).toContain('En cas de difficulté');

    const three = input(3, { remainingCents: 5500 });
    expect(three.subject).toBe('Loyer de janvier 2027 : merci de régulariser');
    expect(three.text).toMatch(/55,00\s€/);
    expect(three.text).toContain('sous 8 jours');
    expect(three.text).toContain('abcsci@loumybox.fr');
  });

  it('niveau 3 : aucune menace ni mention de poursuites', () => {
    const text = input(3).text.toLowerCase();
    for (const word of [
      'poursuite',
      'huissier',
      'tribunal',
      'mise en demeure',
      'résiliation',
      'contentieux',
    ]) {
      expect(text).not.toContain(word);
    }
  });

  it('société sans adresse email : ni adresse de réponse vide, ni coordonnées tronquées', () => {
    const mail = reminderEmail({
      to: 'x@example.test',
      level: 3,
      tenantFirstName: 'Sophie',
      company: { name: 'ABCSCI', email: '', address: null },
      unitReference: 'A07',
      paymentReference: 'LBX-A07',
      payment: {
        kind: 'RENT',
        period: d('2027-01-01'),
        dueDate: d('2027-01-05'),
        remainingCents: 1,
      },
    });
    expect(mail.replyTo).toBeUndefined();
    expect(mail.text).toContain('Pour en parler : ABCSCI.');
  });

  it('dépôt de garantie : objet sans mois', () => {
    expect(input(1, { kind: 'DEPOSIT', period: null }).subject).toBe(
      'Dépôt de garantie du box A07 : paiement en attente',
    );
  });
});
