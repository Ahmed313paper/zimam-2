import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTelHref,
  formatWhatsAppUrl,
  matchesSmartSearch,
  normalizeArabic,
  normalizeDigits,
} from './arabicNormalize';

test('normalizeDigits converts Arabic-Indic digits to ASCII', () => {
  assert.equal(normalizeDigits('٠٧٧٠١٢٣٤٥٦٧'), '07701234567');
  assert.equal(normalizeDigits('۱۲۳'), '123');
});

test('normalizeArabic standardizes alef, teh marbuta, alef maksura, and strips tashkeel', () => {
  assert.equal(normalizeArabic('أَحْمَدُ إِبْرَاهِيم آدَم'), 'احمد ابراهيم ادم');
  assert.equal(normalizeArabic('فَاطِمَةُ الزَّهْرَاء'), 'فاطمه الزهراء');
  assert.equal(normalizeArabic('مُصْطَفَى عِيسَى'), 'مصطفي عيسي');
});

test('matchesSmartSearch matches across normalized Arabic names, emails, and phones', () => {
  const student = {
    fullName: 'أحمد مُحمّد علي',
    normalizedName: normalizeArabic('أحمد مُحمّد علي'),
    uniEmail: 'ahmed.ali@coeng.nahrainuniv.edu.iq',
    personalEmail: 'ahmed99@gmail.com',
    phone: '07701234567',
    notes: 'ممثل المجموعة الأولى',
  };

  assert.equal(matchesSmartSearch(student, 'احمد علي'), true);
  assert.equal(matchesSmartSearch(student, 'nahrainuniv'), true);
  assert.equal(matchesSmartSearch(student, '٠٧٧٠١٢٣'), true);
  assert.equal(matchesSmartSearch(student, 'الاولي'), true);
  assert.equal(matchesSmartSearch(student, 'زينب'), false);
});

test('formatWhatsAppUrl converts Iraqi 07 numbers to 964', () => {
  assert.equal(formatWhatsAppUrl('0770 123 4567'), 'https://wa.me/9647701234567');
  assert.equal(formatWhatsAppUrl('+964 780 999 8888'), 'https://wa.me/9647809998888');
  assert.equal(formatWhatsAppUrl('123'), null);
});

test('formatTelHref strips formatting characters', () => {
  assert.equal(formatTelHref('0770-123-4567'), 'tel:07701234567');
});
