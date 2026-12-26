// The ten emails in the training test. `real` is the correct answer, written by hand
// and not taken from the engine. A unit test checks that the engine agrees with each one.
export const TRAINING = [
  { name: 'password-expiry', real: false, subject: 'Your password expires today', lesson: 'Read the sender letter by letter: larkfie1d uses the number 1 where the real name has an l.' },
  { name: 'genuine-password-notice', real: true, subject: 'Change your password by 8 January', lesson: 'It has no link, gives you plenty of time and tells you to press keys you already know. The sender is your own company, and its identity checks passed.' },
  { name: 'manager-favour', real: false, subject: 'Quick favour', lesson: 'Being asked for gift cards, in secret, by someone who will not take a call is always a scam. Phone the person on a number you already have.' },
  { name: 'normal-newsletter', real: true, subject: 'January rides and the winter social', lesson: 'It asks for nothing. The link goes to the same site that sent the email.' },
  { name: 'parcel-fee', real: false, subject: 'Your parcel is on hold', lesson: 'The tiny fee is an excuse to collect your card details. Open the delivery company’s own app or website instead.' },
  { name: 'genuine-order', real: true, subject: 'Your order is on its way', lesson: 'It knows your name and the order, asks for no payment, and its link stays on the shop’s own site.' },
  { name: 'staff-policy', real: false, subject: 'New holiday policy: sign today', lesson: 'The link opens a bare number instead of a named site, and the sender is not from your company.' },
  { name: 'invoice-attachment', real: false, subject: 'Overdue invoice and new bank details', lesson: 'New bank details need a phone call to a number you already have. The “invoice” ends in .js, so it is a program.' },
  { name: 'genuine-invoice', real: true, subject: 'Invoice for December leaflets', lesson: 'It says nothing has changed, puts you under no pressure and invites you to call a number you already have. The file is a real PDF.' },
  { name: 'qr-security', real: false, subject: 'Set up your new sign-in app', lesson: 'It passed its identity checks, but only for larkfield-security.example. Anyone can register that name. A QR code also moves you to a phone without work protection.' },
];

export function shuffle(list, random = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// answers: [{ real, said }], where said is true if the person chose "Looks fine".
export function score(answers) {
  const right = answers.filter((a) => a.real === a.said).length;
  const fooled = answers.filter((a) => !a.real && a.said).length;
  const tooCareful = answers.filter((a) => a.real && !a.said).length;
  const advice = right === answers.length ? 'You caught every scam and trusted every genuine email.'
    : fooled ? `You would have trusted ${fooled} scam${fooled === 1 ? '' : 's'}. Before you click, check the sender’s full address and where the link goes.`
      : `You caught every scam, but reported ${tooCareful} genuine email${tooCareful === 1 ? '' : 's'}. That is the safer mistake to make.`;
  return { right, fooled, tooCareful, advice };
}
