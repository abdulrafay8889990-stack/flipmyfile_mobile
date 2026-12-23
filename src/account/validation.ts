/**
 * The website's checks for billing names and cities (the server refuses the same things), written
 * without Unicode regex escapes so they run on every JS engine the app ships with.
 */
const DIGITS = /[0-9\u0660-\u0669\u06F0-\u06F9]/;
/** ASCII punctuation other than the apostrophe, hyphen and dot that names use. */
const SYMBOLS = /[!-&(-,/:-@[-`{-~]/;
const letterCount = (v: string) => v.replace(/[\s'’.-]/g, '').length;

/** A first or last name: letters only (any language), no digits or symbols, not blank. */
export function personNameError(value: string): string | undefined {
  const v = value.trim();
  if (!v) return 'Required';
  if (DIGITS.test(v) || SYMBOLS.test(v) || letterCount(v) === 0) return 'Use letters only (no numbers or symbols)';
  return undefined;
}

/** A city: at least two letters, no digits or symbols. */
export function cityError(value: string): string | undefined {
  const v = value.trim();
  if (!v) return 'Enter your city';
  if (DIGITS.test(v) || SYMBOLS.test(v) || letterCount(v) < 2) return 'Enter a real city name (letters only)';
  return undefined;
}
