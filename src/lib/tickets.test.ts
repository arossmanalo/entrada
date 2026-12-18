import { describe, expect, it } from 'vitest';
import { parseTicketToken, ticketUrl } from './tickets';

const token = '0123456789abcdef0123456789abcdef';

describe('parseTicketToken', () => {
  it('reads a ticket URL', () => {
    expect(parseTicketToken(ticketUrl('https://entrada.app', 'gala', token))).toBe(token);
    expect(parseTicketToken(`https://x.test/e/gala/t/${token}?ref=1`)).toBe(token);
  });

  it('accepts a bare token', () => {
    expect(parseTicketToken(`  ${token} `)).toBe(token);
  });

  it('rejects anything else', () => {
    expect(parseTicketToken('https://example.com')).toBeNull();
    expect(parseTicketToken(`https://x.test/e/gala/t/${token}extra`)).toBeNull();
    expect(parseTicketToken('')).toBeNull();
    expect(parseTicketToken(token.toUpperCase())).toBeNull();
  });
});
