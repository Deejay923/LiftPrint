import { canonicalBarcode, expandUpcE, isValidBarcode, normaliseBarcode } from '../barcode';
import { looksWrong } from '../foodQuality';

describe('barcodes', () => {
  it('normalises leading zeros and junk', () => {
    expect(normaliseBarcode('0012345678905')).toBe('12345678905');
    expect(normaliseBarcode(' 0 12345 67890 5 ')).toBe('12345678905');
    expect(normaliseBarcode('')).toBeNull();
    expect(normaliseBarcode(null)).toBeNull();
  });
  it('checks digits for EAN-13, UPC-A, EAN-8, GTIN-14', () => {
    expect(isValidBarcode('3017620422003')).toBe(true); // EAN-13 (Nutella)
    expect(isValidBarcode('3017620422004')).toBe(false);
    expect(isValidBarcode('036000291452')).toBe(true); // UPC-A
    expect(isValidBarcode('036000291453')).toBe(false);
    expect(isValidBarcode('96385074')).toBe(true); // EAN-8
    expect(isValidBarcode('96385075')).toBe(false);
    expect(isValidBarcode('00036000291452')).toBe(true); // GTIN-14
    expect(isValidBarcode('12345')).toBe(false);
    expect(isValidBarcode('abc')).toBe(false);
  });
  it('expands UPC-E to its UPC-A', () => {
    expect(expandUpcE('01234565')).toBe('012345000065');
    expect(isValidBarcode('01234565')).toBe(true);
    expect(canonicalBarcode('01234565', 'upc_e')).toBe('012345000065');
    expect(canonicalBarcode('96385074')).toBe('96385074');
  });
});

describe('looksWrong', () => {
  it('passes honest labels and flags typos', () => {
    expect(looksWrong({ kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9 })).toBe(false);
    expect(looksWrong({ kcal: 100, protein: 250, carbs: 1, fat: 1 })).toBe(true);
    expect(looksWrong({ kcal: 0, protein: 0, carbs: 0, fat: 0 })).toBe(false);
    expect(looksWrong({ kcal: 45, protein: 0, carbs: 8, fat: 1 })).toBe(false); // within 40 kcal
  });
});
