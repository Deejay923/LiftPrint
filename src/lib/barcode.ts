/** Barcode helpers: normalising (so UPC-A, EAN-13 and GTIN-14 of one product match) and check digits. */

/** Digits only, no leading zeros: "0012345678905" and "012345678905" name the same product. */
export function normaliseBarcode(code: string | null | undefined): string | null {
  const digits = (code ?? '').replace(/\D/g, '').replace(/^0+/, '');
  return digits ? digits : null;
}

/** GS1 check digit over all digits but the last (weights 3,1,3,… from the right). */
function gs1Valid(code: string): boolean {
  let sum = 0;
  for (let i = code.length - 2, w = 3; i >= 0; i--, w = 4 - w) sum += Number(code[i]) * w;
  return (10 - (sum % 10)) % 10 === Number(code[code.length - 1]);
}

/** Expands an 8-digit UPC-E (number system 0 or 1) to its 12-digit UPC-A. */
export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const sys = code[0];
  const d = code.slice(1, 7);
  const check = code[7];
  const last = d[5];
  let body: string;
  if (last === '0' || last === '1' || last === '2') body = `${d.slice(0, 2)}${last}0000${d.slice(2, 5)}`;
  else if (last === '3') body = `${d.slice(0, 3)}00000${d.slice(3, 5)}`;
  else if (last === '4') body = `${d.slice(0, 4)}00000${d[4]}`;
  else body = `${d.slice(0, 5)}0000${last}`;
  return `${sys}${body}${check}`;
}

/** True for a valid EAN-8, UPC-A, EAN-13, GTIN-14, or UPC-E (whose check digit is the expanded UPC-A's). */
export function isValidBarcode(code: string): boolean {
  if (!/^\d+$/.test(code)) return false;
  if (code.length === 8) {
    if (gs1Valid(code)) return true;
    const a = expandUpcE(code);
    return a != null && gs1Valid(a);
  }
  return [12, 13, 14].includes(code.length) && gs1Valid(code);
}

/**
 * The code to look a scan up under. Some 8-digit codes are valid as both EAN-8 and UPC-E, so the
 * scanner's own type decides: UPC-E scans are expanded to their UPC-A.
 */
export function canonicalBarcode(code: string, type?: string): string {
  if (type === 'upc_e' || type === 'upce') return expandUpcE(code) ?? code;
  return code;
}
