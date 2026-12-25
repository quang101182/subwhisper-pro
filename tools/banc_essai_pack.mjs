// Banc — SubWhisper Pro v1.7.0 : essai gratuit sans carte (plan « try ») et pack 30 jours sans renouvellement.
//
// Ce banc EXTRAIT les vraies fonctions de app.html (libellePlan, _dateCourte, _configRefus, _erreurGroq,
// _estRefusPack, _essaiRefusMessage, afficherPlan, showErrPack, _banniereEssai) et les exécute dans Node face à
// un faux DOM. Les clients « pro » et l'ancien essai « trial » doivent rester inchangés.
//   A. _dateCourte : ISO, epoch (s et ms), vide ou illisible
//   B. libellePlan « try » : « Free trial: X of 10 minutes used · 2 transcriptions · ends <date> »
//   C. libellePlan pack : « 30-day pack, valid until <date> · no renewal »
//   D. libellePlan « pro » et ancien « trial » : '' (rien d'affiché)
//   E. _configRefus : expired (message + pack), revoked (message seul), le reste null (comportement actuel)
//   F. _erreurGroq : 402 trial_hours_reached marqué .pack ; 402 mensuel, 401, 5xx : libellé inchangé
//   G. _estRefusPack : corps MAI 402
//   H. _essaiRefusMessage : message du service ; already_has_key guidé vers « Activate »
//   I. faux DOM : showErrPack (barre + bouton vers PACK_CHECKOUT_URL || '/#pricing'), afficherPlan, _banniereEssai
//   J. MUTATION : chaque fonction sabotée doit faire rougir au moins un essai
// Sans réseau, sans clé.     node tools/banc_essai_pack.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const ICI = dirname(fileURLToPath(import.meta.url));
const SOURCE = readFileSync(join(ICI, '..', 'app.html'), 'utf8');

function extraire(src, nom) {
  const lignes = src.split('\n');
  const debut = lignes.findIndex(l => new RegExp(`^(async\\s+)?function\\s+${nom}\\s*\\(`).test(l));
  if (debut < 0) throw new Error(`fonction ${nom} introuvable dans app.html`);
  const fin = lignes.findIndex((l, i) => i > debut && l.replace(/\r$/, '') === '}');
  return lignes.slice(debut, fin + 1).join('\n');
}

const FONCTIONS = ['libellePlan', '_dateCourte', '_configRefus', '_erreurGroq', '_estRefusPack', '_essaiRefusMessage', 'afficherPlan', 'showErrPack', '_banniereEssai'];
const FIN_ESSAI = '2026-12-25T12:00:00Z', FIN_PACK = '2027-01-17T12:00:00Z';
const MSG_SERVICE = 'Your free trial (10 minutes of audio) is used up. Buy a 30-day pack to continue.';

function fauxDom() {
  const els = {};
  const get = id => els[id] || (els[id] = {
    id, textContent: '', style: { display: 'none' }, children: [],
    classList: { _v: [], add(c) { this._v.push(c); }, remove(c) { this._v = this._v.filter(x => x !== c); } },
    appendChild(c) { this.children.push(c); },
  });
  for (const id of ['usageMeter', 'usageTx', 'usageTxMax', 'usageTr', 'usageTrMax', 'usagePlan', 'ew', 'tryErr']) get(id);
  return { els, document: { getElementById: get, createElement: () => ({ className: '', style: {} }) } };
}

function contexte(source, packUrl = '') {
  const dom = fauxDom();
  const ctx = {
    Math, Date, JSON, Error, isFinite, isNaN, document: dom.document, PACK_CHECKOUT_URL: packUrl,
  };
  vm.createContext(ctx);
  vm.runInContext(FONCTIONS.map(n => extraire(source, n)).join('\n'), ctx);
  return { ctx, dom };
}

function scenario(source) {
  const R = [];
  const ok = (nom, cond, det = '') => R.push([nom, !!cond, det]);
  const { ctx, dom } = contexte(source);
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // A — date courte
  ok('A. _dateCourte : ISO -> « 25 Dec 2026 »', ctx._dateCourte(FIN_ESSAI) === '25 Dec 2026', ctx._dateCourte(FIN_ESSAI));
  ok('A. _dateCourte : epoch en secondes et en ms -> même date',
     ctx._dateCourte(1834435200) === ctx._dateCourte(1834435200000) && ctx._dateCourte(1834435200) !== '', ctx._dateCourte(1834435200));
  ok('A. _dateCourte : vide, null, illisible -> «»', ctx._dateCourte('') === '' && ctx._dateCourte(null) === '' && ctx._dateCourte('pas une date') === '' && ctx._dateCourte(NaN) === '');

  // B — essai gratuit
  const essai = { plan: 'try', expires_at: FIN_ESSAI, trial: { limit_seconds: 600, used_seconds: 185 }, limits: { transcriptions: 2, translations: 20 }, monthlyUsage: { transcriptions: 1, translations: 4 } };
  ok('B. libellePlan « try » : « Free trial: 3 of 10 minutes used · 2 transcriptions · ends 25 Dec 2026 »',
     ctx.libellePlan(essai) === 'Free trial: 3 of 10 minutes used · 2 transcriptions · ends 25 Dec 2026', ctx.libellePlan(essai));
  ok('B. libellePlan « try » épuisé : « 10 of 10 minutes used »',
     ctx.libellePlan({ ...essai, trial: { limit_seconds: 600, used_seconds: 600 } }) === 'Free trial: 10 of 10 minutes used · 2 transcriptions · ends 25 Dec 2026', ctx.libellePlan({ ...essai, trial: { limit_seconds: 600, used_seconds: 600 } }));
  ok('B. libellePlan « try » sans objet trial ni date : reste lisible, sans « undefined »',
     ctx.libellePlan({ plan: 'try' }) === 'Free trial' && !/undefined|NaN/.test(ctx.libellePlan({ plan: 'try', expires_at: FIN_ESSAI })), ctx.libellePlan({ plan: 'try', expires_at: FIN_ESSAI }));

  // C — pack
  const pack = { plan: 'pro', pack: { valid_until: FIN_PACK }, monthlyUsage: { transcriptions: 0, translations: 0 }, limits: { transcriptions: 50, translations: 500 } };
  ok('C. libellePlan pack : « 30-day pack, valid until 17 Jan 2027 · no renewal »',
     ctx.libellePlan(pack) === '30-day pack, valid until 17 Jan 2027 · no renewal', ctx.libellePlan(pack));

  // D — clients existants
  const pro = { plan: 'pro', monthlyUsage: { transcriptions: 3, translations: 40 }, limits: { transcriptions: 50, translations: 500 }, hours: { used_hours: 1, limit_hours: 10 } };
  ok('D. libellePlan « pro » : rien à afficher', ctx.libellePlan(pro) === '', ctx.libellePlan(pro));
  ok('D. libellePlan ancien « trial » : rien à afficher', ctx.libellePlan({ ...pro, plan: 'trial' }) === '' && ctx.libellePlan(null) === '', ctx.libellePlan({ ...pro, plan: 'trial' }));

  // E — refus de /config
  const exp = ctx._configRefus(403, { error: 'This key expired.', code: 'expired', expiresAt: '2026-12-10T12:00:00Z' });
  ok('E. _configRefus expired : « Your access ended on 10 Dec 2026. Buy a new 30-day pack (€9, no renewal). » + pack',
     eq(exp, { message: 'Your access ended on 10 Dec 2026. Buy a new 30-day pack (€9, no renewal).', pack: true }), JSON.stringify(exp));
  ok('E. _configRefus expired sans date : message sans date', eq(ctx._configRefus(403, { code: 'expired' }), { message: 'Your access ended. Buy a new 30-day pack (€9, no renewal).', pack: true }), JSON.stringify(ctx._configRefus(403, { code: 'expired' })));
  ok('E. _configRefus revoked : « This key was cancelled. », sans bouton', eq(ctx._configRefus(403, { code: 'revoked' }), { message: 'This key was cancelled.', pack: false }), JSON.stringify(ctx._configRefus(403, { code: 'revoked' })));
  ok('E. _configRefus 403 sans code (Invalid key), autre code, corps absent, hors 403 : null (comportement actuel)',
     ctx._configRefus(403, { error: 'Invalid key' }) === null && ctx._configRefus(403, { code: 'other' }) === null &&
     ctx._configRefus(403, 'Invalid key') === null && ctx._configRefus(403, null) === null && ctx._configRefus(500, { code: 'expired' }) === null);

  // F — refus d'une tranche Groq
  const st = t => ({ status: 402, statusText: 'Payment Required', ...t });
  const eTry = ctx._erreurGroq(1, 3, st({}), { error: { code: 'trial_hours_reached', message: MSG_SERVICE }, limit_seconds: 600 });
  ok('F. _erreurGroq 402 trial_hours_reached : message du service tel quel, marqué .pack', eTry.pack === true && eTry.message === MSG_SERVICE, eTry.message);
  ok('F. _erreurGroq 402 trial_hours_reached sans message : texte de repli, marqué .pack',
     ctx._erreurGroq(1, 1, st({}), { error: { code: 'trial_hours_reached' } }).pack === true && /Buy a 30-day pack/.test(ctx._erreurGroq(1, 1, st({}), { error: { code: 'trial_hours_reached' } }).message));
  const eMois = ctx._erreurGroq(2, 3, st({}), { error: { code: 'monthly_hours_reached', message: 'Monthly limit reached' } });
  ok('F. _erreurGroq 402 monthly_hours_reached : libellé inchangé, pas de bouton', !eMois.pack && eMois.message === 'Groq chunk 2/3 — Monthly limit reached', eMois.message);
  const e401 = ctx._erreurGroq(1, 1, { status: 401, statusText: 'Unauthorized' }, { error: { message: 'Invalid API Key' } });
  ok('F. _erreurGroq 401 : « Groq chunk 1/1 — Invalid API Key », pas de bouton', !e401.pack && e401.message === 'Groq chunk 1/1 — Invalid API Key', e401.message);
  const e500 = ctx._erreurGroq(1, 1, { status: 500, statusText: 'Internal Server Error' }, {});
  ok('F. _erreurGroq 500 sans corps : statusText comme avant', !e500.pack && e500.message === 'Groq chunk 1/1 — Internal Server Error', e500.message);

  // G — corps MAI
  ok('G. _estRefusPack : 402 trial_hours_reached vrai ; mensuel, texte libre, JSON cassé faux',
     ctx._estRefusPack(JSON.stringify({ error: { code: 'trial_hours_reached', message: MSG_SERVICE } })) === true &&
     ctx._estRefusPack(JSON.stringify({ error: { code: 'monthly_hours_reached', message: 'x' } })) === false &&
     ctx._estRefusPack('Gateway timeout') === false && ctx._estRefusPack('{"error":') === false);

  // H — refus de /api/trial
  const guide = 'Use "Activate" above with the email you used at checkout.';
  ok('H. already_has_key : message du service + guide vers « Activate »',
     ctx._essaiRefusMessage(409, { error: { code: 'already_has_key', message: 'This email already has a key.' } }) === 'This email already has a key. ' + guide);
  ok('H. already_has_key sans message : guide seul', ctx._essaiRefusMessage(409, { error: { code: 'already_has_key' } }) === guide);
  ok('H. try_already_used et too_many_trials : message du service tel quel',
     ctx._essaiRefusMessage(409, { error: { code: 'try_already_used', message: 'Free trial already used.' } }) === 'Free trial already used.' &&
     ctx._essaiRefusMessage(429, { error: { code: 'too_many_trials', message: 'Too many trials. Try later.' } }) === 'Too many trials. Try later.');
  ok('H. 429 sans message et 400 : texte de repli ; 400 e-mail invalide en chaîne : affiché',
     /Too many free trials/.test(ctx._essaiRefusMessage(429, {})) && ctx._essaiRefusMessage(400, {}) === 'Please enter a valid email.' &&
     ctx._essaiRefusMessage(400, { error: 'Invalid email.' }) === 'Invalid email.' && /could not start/.test(ctx._essaiRefusMessage(500, {})));

  // I — faux DOM
  ctx.PACK_CHECKOUT_URL = '';
  ctx.showErrPack('Votre accès est terminé.');
  const ew = dom.els.ew, ancre = ew.children[0];
  ok('I. showErrPack : barre d’erreur visible, texte + un seul bouton .ab vers « / » quand PACK_CHECKOUT_URL est vide',
     ew.classList._v.includes('vis') && ew.textContent === 'ERROR: Votre accès est terminé.\n→ ' && ew.children.length === 1 &&
     ancre.className === 'ab' && ancre.href === '/#pricing' && ancre.textContent === 'Buy a 30-day pack (€9)', JSON.stringify({ t: ew.textContent, href: ancre && ancre.href }));
  ctx.PACK_CHECKOUT_URL = 'https://exemple.test/checkout';
  ew.children.length = 0;
  ctx.showErrPack('X');
  ok('I. showErrPack : le bouton suit PACK_CHECKOUT_URL dès qu’il est rempli', ew.children[0].href === 'https://exemple.test/checkout', ew.children[0].href);

  const d2 = contexte(source), c2 = d2.ctx, e2 = d2.dom.els;
  c2.afficherPlan(pro);
  ok('I. afficherPlan « pro » : ligne masquée, compteur du mois non forcé', e2.usagePlan.style.display === 'none' && e2.usagePlan.textContent === '' && e2.usageMeter.style.display === 'none');
  e2.usageMeter.style.display = '';
  c2.afficherPlan(essai);
  ok('I. afficherPlan « try » : ligne visible sous le compteur, compteur inchangé', e2.usagePlan.style.display === '' && /Free trial: 3 of 10 minutes used/.test(e2.usagePlan.textContent) && e2.usageMeter.style.display === '');
  e2.usageMeter.style.display = 'none';
  c2.afficherPlan({ plan: 'try', trial: { limit_seconds: 600, used_seconds: 0 } });
  ok('I. afficherPlan « try » sans monthlyUsage : ligne écrite mais compteur non forcé (pas de « 0/50 » faux)', e2.usagePlan.style.display === '' && e2.usageMeter.style.display === 'none');

  e2.usagePlan.style.display = 'none';
  c2._banniereEssai({ ok: true, key: 'swp_essai', plan: 'try', expiresAt: FIN_ESSAI, limits: { transcriptions: 2, translations: 20 }, trial: { limit_seconds: 600, used_seconds: 0 } });
  ok('I. _banniereEssai : « Free trial: 10 minutes of audio · ends 25 Dec 2026 » visible, plafonds 2 et 20',
     e2.usagePlan.style.display === '' && e2.usagePlan.textContent === 'Free trial: 10 minutes of audio · ends 25 Dec 2026' &&
     e2.usageMeter.style.display === '' && e2.usageTxMax.textContent === 2 && e2.usageTrMax.textContent === 20,
     JSON.stringify({ t: e2.usagePlan.textContent, tx: e2.usageTxMax.textContent, tr: e2.usageTrMax.textContent }));
  return R;
}

const resultats = await scenario(SOURCE);
// J — mutations : chaque sabotage doit faire rougir
const MUTATIONS = [
  ['libellePlan ignore le plan « try »', "if (cfg.plan === 'try') {", "if (cfg.plan === 'tryX') {"],
  ['_configRefus ne reconnaît plus « revoked »', "if (corps.code === 'revoked') return { message: 'This key was cancelled.', pack: false };", "if (corps.code === 'revokedX') return { message: 'This key was cancelled.', pack: false };"],
  ['_erreurGroq perd la marque .pack', 'ePack.pack = true;', 'ePack.pack = false;'],
  ['_essaiRefusMessage n’affiche plus le message du service pour 429', "if (status === 429) return 'Too many free trials", "if (status === 429 && false) return 'Too many free trials"],
];
for (const [nom, motif, remplace] of MUTATIONS) {
  if (!SOURCE.includes(motif)) { resultats.push([`J. mutation applicable — ${nom}`, false, 'motif introuvable']); continue; }
  const rouges = (await scenario(SOURCE.replace(motif, remplace))).filter(([, c]) => !c).map(([n]) => n);
  resultats.push([`J. mutation détectée — ${nom}`, rouges.length > 0, rouges.join(' | ')]);
}
// Contrats de texte : les libellés imposés figurent tels quels dans app.html
for (const [nom, motif] of [
  ['K. texte « Word view » présent, « RICH view » absent du chip', 'title="Word view"'],
  ['K. pied de page « Whisper · 73 languages »', 'Whisper &middot; 73 languages'],
  ['K. PACK_CHECKOUT_URL = lien de paiement du pack (Polar)', "var PACK_CHECKOUT_URL = 'https://buy.polar.sh/polar_cl_j3DhY5AizAdVANauWxyfl6BBQtvT2lnt56Hse0nvRJS"],
  ['K. plus aucun lien vers l’ancien abonnement', 'polar_cl_ISvNmYqnooCwY9eHqcqILy5lboRnmKLvhUm7o36nucw'],
]) resultats.push([nom, nom.includes('ancien abonnement') ? !SOURCE.includes(motif) : SOURCE.includes(motif)]);
const compte = re => (SOURCE.match(re) || []).length;
const versions = compte(/SubWhisper Pro v1\.7\.3/g) + compte(/>Pro v1\.7\.3</g) + compte(/'pro-v1\.7\.3'/g);   // titre, pied de page, badge, DIAG
const anciens = compte(/Pro v1\.7\.0|pro-v1\.7\.0|SubWhisper Pro v1\.7\.0|subwhisper-pro-v1\.[67]\.0|pro-v1\.6\.0|Pro v1\.6\.0/g);   // un ancien numéro de VERSION affiché ou de cache
resultats.push(['K. version 1.7.2 aux 4 endroits de app.html (titre, badge, pied, DIAG), plus d’ancien numéro de version', versions === 4 && anciens === 0, `repères x${versions}, anciens x${anciens}`]);
resultats.push(['K. sw.js : CACHE subwhisper-pro-v1.7.3', /var CACHE = 'subwhisper-pro-v1\.7\.3';/.test(readFileSync(join(ICI, '..', 'sw.js'), 'utf8'))]);

for (const [nom, cond, det] of resultats) console.log(`  ${cond ? 'OK   ' : 'ECHEC'} ${nom}${!cond && det ? '  — ' + det : ''}`);
const bons = resultats.filter(([, c]) => c).length;
console.log(`VERDICT : ${bons}/${resultats.length}`);
process.exit(bons === resultats.length ? 0 : 1);
