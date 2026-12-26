// Everything to do with reading a domain name properly.

const TWO_PART_SUFFIXES = new Set(`co.uk org.uk ac.uk gov.uk nhs.uk ltd.uk plc.uk me.uk net.uk sch.uk police.uk
com.au net.au org.au gov.au edu.au co.nz org.nz govt.nz com.br net.br org.br gov.br co.jp ne.jp or.jp ac.jp
co.in net.in org.in gov.in co.za org.za com.mx com.ar com.tr com.cn net.cn org.cn com.hk com.sg com.my com.tw
co.kr or.kr co.id co.il co.th com.ph com.vn com.pk com.ng com.eg com.sa com.ua com.pl com.co com.pe`.split(/\s+/));

// Anyone can get a free address under these, so the owner is the part before them.
export const FREE_HOSTING = `web.app firebaseapp.com pages.dev workers.dev r2.dev github.io gitlab.io netlify.app vercel.app
herokuapp.com onrender.com glitch.me weebly.com wixsite.com wixstudio.com webflow.io blogspot.com wordpress.com
000webhostapp.com blob.core.windows.net web.core.windows.net azurewebsites.net s3.amazonaws.com cloudfront.net
storage.googleapis.com firebasestorage.googleapis.com sites.google.com docs.google.com forms.gle ipfs.io dweb.link trycloudflare.com ngrok.io
ngrok-free.app duckdns.org replit.app surge.sh godaddysites.com square.site myshopify.com carrd.co`.split(/\s+/);

export const SHORTENERS = new Set(`bit.ly tinyurl.com t.co goo.gl ow.ly is.gd buff.ly rebrand.ly cutt.ly rb.gy shorturl.at
t.ly s.id tiny.cc bl.ink lnkd.in v.gd qrco.de shorturl.asia u.to clck.ru`.split(/\s+/));

export const FREEMAIL = new Set(`gmail.com googlemail.com outlook.com hotmail.com hotmail.co.uk live.com live.co.uk msn.com
yahoo.com yahoo.co.uk ymail.com aol.com icloud.com me.com proton.me protonmail.com gmx.com gmx.net gmx.de mail.com
mail.ru yandex.ru yandex.com zoho.com zohomail.com tutanota.com btinternet.com sky.com virginmedia.com`.split(/\s+/));

export const ODD_TLDS = new Set(`top xyz icu click buzz cyou rest cfd sbs shop live monster quest bond lol zip mov
tk ml ga cf gq pw ru su cam work support store online site website space fun`.split(/\s+/));

// Names criminals copy most, and the domains each one really sends from.
export const BRANDS = [
  ['Microsoft', ['microsoft', 'office365', 'office 365', 'outlook', 'onedrive', 'sharepoint'], ['microsoft.com', 'microsoftonline.com', 'office.com', 'office365.com', 'outlook.com', 'live.com', 'sharepoint.com', 'windows.net', 'azure.com', 'hotmail.com', 'aka.ms', 'office.net']],
  ['PayPal', ['paypal'], ['paypal.com', 'paypal.co.uk']],
  ['Amazon', ['amazon'], ['amazon.com', 'amazon.co.uk', 'amazonses.com', 'amazonaws.com', 'amazon.de', 'amazon.jobs', 'a.co']],
  ['Apple', ['apple id', 'icloud', 'appleid'], ['apple.com', 'icloud.com', 'me.com']],
  ['Google', ['google', 'gmail'], ['google.com', 'gmail.com', 'google.co.uk', 'youtube.com', 'goo.gl', 'googlemail.com', 'googleapis.com', 'forms.gle']],
  ['HMRC', ['hmrc', 'hm revenue'], ['hmrc.gov.uk', 'service.gov.uk', 'www.gov.uk']],
  ['DVLA', ['dvla'], ['dvla.gov.uk', 'service.gov.uk', 'www.gov.uk']],
  ['TV Licensing', ['tv licensing', 'tvlicensing', 'tv licence'], ['tvlicensing.co.uk']],
  ['Royal Mail', ['royal mail', 'royalmail'], ['royalmail.com', 'parcelforce.com']],
  ['Evri', ['evri'], ['evri.com']],
  ['DPD', ['dpd'], ['dpd.co.uk', 'dpd.com', 'dpdlocal.co.uk']],
  ['DHL', ['dhl'], ['dhl.com', 'dhl.co.uk', 'dhl.de']],
  ['FedEx', ['fedex'], ['fedex.com']],
  ['UPS', ['ups delivery', 'ups parcel', 'ups package'], ['ups.com']],
  ['Netflix', ['netflix'], ['netflix.com']],
  ['Facebook', ['facebook', 'instagram'], ['facebook.com', 'facebookmail.com', 'instagram.com', 'meta.com', 'metamail.com', 'fb.com']],
  ['LinkedIn', ['linkedin'], ['linkedin.com', 'lnkd.in']],
  ['DocuSign', ['docusign'], ['docusign.com', 'docusign.net']],
  ['Dropbox', ['dropbox'], ['dropbox.com', 'dropboxmail.com']],
  ['Barclays', ['barclays'], ['barclays.co.uk', 'barclays.com']],
  ['HSBC', ['hsbc'], ['hsbc.co.uk', 'hsbc.com']],
  ['Lloyds', ['lloyds bank', 'lloydsbank'], ['lloydsbank.co.uk', 'lloydsbank.com', 'lloydsbanking.com']],
  ['NatWest', ['natwest'], ['natwest.com']],
  ['Santander', ['santander'], ['santander.co.uk', 'santander.com', 'santander.com.br']],
  ['Bank of America', ['bank of america', 'bankofamerica'], ['bankofamerica.com']],
  ['Coinbase', ['coinbase'], ['coinbase.com']],
  ['Binance', ['binance'], ['binance.com']],
  ['MetaMask', ['metamask'], ['metamask.io']],
  ['McAfee', ['mcafee'], ['mcafee.com']],
  ['Norton', ['norton'], ['norton.com', 'nortonlifelock.com']],
].map(([name, words, domains]) => ({ name, words, domains }));

// mail.accounts.example.co.uk -> example.co.uk
export function mainDomain(host) {
  const parts = host.toLowerCase().replace(/\.$/, '').split('.');
  if (parts.length <= 2 || /^[\d.]+$/.test(host)) return parts.join('.');
  return parts.slice(TWO_PART_SUFFIXES.has(parts.slice(-2).join('.')) ? -3 : -2).join('.');
}

export const inside = (host, domain) => host === domain || host.endsWith(`.${domain}`);

export function brandOwning(host) {
  return BRANDS.find((b) => b.domains.some((d) => inside(host, d))) ?? null;
}

const wordCache = new Map();
export function brandNamedIn(text) {
  const lower = text.toLowerCase();
  return BRANDS.find((b) => b.words.some((w) => {
    if (!wordCache.has(w)) wordCache.set(w, new RegExp(`(?<![a-z0-9@.])${w}(?![a-z0-9]|\\.[a-z])`));
    return wordCache.get(w).test(lower);
  })) ?? null;
}

// Undo the usual character swaps: paypa1 -> paypal, rnicrosoft -> microsoft.
const SWAPS = { 0: 'o', 1: 'l', 3: 'e', 4: 'a', 5: 's', 7: 't', '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0440': 'p', '\u0441': 'c', '\u0445': 'x', '\u0443': 'y', '\u0456': 'i', '\u04cf': 'l', '\u0131': 'i' };
export function unswap(label) {
  return [...label.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')]
    .map((c) => SWAPS[c] ?? c).join('').replace(/rn/g, 'm').replace(/vv/g, 'w');
}

// Number of single-character edits between two words, counting a swap of neighbours as one.
export function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

// Is this domain dressed up as a known brand, or as your own company?
export function lookalikeOf(host, ownDomains = []) {
  const main = mainDomain(host);
  if (brandOwning(host) || ownDomains.some((d) => inside(host, d))) return null;
  const label = main.split('.')[0];
  const plain = unswap(label);
  const targets = [
    ...ownDomains.map((d) => ({ name: d, label: mainDomain(d).split('.')[0] })),
    ...BRANDS.flatMap((b) => b.domains.slice(0, 1).map((d) => ({ name: b.name, label: mainDomain(d).split('.')[0] }))),
  ];
  for (const t of targets) {
    if (t.label.length < 4) continue;
    if (label !== t.label && plain === unswap(t.label)) return { name: t.name, how: 'swaps characters to look like' };
    if (t.label.length >= 6 && label !== t.label && editDistance(plain, t.label) === 1) return { name: t.name, how: 'is one character away from' };
    if (t.label.length >= 5 && plain.split('-').includes(t.label)) return { name: t.name, how: 'uses the name of' };
  }
  return null;
}

// Write a domain or link so nobody can click it by accident.
export const defang = (s) => s.replace(/^http/i, 'hxxp').replace(/\./g, '[.]').replace(/@/g, '[@]');
