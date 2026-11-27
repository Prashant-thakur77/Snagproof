import { describe, expect, it } from 'vitest';
import { decideClosure, REVIEW_FALSE_FIX } from './prompts';

describe('closure decision table', () => {
  it('signs off only when said fixed, looks fixed and the second check says yes', () => {
    expect(decideClosure('fixed', 'no', 'yes')).toMatchObject({ decision: 'signed_off', status: 'closed' });
  });
  it('catches a false "fixed": said fixed, still visible', () => {
    expect(decideClosure('fixed', 'yes', null)).toMatchObject({ decision: 'needs_review', note: REVIEW_FALSE_FIX });
  });
  it('holds a fix the second check does not confirm', () => {
    expect(decideClosure('fixed', 'no', 'unclear').status).toBe('needs_review');
    expect(decideClosure('fixed', 'no', 'no').status).toBe('needs_review');
  });
  it('flags an unclear photo for a look', () => {
    expect(decideClosure('fixed', 'unclear', null).status).toBe('needs_review');
  });
  it('keeps not-fixed items open', () => {
    expect(decideClosure('not_fixed', null, null)).toMatchObject({ decision: 'still_open', status: 'open' });
  });
  it('asks for a look when it looks fixed but nobody said so', () => {
    expect(decideClosure('unclear', 'no', null).status).toBe('needs_review');
  });
});
