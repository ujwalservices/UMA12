import test from 'node:test';
import assert from 'node:assert/strict';
import type { UmaContact } from '../types';
import {
  buildCallUrl,
  buildSmsUrl,
  buildWhatsAppUrl,
  formatWhatsAppNumber,
  resolveContact,
} from './contacts';

const SAMPLE_CONTACTS: UmaContact[] = [
  { id: '1', name: 'Rohan', relation: 'Brother', phone: '9876543210' },
  { id: '2', name: 'Maa', relation: 'Mom', phone: '+91 91234 56789' },
];

test('formats 10-digit Indian phone numbers with 91 prefix for wa.me', () => {
  assert.equal(formatWhatsAppNumber('9876543210'), '919876543210');
  assert.equal(formatWhatsAppNumber('+91 98765-43210'), '919876543210');
});

test('resolves English and Hinglish relation aliases to saved contacts', () => {
  assert.equal(resolveContact(SAMPLE_CONTACTS, 'my brother')?.name, 'Rohan');
  assert.equal(resolveContact(SAMPLE_CONTACTS, 'bhai ko call lagao')?.name, 'Rohan');
  assert.equal(resolveContact(SAMPLE_CONTACTS, 'mother')?.name, 'Maa');
  assert.equal(resolveContact(SAMPLE_CONTACTS, 'Rohan')?.phone, '9876543210');
  assert.equal(resolveContact(SAMPLE_CONTACTS, 'unknown person'), null);
});

test('builds safe WhatsApp, tel, and sms URLs', () => {
  assert.equal(
    buildWhatsAppUrl('9876543210', 'hello bro'),
    'https://wa.me/919876543210?text=hello%20bro'
  );
  assert.equal(buildWhatsAppUrl(undefined, 'hi there'), 'https://wa.me/?text=hi%20there');
  assert.equal(buildCallUrl('+91 98765-43210'), 'tel:+919876543210');
  assert.equal(buildSmsUrl('9876543210', 'on my way'), 'sms:9876543210?body=on%20my%20way');
});
