import test from 'node:test';
import assert from 'node:assert/strict';
import { mimeBodyText } from '../lib/mailtm.js';

test('mimeBodyText bỏ header (Feedback-ID không bị đọc thành OTP)', () => {
    const raw = [
        'Subject: VMOSCloud platform',
        'Feedback-ID: default:noreply@notice.vmoscloud.com:excellent_SmtpTrigger:284860',
        'Content-Type: text/html; charset=UTF-8',
        'Content-Transfer-Encoding: quoted-printable',
        '',
        '<div>Your verification code is:</div><div>423701</div>',
    ].join('\r\n');
    const body = mimeBodyText(raw);
    assert.ok(!body.includes('284860'), 'header phải bị bỏ');
    assert.ok(body.includes('423701'), 'mã trong body phải còn');
});

test('mimeBodyText decode quoted-printable', () => {
    const raw = 'Subject: x\r\n\r\ncode=3D 123456 v=C3=A0';
    const body = mimeBodyText(raw);
    assert.ok(body.includes('123456'));
});
