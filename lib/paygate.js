/* HR'S SUBSCRIPTION (27-11-2026, the Portal's step 16 – his words: "ata hr modual madhe payment lawayche aahe … sadhya hr modual
 * connect kruya"; his answers: the company or each employee pays – set in the Portal; the beta testers first). The Portal decides and
 * writes it into the ticket (`pay`: ok / trial / due / paused / free, who pays, till, the last day of grace); HR only obeys:
 *   paused  every action of HR is refused with code "paused" (the page and the app then show "Pay" – the app pays through the
 *           Portal; nothing is deleted, nothing of a record is changed; it opens again with the next ticket after the payment)
 *   else    HR as always
 * A ticket without `pay` (a Portal of before, nobody asked to pay, a person it does not reach) = HR exactly as before. */
'use strict';
const { fail } = require('./http');

const W = {
  company: ['HR is paused: your company\'s HR subscription is not paid. Your company\'s admin pays it in the Sketchline app (Home → HR). Nothing is lost.',
    'HR थांबले आहे: तुमच्या कंपनीचे HR subscription भरलेले नाही. कंपनीचे admin ते Sketchline app मध्ये (Home → HR) भरतील. काहीही हरवलेले नाही.',
    'HR रुका हुआ है: आपकी कंपनी का HR subscription नहीं भरा गया। कंपनी के admin इसे Sketchline app में (Home → HR) भरेंगे। कुछ भी खोया नहीं है।'],
  employee: ['HR is paused: your HR subscription is not paid. Pay it in the Sketchline app (Home → HR). Nothing is lost.',
    'HR थांबले आहे: तुमचे HR subscription भरलेले नाही. ते Sketchline app मध्ये (Home → HR) भरा. काहीही हरवलेले नाही.',
    'HR रुका हुआ है: आपका HR subscription नहीं भरा गया। इसे Sketchline app में (Home → HR) भरें। कुछ भी खोया नहीं है।']
};
const payOf = s => (s && s.info && s.info.pay) || null;
const paused = s => { const p = payOf(s); return !!p && p.s === 'paused'; };
const words = s => W[(payOf(s) || {}).who === 'employee' ? 'employee' : 'company'];
function guard(s) { if (paused(s)) throw fail(402, words(s)[0], 'paused', { pay: payOf(s), words: words(s) }); }

module.exports = { guard, paused, payOf, words };
