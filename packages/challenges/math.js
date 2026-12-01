import { randomInt } from 'node:crypto';

export const minMs = 600;

export const create = level => {
  if (level >= 5) {
    const b = randomInt(2, 10);
    const c = randomInt(2, 10);
    const minus = randomInt(2) === 1;
    const a = minus ? b * c + randomInt(0, 15) : randomInt(2, 40);
    const result = minus ? a - b * c : a + b * c;
    return { public: { question: `${a} ${minus ? '-' : '+'} ${b} × ${c}` }, secret: { answer: String(result) } };
  }
  const op = ['+', '-', '×'][randomInt(3)];
  let a = randomInt(2, 13);
  let b = randomInt(2, 13);
  if (op === '-' && b > a) [a, b] = [b, a];
  const result = op === '+' ? a + b : op === '-' ? a - b : a * b;
  return { public: { question: `${a} ${op} ${b}` }, secret: { answer: String(result) } };
};

export const check = (secret, answer) => /^-?\d{1,6}$/.test(String(answer ?? '').trim()) && String(answer).trim() === secret.answer;
