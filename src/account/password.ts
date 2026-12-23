/** The website's password rule (the server refuses anything weaker). */
export const PASSWORD_HINT = 'At least 8 characters, with an uppercase letter, a lowercase letter and a number.';

export function strongPassword(password: string): boolean {
  return password.length >= 8 && password !== password.toLowerCase() && password !== password.toUpperCase() && /\d/.test(password);
}
