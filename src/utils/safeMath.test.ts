import { describe, expect, it } from 'vitest';
import { evaluateSafeMath, formatMathResult } from './safeMath';

describe('safeMath', () => {
  it('evaluates basic arithmetic with operator precedence and parentheses', () => {
    expect(evaluateSafeMath('128 * 24')).toEqual({
      expression: '128 * 24',
      value: 3072,
      formatted: '3072',
    });
    expect(evaluateSafeMath('= 128 * 24')).toEqual({
      expression: '128 * 24',
      value: 3072,
      formatted: '3072',
    });
    expect(evaluateSafeMath('(18 + 6) / 3')).toEqual({
      expression: '(18 + 6) / 3',
      value: 8,
      formatted: '8',
    });
    expect(evaluateSafeMath('(45 + 15) / 4')).toEqual({
      expression: '(45 + 15) / 4',
      value: 15,
      formatted: '15',
    });
    expect(evaluateSafeMath('2 + 3 * 4 - 5 % 3')).toEqual({
      expression: '2 + 3 * 4 - 5 % 3',
      value: 12,
      formatted: '12',
    });
  });

  it('supports decimals, unary signs, and clean floating-point formatting', () => {
    expect(evaluateSafeMath('0.1 + 0.2')?.formatted).toBe('0.3');
    expect(evaluateSafeMath('-5 + 12')?.formatted).toBe('7');
    expect(evaluateSafeMath('-(3 + 2) * 4')?.formatted).toBe('-20');
    expect(evaluateSafeMath('10 * -2.5')?.formatted).toBe('-25');
    expect(evaluateSafeMath('.5 + .25')?.formatted).toBe('0.75');
    expect(evaluateSafeMath('= -0 * 5')?.formatted).toBe('0');
    expect(formatMathResult(-0)).toBe('0');
  });

  it('rejects plain numbers without operators unless prefixed with =', () => {
    expect(evaluateSafeMath('2026')).toBeNull();
    expect(evaluateSafeMath('12345')).toBeNull();
    expect(evaluateSafeMath('3.14')).toBeNull();
    expect(evaluateSafeMath('(2026)')).toBeNull();
    expect(evaluateSafeMath('-42')).toBeNull();
    expect(evaluateSafeMath('= 42')).toEqual({
      expression: '42',
      value: 42,
      formatted: '42',
    });
  });

  it('rejects division or modulo by zero and non-finite results', () => {
    expect(evaluateSafeMath('1/0')).toBeNull();
    expect(evaluateSafeMath('10 / (5 - 5)')).toBeNull();
    expect(evaluateSafeMath('10 % 0')).toBeNull();
    expect(evaluateSafeMath('100000000000000000000 * '.repeat(20) + '1')).toBeNull();
  });

  it('rejects unsafe, malformed, URL, and overly long or deeply nested inputs', () => {
    expect(evaluateSafeMath('')).toBeNull();
    expect(evaluateSafeMath('=')).toBeNull();
    expect(evaluateSafeMath('alert(1)')).toBeNull();
    expect(evaluateSafeMath('((1+2')).toBeNull();
    expect(evaluateSafeMath('1 + 2)')).toBeNull();
    expect(evaluateSafeMath('1 + * 2')).toBeNull();
    expect(evaluateSafeMath('1.2.3 + 4')).toBeNull();
    expect(evaluateSafeMath('. + 1')).toBeNull();
    expect(evaluateSafeMath('https://example.com/1/2')).toBeNull();
    expect(evaluateSafeMath('example.com')).toBeNull();

    // Exceeds max expression length (200)
    const tooLong = '1+'.repeat(110) + '1';
    expect(evaluateSafeMath(tooLong)).toBeNull();

    // Exceeds max nesting depth (32)
    const tooDeep = '('.repeat(35) + '1+1' + ')'.repeat(35);
    expect(evaluateSafeMath(tooDeep)).toBeNull();
  });
});
