const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n] ?? '';
  const ten = Math.floor(n / 10);
  const rem = n % 10;
  return rem > 0 ? `${TENS[ten]} ${ONES[rem]}` : (TENS[ten] ?? '');
}

function threeDigitsToWords(n: number): string {
  const hundred = Math.floor(n / 100);
  const rem = n % 100;
  if (hundred > 0 && rem > 0) return `${ONES[hundred]} Hundred ${twoDigitsToWords(rem)}`;
  if (hundred > 0) return `${ONES[hundred]} Hundred`;
  return twoDigitsToWords(rem);
}

/** Formats non-negative paise into Indian numbering words (e.g., Crore / Lakh / Thousand). */
export function amountInWordsInr(paise: number): string {
  if (!Number.isFinite(paise) || paise <= 0) return '';
  const rupees = Math.floor(paise / 100);
  const remPaise = paise % 100;

  const parts: string[] = [];
  const crore = Math.floor(rupees / 10_000_000);
  const lakh = Math.floor((rupees % 10_000_000) / 100_000);
  const thousand = Math.floor((rupees % 100_000) / 1_000);
  const rest = rupees % 1_000;

  if (crore > 0) parts.push(`${twoDigitsToWords(crore) || threeDigitsToWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigitsToWords(rest));

  const rupeeText = parts.length > 0 ? `${parts.join(' ')} Rupee${rupees === 1 ? '' : 's'}` : '';
  const paiseText = remPaise > 0 ? `${twoDigitsToWords(remPaise)} Paise` : '';

  if (rupeeText && paiseText) return `${rupeeText} and ${paiseText} Only`;
  if (rupeeText) return `${rupeeText} Only`;
  return `${paiseText} Only`;
}
