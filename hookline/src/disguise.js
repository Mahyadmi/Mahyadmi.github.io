// Undoes the tricks used to hide words from spam filters, and reports which were used.
// These tricks look the same in every language.

// Characters that take up no space. Emoji use some of them properly, so only
// ones placed between two letters are counted as a trick.
const INVISIBLE = /[\u00ad\u034f\u061c\u180e\u200b-\u200f\u2060-\u2064\ufe00-\ufe0f\ufeff\u{e0000}-\u{e01ef}]/gu;
const BETWEEN_LETTERS = /[a-z][\u034f\u180e\u200b-\u200d\u2060-\u2064\ufe00-\ufe0f\ufeff\u{e0000}-\u{e01ef}]+(?=[a-z])/giu;

// Letters from other alphabets that look the same as ours.
const TWINS = Object.fromEntries([...'аaеeоoрpсcуyхxіiјjѕsԁdһhӏlАAВBЕEКKМMНHОOРPСCТTХXІIЅSαaοoνvΑAΒBΕEΗHΙIΚKΜMΝNΟOΡPΤTΧXΥYΖZ']
  .reduce((pairs, c, i, all) => (i % 2 ? pairs : [...pairs, [c, all[i + 1]]]), []));
const MIXED_WORD = /(?=\p{L}*[a-z])(?=\p{L}*[\p{Script=Cyrillic}\p{Script=Greek}])\p{L}{3,40}/giu;
const FANCY = /[\u{1d400}-\u{1d7ff}\uff21-\uff5a\u24b6-\u24e9]/gu;

export const withoutInvisible = (s) => s.replace(INVISIBLE, '');

export function plainWords(s) {
  return withoutInvisible(s)
    .replace(MIXED_WORD, (w) => [...w].map((c) => TWINS[c] ?? c).join(''))
    .normalize('NFKC')
    .replace(/\s+/g, ' ');
}

export function disguises(raw) {
  const text = raw.slice(0, 60000);
  const found = [];
  const split = text.match(BETWEEN_LETTERS)?.length ?? 0;
  const mixed = withoutInvisible(text).match(MIXED_WORD)?.length ?? 0;
  const fancy = text.match(FANCY)?.length ?? 0;
  const spaced = /(?:(?<![\p{L}\p{N}])\p{L} ){10}/u.test(text);
  if (split >= 3) found.push('invisible characters inside words');
  if (mixed >= 2) found.push('look-alike letters from another alphabet');
  if (fancy >= 6) found.push('decorative letters instead of normal ones');
  if (spaced) found.push('a space between every letter');
  return found;
}

// Long runs of random letters and numbers, added to make each copy look different.
export function randomFiller(text) {
  const runs = (text.slice(0, 60000).match(/(?<![\w/.:=?&%#+-])[A-Za-z0-9]{24,}(?![\w/.:=?&%#+-])/g) ?? [])
    .filter((w) => /\d/.test(w) && /[a-z]/i.test(w) && !/^[0-9a-f]+$/i.test(w));
  return runs.length >= 3 || runs.some((w) => w.length >= 60) ? runs : [];
}
