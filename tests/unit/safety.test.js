import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const folder = new URL('../../content/', import.meta.url);
for (const name of ['safety', 'fit-text', 'detect']) await import(new URL(`${name}.js`, folder));
const { safety, fit, detect } = globalThis.listiki;

test('page scripts never click, submit, press keys or tick boxes', () => {
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.js'))) {
    const code = readFileSync(new URL(file, folder), 'utf8');
    assert.doesNotMatch(code, /\.click\(|\.submit\(|requestSubmit|KeyboardEvent|MouseEvent|PointerEvent|\.checked\s*=[^=]|innerHTML|\beval\(/, file);
  }
});

test('fields only the user may fill', () => {
  for (const text of ['what is 2+3', '2 + 3 =', 'what is 2+3?', 'seven plus two', '9 - 4 = ?', 'solve 3 x 4 =', 'captcha', 'are you human', 'password', 'enter the otp', 'verification code', 'card number', 'cvc', 'upi id']) {
    assert.ok(safety.userOnly({ text }), text);
  }
  assert.equal(safety.userOnly({ type: 'email', text: 'your email no account, no password' }), '');
  assert.ok(safety.userOnly({ type: 'text', text: 'email or password' }));
  for (const text of ['tagline 5-8 words', 'logo 512x512 px', 'email we never spam you', 'description', 'pinterest', '1200x630']) assert.equal(safety.userOnly({ text }), '', text);
});

test('field names', () => {
  const cases = {
    'Startup Name *': 'productName', "What's the name of your product?": 'productName', product_name: 'productName', 'Website URL': 'url', 'Web address': 'url', websiteUrl: 'url',
    'Tagline (max 60 characters)': 'tagline', 'Short description of your website': 'short', 'Website description': 'long', 'Describe your product': 'long',
    'Email address': 'email', 'E-mail': 'email', 'E-mail address': 'email', 'Centercode Implementation URL': 'unsure', 'GEO description': 'unsure', 'Your name': 'contactName', 'Company name': 'company', 'Company or product name': 'productName', 'Twitter URL': 'x', 'Alternatives to': 'competitors',
    'Pricing model': 'pricing', Name: 'name',
    'Your Twitter': 'unsure', 'Demo video URL': 'unsure', 'Pricing page URL': 'unsure', Username: 'unsure', 'Founder LinkedIn': 'unsure', 'Phone number': 'unsure', 'How did you hear about us?': 'unsure',
    'Discord URL': 'unsure', 'Product Hunt URL': 'unsure', 'Starting price': 'unsure', 'Pricing explanation': 'unsure', 'X or LinkedIn (optional)': 'unsure', 'Main app or store URL': 'unsure',
    'Name of Tool *': 'productName', 'AI Agent Name *': 'productName', 'X (Twitter) URL': 'x', 'X / Twitter': 'x',
    Title: null, 'Favourite colour': null, 'input 34': null,
  };
  for (const [text, key] of Object.entries(cases)) assert.equal(detect.recognise(text), key, text);
});

test('limits', () => {
  const max = (text, kind) => fit.readLimits(text)[kind].max;
  assert.deepEqual(fit.readLimits('5-8 words').words, { min: 5, max: 8 });
  assert.equal(max('Max. 1,000 characters', 'chars'), 1000);
  assert.equal(max('Tagline (60 chars)', 'chars'), 60);
  assert.equal(max('0/140', 'chars'), 140);
  assert.equal(max('0 characters', 'chars'), Infinity);
  assert.equal(max('up to 8 tags', 'items'), 8);
  assert.equal(max('Select 3 relevant categories', 'items'), 3);
  assert.deepEqual(fit.readLimits('At least 50 characters').chars, { min: 50, max: Infinity });
  assert.equal(fit.readLimits('max 500 characters', { maxLength: 80 }).chars.max, 80);
});

test('text is the longest that fits and never cut mid-sentence', () => {
  const version = { tagline: 'Tidy notes', short: 'Tidy notes for busy teams.', long: 'One sentence here. "Really?" Two sentences here.\n\nThree.' };
  const pick = (kind, hint, line) => fit.pickText(kind, [version], fit.readLimits(hint), line);
  assert.equal(pick('long', ''), version.long);
  assert.equal(pick('long', 'max 50 characters'), 'One sentence here. "Really?" Two sentences here.');
  assert.equal(pick('long', 'max 27 characters'), 'One sentence here. "Really?"'.length <= 27 ? 'One sentence here. "Really?"' : version.short);
  assert.equal(pick('short', 'max 12 characters'), 'Tidy notes');
  assert.equal(pick('tagline', 'max 5 characters'), '');
  assert.equal(pick('tagline', '5-8 words'), '');
  assert.deepEqual(fit.pickItems(['alpha', 'beta', 'gamma'], fit.readLimits('max 11 characters')), ['alpha', 'beta']);
});
