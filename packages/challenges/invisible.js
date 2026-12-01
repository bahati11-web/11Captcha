import * as pow from './pow.js';

export const minMs = 0;

export const create = level => {
  const made = pow.create(level);
  return { public: { ...made.public, silent: true }, secret: made.secret };
};

export const check = pow.check;
