import { normalizeKenyanPhone } from './phone.js';

describe('normalizeKenyanPhone', () => {
  it.each([
    ['0712345678', '254712345678'],
    ['+254712345678', '254712345678'],
    ['254 712 345 678', '254712345678'],
    ['0112345678', '254112345678'],
    ['712345678', '254712345678'],
  ])('accepts %s', (input, expected) => {
    expect(normalizeKenyanPhone(input)).toBe(expected);
  });

  it.each(['', '12345', '0212345678', '+255712345678', 'abc'])(
    'rejects %s',
    (input) => {
      expect(normalizeKenyanPhone(input)).toBeNull();
    },
  );
});
