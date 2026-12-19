export const MAX_INPUT: 4096;
export type ModuleSource = BufferSource | WebAssembly.Module;
export interface Guard {
  luhn(s: string): boolean;
  iban(s: string): boolean;
  codiceFiscale(s: string): boolean;
  e164(s: string): boolean;
  email(s: string): boolean;
  /** Deepest nesting, -1 if unbalanced or a string is left open, -2 if over 4096 bytes. */
  jsonDepth(s: string): number;
  jsonGuard(s: string, maxDepth?: number): boolean;
  utf8(bytes: Uint8Array): boolean;
  gtin(s: string): boolean;
  isbn10(s: string): boolean;
  ticketShape(s: string): boolean;
  ticketCheck(s: string): boolean;
  /** Drop-in for the parse path of `ms`: duration string -> milliseconds, undefined if it is not a duration (grammar of ms@2.1.3, no regex, up to 4096 chars). */
  msParse(s: string): number | undefined;
}
export type ModuleName = 'luhn' | 'iban' | 'codice-fiscale' | 'e164' | 'email' | 'json-depth' | 'utf8' | 'gtin' | 'isbn10' | 'ticket-shape' | 'ticket-check' | 'ms';
export function createGuard(sources?: Partial<Record<ModuleName, ModuleSource>>): Guard;
declare const guard: Guard;
export default guard;
export const luhn: Guard['luhn'], iban: Guard['iban'], codiceFiscale: Guard['codiceFiscale'], e164: Guard['e164'], email: Guard['email'],
  jsonDepth: Guard['jsonDepth'], jsonGuard: Guard['jsonGuard'], utf8: Guard['utf8'], gtin: Guard['gtin'], isbn10: Guard['isbn10'],
  ticketShape: Guard['ticketShape'], ticketCheck: Guard['ticketCheck'], msParse: Guard['msParse'];
