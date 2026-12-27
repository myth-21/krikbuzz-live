import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateInningsScore,
  formatOvers,
  isLegalDelivery,
} from '../src/utils/scoreCalculator.js';

const makeBall = (overrides = {}) => ({
  innings: 1,
  seq: 1,
  over: 0,
  ballInOver: 1,
  batter: 'Batter A',
  bowler: 'Bowler X',
  runs: 0,
  batterRuns: 0,
  extras: 0,
  extraType: 'none',
  isWicket: false,
  wicketType: null,
  dismissedBatter: null,
  ...overrides,
});

describe('scoreCalculator', () => {
  it('1. calculates a normal dot ball correctly', () => {
    const score = calculateInningsScore([makeBall({ seq: 1, runs: 0, batterRuns: 0 })]);

    assert.equal(score.totalRuns, 0);
    assert.equal(score.wickets, 0);
    assert.equal(score.legalBalls, 1);
    assert.equal(score.overs, '0.1');
    assert.equal(score.runRate, 0);
    assert.equal(score.extras.total, 0);
  });

  it('2. calculates a four correctly', () => {
    const score = calculateInningsScore([makeBall({ seq: 1, runs: 4, batterRuns: 4 })]);

    assert.equal(score.totalRuns, 4);
    assert.equal(score.legalBalls, 1);
    assert.equal(score.overs, '0.1');
    assert.equal(score.runRate, 24);
    assert.equal(score.extras.total, 0);
  });

  it('3. calculates a six correctly', () => {
    const score = calculateInningsScore([makeBall({ seq: 1, runs: 6, batterRuns: 6 })]);

    assert.equal(score.totalRuns, 6);
    assert.equal(score.legalBalls, 1);
    assert.equal(score.overs, '0.1');
    assert.equal(score.runRate, 36);
    assert.equal(score.extras.total, 0);
  });

  it('4. handles a wide delivery without incrementing legal balls', () => {
    const wide = makeBall({
      seq: 1,
      runs: 1,
      batterRuns: 0,
      extras: 1,
      extraType: 'wide',
    });

    assert.equal(isLegalDelivery(wide), false);

    const score = calculateInningsScore([wide]);
    assert.equal(score.totalRuns, 1);
    assert.equal(score.legalBalls, 0);
    assert.equal(score.overs, '0.0');
    assert.equal(score.runRate, 0);
    assert.equal(score.extras.total, 1);
    assert.equal(score.extras.wide, 1);
    assert.equal(score.totalDeliveries, 1);
  });

  it('5. handles a no-ball (including runs off bat) without incrementing legal balls', () => {
    const noBall = makeBall({
      seq: 1,
      runs: 5,
      batterRuns: 4,
      extras: 1,
      extraType: 'no-ball',
    });

    assert.equal(isLegalDelivery(noBall), false);

    const score = calculateInningsScore([noBall]);
    assert.equal(score.totalRuns, 5);
    assert.equal(score.legalBalls, 0);
    assert.equal(score.overs, '0.0');
    assert.equal(score.runRate, 0);
    assert.equal(score.extras.total, 1);
    assert.equal(score.extras.noBall, 1);
  });

  it('6. handles bye and leg-bye as legal deliveries', () => {
    const bye = makeBall({ seq: 1, runs: 2, batterRuns: 0, extras: 2, extraType: 'bye' });
    const legBye = makeBall({ seq: 2, runs: 1, batterRuns: 0, extras: 1, extraType: 'leg-bye' });

    assert.equal(isLegalDelivery(bye), true);
    assert.equal(isLegalDelivery(legBye), true);

    const score = calculateInningsScore([bye, legBye]);
    assert.equal(score.totalRuns, 3);
    assert.equal(score.legalBalls, 2);
    assert.equal(score.overs, '0.2');
    assert.equal(score.runRate, 9);
    assert.equal(score.extras.total, 3);
    assert.equal(score.extras.bye, 2);
    assert.equal(score.extras.legBye, 1);
  });

  it('7. counts wickets accurately and prevents double-counting', () => {
    const deliveries = [
      makeBall({
        seq: 1,
        isWicket: true,
        wicketType: 'bowled',
        dismissedBatter: 'Batter A',
      }),
      // Duplicate seq should be ignored completely
      makeBall({
        seq: 1,
        isWicket: true,
        wicketType: 'bowled',
        dismissedBatter: 'Batter A',
      }),
      // Same batter listed as dismissed again in same innings should not double-count
      makeBall({
        seq: 2,
        isWicket: true,
        wicketType: 'run-out',
        dismissedBatter: 'Batter A',
      }),
      makeBall({
        seq: 3,
        isWicket: true,
        wicketType: 'caught',
        dismissedBatter: 'Batter B',
      }),
    ];

    const score = calculateInningsScore(deliveries);
    assert.equal(score.wickets, 2);
    assert.equal(score.legalBalls, 3);
    assert.equal(score.overs, '0.3');
  });

  it('8. calculates a full over containing six legal balls', () => {
    const over = [
      makeBall({ seq: 1, ballInOver: 1, runs: 0, batterRuns: 0 }),
      makeBall({ seq: 2, ballInOver: 2, runs: 1, batterRuns: 1 }),
      makeBall({ seq: 3, ballInOver: 3, runs: 4, batterRuns: 4 }),
      makeBall({ seq: 4, ballInOver: 4, runs: 0, batterRuns: 0, isWicket: true, wicketType: 'lbw', dismissedBatter: 'Batter A' }),
      makeBall({ seq: 5, ballInOver: 5, runs: 6, batterRuns: 6 }),
      makeBall({ seq: 6, ballInOver: 6, runs: 1, batterRuns: 1 }),
    ];

    const score = calculateInningsScore(over);
    assert.equal(score.totalRuns, 12);
    assert.equal(score.wickets, 1);
    assert.equal(score.legalBalls, 6);
    assert.equal(score.overs, '1.0');
    assert.equal(score.completedOvers, 1);
    assert.equal(score.ballsInCurrentOver, 0);
    assert.equal(score.runRate, 12);
  });

  it('9. excludes illegal deliveries from the legal-ball total in a mixed over', () => {
    const deliveries = [
      makeBall({ seq: 1, ballInOver: 1, runs: 1, batterRuns: 1 }),
      makeBall({ seq: 2, ballInOver: 2, runs: 1, batterRuns: 0, extras: 1, extraType: 'wide' }),
      makeBall({ seq: 3, ballInOver: 3, runs: 2, batterRuns: 1, extras: 1, extraType: 'no-ball' }),
      makeBall({ seq: 4, ballInOver: 4, runs: 4, batterRuns: 4 }),
    ];

    const score = calculateInningsScore(deliveries);
    assert.equal(score.totalRuns, 8);
    assert.equal(score.totalDeliveries, 4);
    assert.equal(score.legalBalls, 2);
    assert.equal(score.overs, '0.2');
    assert.equal(score.runRate, 24);
    assert.equal(score.extras.total, 2);
    assert.equal(score.extras.wide, 1);
    assert.equal(score.extras.noBall, 1);
  });

  it('10. handles a match with zero legal balls safely', () => {
    const empty = calculateInningsScore([]);
    assert.deepEqual(empty, {
      totalRuns: 0,
      wickets: 0,
      legalBalls: 0,
      overs: '0.0',
      completedOvers: 0,
      ballsInCurrentOver: 0,
      runRate: 0,
      extras: {
        total: 0,
        wide: 0,
        noBall: 0,
        bye: 0,
        legBye: 0,
        penalty: 0,
      },
      totalDeliveries: 0,
    });
    assert.equal(Number.isFinite(empty.runRate), true);
    assert.equal(formatOvers(0), '0.0');
  });

  it('filters deliveries by innings when options.innings is supplied', () => {
    const deliveries = [
      makeBall({ innings: 1, seq: 1, runs: 4, batterRuns: 4 }),
      makeBall({ innings: 2, seq: 2, runs: 6, batterRuns: 6 }),
    ];

    const inn1 = calculateInningsScore(deliveries, { innings: 1 });
    const inn2 = calculateInningsScore(deliveries, { innings: 2 });
    assert.equal(inn1.totalRuns, 4);
    assert.equal(inn2.totalRuns, 6);
  });
});
