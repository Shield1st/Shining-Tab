export interface SafeMathResult {
  expression: string;
  value: number;
  formatted: string;
}

type Token =
  | { type: 'number'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '%' }
  | { type: 'lparen' }
  | { type: 'rparen' };

const MAX_EXPRESSION_LENGTH = 200;
const MAX_NESTING_DEPTH = 32;

function tokenize(input: string): Token[] | null {
  const tokens: Token[] = [];
  let index = 0;

  while (index < input.length) {
    const ch = input[index];

    if (/\s/.test(ch)) {
      index += 1;
      continue;
    }

    if ((ch >= '0' && ch <= '9') || ch === '.') {
      const start = index;
      let dotCount = 0;
      let digitCount = 0;

      while (index < input.length) {
        const current = input[index];
        if (current >= '0' && current <= '9') {
          digitCount += 1;
          index += 1;
        } else if (current === '.') {
          dotCount += 1;
          if (dotCount > 1) return null;
          index += 1;
        } else {
          break;
        }
      }

      if (digitCount === 0) return null;
      const numeric = Number(input.slice(start, index));
      if (!Number.isFinite(numeric)) return null;
      tokens.push({ type: 'number', value: numeric });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%') {
      tokens.push({ type: 'op', value: ch });
      index += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      index += 1;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      index += 1;
      continue;
    }

    // Any other character (letters, colons, quotes, semicolons, etc.) is rejected.
    return null;
  }

  return tokens.length > 0 ? tokens : null;
}

class MathParser {
  private readonly tokens: Token[];
  private pos = 0;
  private depth = 0;
  public hasBinaryOperator = false;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token | undefined {
    const token = this.tokens[this.pos];
    this.pos += 1;
    return token;
  }

  private enterDepth(): boolean {
    this.depth += 1;
    return this.depth <= MAX_NESTING_DEPTH;
  }

  private exitDepth(): void {
    this.depth -= 1;
  }

  public parse(): number | null {
    const result = this.parseAdditive();
    if (result === null || !Number.isFinite(result)) return null;
    if (this.pos !== this.tokens.length) return null;
    return result;
  }

  private parseAdditive(): number | null {
    let left = this.parseMultiplicative();
    if (left === null) return null;

    while (true) {
      const next = this.peek();
      if (next?.type !== 'op' || (next.value !== '+' && next.value !== '-')) {
        break;
      }
      this.consume();
      this.hasBinaryOperator = true;
      const right = this.parseMultiplicative();
      if (right === null) return null;
      left = next.value === '+' ? left + right : left - right;
      if (!Number.isFinite(left)) return null;
    }

    return left;
  }

  private parseMultiplicative(): number | null {
    let left = this.parseUnary();
    if (left === null) return null;

    while (true) {
      const next = this.peek();
      if (
        next?.type !== 'op' ||
        (next.value !== '*' && next.value !== '/' && next.value !== '%')
      ) {
        break;
      }
      this.consume();
      this.hasBinaryOperator = true;
      const right = this.parseUnary();
      if (right === null) return null;

      if (next.value === '*') {
        left *= right;
      } else if (next.value === '/') {
        if (right === 0) return null;
        left /= right;
      } else {
        if (right === 0) return null;
        left %= right;
      }

      if (!Number.isFinite(left)) return null;
    }

    return left;
  }

  private parseUnary(): number | null {
    const next = this.peek();
    if (next?.type === 'op' && (next.value === '+' || next.value === '-')) {
      if (!this.enterDepth()) return null;
      this.consume();
      const operand = this.parseUnary();
      this.exitDepth();
      if (operand === null) return null;
      return next.value === '-' ? -operand : operand;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number | null {
    const next = this.peek();
    if (!next) return null;

    if (next.type === 'number') {
      this.consume();
      return next.value;
    }

    if (next.type === 'lparen') {
      if (!this.enterDepth()) return null;
      this.consume();
      const value = this.parseAdditive();
      const closing = this.consume();
      this.exitDepth();
      if (value === null || closing?.type !== 'rparen') return null;
      return value;
    }

    return null;
  }
}

export function formatMathResult(value: number): string {
  const normalized = Object.is(value, -0) ? 0 : value;
  const rounded = Number(normalized.toPrecision(12));
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

/**
 * Evaluates a safe arithmetic expression without eval or dynamic code execution.
 * Returns null for invalid syntax, unsafe inputs, division by zero, non-finite results,
 * or plain numbers without operators (unless prefixed with `=`).
 */
export function evaluateSafeMath(input: string): SafeMathResult | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > MAX_EXPRESSION_LENGTH) {
    return null;
  }

  const hasLeadingEquals = trimmed.startsWith('=');
  const expression = (hasLeadingEquals ? trimmed.slice(1) : trimmed).trim();
  if (!expression || expression.length > MAX_EXPRESSION_LENGTH) {
    return null;
  }

  const tokens = tokenize(expression);
  if (!tokens) return null;

  const parser = new MathParser(tokens);
  const value = parser.parse();
  if (value === null || !Number.isFinite(value)) return null;

  // Plain numbers without operators (e.g. "2026", "12345") must not trigger the calculator.
  if (!hasLeadingEquals && !parser.hasBinaryOperator) {
    return null;
  }

  const normalizedValue = Object.is(value, -0) ? 0 : value;
  return {
    expression,
    value: normalizedValue,
    formatted: formatMathResult(normalizedValue),
  };
}
