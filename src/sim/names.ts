export const NAME_LENGTH = 10;

/** Letters, digits and spaces of any language. Such names are also safe to place in the page. */
export function cleanName(text: string): string {
  return [...text.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} ]/gu, '').replace(/ +/g, ' ').trimStart()].slice(0, NAME_LENGTH).join('');
}
