// Banc — SubWhisper Pro v1.7.2 : le bouton TRAD ne laisse plus en silence une ligne non traduite.
// Extrait la vraie clientDetectForeign de app.html. Défaut du 25/12/2026 : « la bulle a 3 tailles » gardée comme
// anglaise à cause de « a » ; jusqu'à 4 lignes sur 5 oubliées en es vers fr.   Sans réseau : node tools/banc_langue_blocs.mjs
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../app.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const a = src.indexOf('function clientDetectForeign('), b = src.indexOf('\n}\n', a) + 3;
const code = src.slice(a, b), charger = c => new Function(c + ';return clientDetectForeign')();
const P = {
  fr: ["s'écrit avec les virgules et les points. Et la bulle a 3 tailles", "On ne sait pas encore si elle viendra.", "Le chat dort sur le canapé.", "Vous avez de la chance, il fait beau.", "Je suis arrivé en retard à la réunion."],
  en: ["She is not at home, but he can help you.", "We have a lot of work to do in May.", "The cat is on the sofa.", "If you see me, wave.", "This is what they wanted from us."],
  es: ["El gato está en el sofá.", "No me digas que ya te vas.", "La reunión es en la oficina de Madrid.", "Tenemos que salir con los niños.", "Esto no es lo que yo quería."],
  de: ["Die Katze ist auf dem Sofa.", "Wir haben heute keine Zeit für das Spiel.", "Ich weiß nicht, wie es geht.", "Sie kommt mit dem Zug aus Bonn.", "Das ist nicht mein Problem."],
  it: ["Il gatto è sul divano.", "Non ho capito che cosa vuoi.", "La riunione è in ufficio con gli altri.", "Questo non è il mio problema.", "Ci vediamo domani con la mia famiglia."],
  pt: ["O gato está no sofá.", "Não sei o que você quer de mim.", "A reunião é na sala com os outros.", "Isso não é o meu problema.", "Ele foi para casa com a família."],
  nl: ["De kat zit op de bank.", "Ik weet niet wat je van mij wilt.", "Het is niet mijn probleem.", "We gaan met de trein naar huis.", "Zij heeft een groot huis in de stad."],
};
function essais(f) {
  const ko = [], ok = [];
  const t = (nom, c) => (c ? ok : ko).push(nom);
  for (const s in P) {
    for (const c of Object.keys(P)) {
      const r = f(P[s].map(text => ({ text })), c);
      if (s === c) t(`${s} vers ${c} : jamais retraduite d'office`, r.toTranslate.length === 0);
      else t(`${s} vers ${c} : aucune ligne gardée en silence`, r.toKeep.length === 0);
      t(`${s} vers ${c} : chaque ligne classée 1 fois`, new Set([...r.toKeep, ...r.toTranslate, ...r.uncertain]).size === 5 && r.toKeep.length + r.toTranslate.length + r.uncertain.length === 5);
    }
    for (const c of ['ja', 'zh', 'ko', 'ru', 'ar', 'hi']) t(`${s} vers ${c} : rien de gardé`, f(P[s].map(text => ({ text })), c).toKeep.length === 0);
  }
  const un = (text, c) => { const r = f([{ text }], c); return r.toKeep.length ? 'garde' : r.toTranslate.length ? 'traduit' : 'doute'; };
  t('chinois vers russe : traduit (gardé avant)', un('你好，我的朋友', 'ru') === 'traduit');
  t('chinois vers français : traduit', un('你好，我的朋友', 'fr') === 'traduit');
  t('japonais vers japonais : gardé', un('これはペンです', 'ja') === 'garde');
  t('chinois vers japonais : à vérifier', un('你好', 'ja') === 'doute');
  t('russe vers russe : gardé', un('Привет, мой друг', 'ru') === 'garde');
  t('2 mots français vers anglais : à vérifier, pas gardés', un('Merci beaucoup', 'en') !== 'garde');
  t('« Te lo giuro su Dio » vers espagnol : pas gardé (Codex)', un('Te lo giuro su Dio', 'es') !== 'garde');
  t('« No, let me go » en anglais : pas retraduit d\'office (Codex)', un('No, let me go', 'en') !== 'traduit');
  t('chiffres et notes : gardés', un('12:30 …', 'en') === 'garde' && un('♪ ♪', 'fr') === 'garde' && un('', 'fr') === 'garde');
  return { ok, ko };
}
const r = essais(charger(code)); console.log(`${r.ok.length} réussis, ${r.ko.length} ratés`); r.ko.forEach(x => console.log('  RATÉ', x));
let muets = 0;
for (const [nom, de, vers] of [["1 mot suffit pour garder", 'mine >= 2 && mine >= best + 2', 'mine >= 1'], ['doute gardé en silence', 'else uncertain.push(i);\n  });', 'else toKeep.push(i);\n  });'], ['comparaison retirée', 'best = Math.max(best, score(text, l))', 'best = 0']]) {
  if (!code.includes(de)) { console.log('  SABOTAGE INAPPLICABLE', nom); muets++; continue; }
  const n = essais(charger(code.replace(de, vers))).ko.length; console.log(`sabotage « ${nom} » : ${n} rouges`); if (!n) muets++;
}
// v1.7.3 : un message coupé par une progression (toastPersist) ne bloque plus les suivants.
const i0 = src.indexOf('var _toastQueue = [];'), i1 = src.indexOf('\n}\n', src.indexOf('function toastClear(')) + 3;
function messageVu(c) {
  const el = { textContent: '', classList: { add() {}, remove() {} } };
  const m = new Function('document', 'setTimeout', 'clearTimeout', '_toastApply', c + ';return { toast, toastPersist, toastClear }')({ getElementById: () => el }, () => 1, () => {}, () => {});
  m.toast('Exported'); m.toastPersist('translating...'); m.toastClear(); m.toast('6 of 6 blocks translated'); return el.textContent;
}
const vu = messageVu(src.slice(i0, i1)) === '6 of 6 blocks translated';
const rouge = messageVu(src.slice(i0, i1).replace(/_toastActive = false;   \/\/ v1\.7\.3[^\n]*/, '').replace("t._timer = null; _toastActive = false;\n", 't._timer = null;\n')) !== '6 of 6 blocks translated';
console.log('message final affiché :', vu, '| sabotage rouge :', rouge);
process.exit(r.ko.length || muets || !vu || !rouge ? 1 : 0);
