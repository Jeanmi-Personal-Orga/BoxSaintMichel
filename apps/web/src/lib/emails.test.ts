import { describe, expect, it } from 'vitest';
import { correspondent, correspondentInitials, filedIn, replySubject, vaultLine } from './emails';

const tenant = { id: 't', firstName: 'Sophie', lastName: 'Bernard' };
const unit = { id: 'u', reference: 'A07', site: { id: 's', name: 'Les Box du Moulin' } };

describe('emails rangés', () => {
  it('nomme le correspondant', () => {
    const base = { fromAddress: 'a@x.fr', toAddress: 'b@x.fr', tenant: null };
    expect(correspondent({ ...base, direction: 'IN' })).toBe('a@x.fr');
    expect(correspondent({ ...base, direction: 'OUT' })).toBe('b@x.fr');
    expect(correspondent({ ...base, direction: 'IN', tenant })).toBe('Sophie Bernard');
    expect(correspondentInitials({ tenant })).toBe('SB');
    expect(correspondentInitials({ tenant: null })).toBe('—');
  });

  it('dit où l’email est rangé', () => {
    expect(filedIn({ unit, tenant })).toBe('Box A07');
    expect(filedIn({ unit: null, tenant })).toBe('Sophie Bernard');
    expect(filedIn({ unit: null, tenant: null })).toBeNull();
  });

  it('résume une ligne du coffre-fort et l’objet d’une réponse', () => {
    expect(vaultLine(0, 0)).toBe('Aucun document');
    expect(vaultLine(2, 1)).toBe('2 documents, 1 email');
    expect(vaultLine(1, null)).toBe('1 document');
    expect(replySubject('Badge du portail')).toBe('Re : Badge du portail');
    expect(replySubject('RE: Badge')).toBe('RE: Badge');
  });
});
