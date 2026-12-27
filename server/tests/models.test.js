import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/models/Match.js';
import { Ball } from '../src/models/Ball.js';
import { DEMO_MATCH_ID } from '../src/utils/constants.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { calculateInningsScore } from '../src/utils/scoreCalculator.js';

const buildMatchPayload = (overrides = {}) => ({
  matchId: DEMO_MATCH_ID,
  title: 'Demo T20 Clash',
  format: 'T20',
  status: 'upcoming',
  teamA: { name: 'Team Alpha', shortCode: 'ALP' },
  teamB: { name: 'Team Bravo', shortCode: 'BRV' },
  venue: 'Central Stadium',
  startTime: new Date('2026-12-25T14:00:00Z'),
  currentInnings: 1,
  ...overrides,
});

const buildBallPayload = (matchId, overrides = {}) => ({
  matchId,
  innings: 1,
  seq: 1,
  over: 0,
  ballInOver: 1,
  batter: 'Batter One',
  bowler: 'Bowler One',
  runs: 0,
  batterRuns: 0,
  extras: 0,
  extraType: 'none',
  isWicket: false,
  wicketType: null,
  dismissedBatter: null,
  commentary: '',
  ...overrides,
});

describe('Match and Ball Mongoose schema validation', () => {
  it('validates a demo Match document with identifier "demo"', async () => {
    const match = new Match(buildMatchPayload());
    await match.validate();

    assert.equal(match.matchId, 'demo');
    assert.equal(match.format, 'T20');
    assert.equal(match.status, 'upcoming');
    assert.equal(match.currentInnings, 1);
  });

  it('rejects duplicate team short codes or invalid innings for T20', async () => {
    const sameCode = new Match(
      buildMatchPayload({
        teamA: { name: 'Team Alpha', shortCode: 'ALP' },
        teamB: { name: 'Team Bravo', shortCode: 'ALP' },
      })
    );
    await assert.rejects(() => sameCode.validate());

    const invalidInnings = new Match(buildMatchPayload({ format: 'T20', currentInnings: 3 }));
    await assert.rejects(() => invalidInnings.validate());
  });

  it('validates wide, no-ball, bye, leg-bye, and wicket deliveries', async () => {
    const wide = new Ball(
      buildBallPayload('demo', { seq: 1, runs: 1, batterRuns: 0, extras: 1, extraType: 'wide' })
    );
    await wide.validate();
    assert.equal(wide.isLegalDelivery, false);

    const noBall = new Ball(
      buildBallPayload('demo', { seq: 2, runs: 5, batterRuns: 4, extras: 1, extraType: 'no-ball' })
    );
    await noBall.validate();
    assert.equal(noBall.isLegalDelivery, false);

    const bye = new Ball(
      buildBallPayload('demo', { seq: 3, runs: 2, batterRuns: 0, extras: 2, extraType: 'bye' })
    );
    await bye.validate();
    assert.equal(bye.isLegalDelivery, true);

    const wicket = new Ball(
      buildBallPayload('demo', {
        seq: 4,
        isWicket: true,
        wicketType: 'bowled',
        dismissedBatter: 'Batter One',
      })
    );
    await wicket.validate();
    assert.equal(wicket.isLegalDelivery, true);
  });

  it('rejects inconsistent runs, wide batter runs, and incomplete wicket metadata', async () => {
    const mismatchedRuns = new Ball(buildBallPayload('demo', { runs: 4, batterRuns: 2, extras: 0 }));
    await assert.rejects(() => mismatchedRuns.validate());

    const wideWithBatRuns = new Ball(
      buildBallPayload('demo', { runs: 2, batterRuns: 1, extras: 1, extraType: 'wide' })
    );
    await assert.rejects(() => wideWithBatRuns.validate());

    const incompleteWicket = new Ball(
      buildBallPayload('demo', { isWicket: true, wicketType: null, dismissedBatter: null })
    );
    await assert.rejects(() => incompleteWicket.validate());
  });
});

describe('MongoDB indexes and unique sequence enforcement', () => {
  const stamp = Date.now();
  const matchIdA = `test-match-a-${stamp}`;
  const matchIdB = `test-match-b-${stamp}`;

  before(async () => {
    const result = await connectDatabase();
    assert.equal(result.connected, true, `Expected MongoDB connection, got ${result.reason}`);
    await Match.syncIndexes();
    await Ball.syncIndexes();
  });

  after(async () => {
    await Ball.deleteMany({ matchId: { $in: [matchIdA, matchIdB] } });
    await Match.deleteMany({ matchId: { $in: [matchIdA, matchIdB] } });
    await disconnectDatabase();
  });

  it('creates required Match and Ball indexes', async () => {
    const matchIndexes = await Match.collection.indexes();
    const ballIndexes = await Ball.collection.indexes();

    assert.ok(matchIndexes.some((idx) => idx.key.matchId === 1 && idx.unique === true));

    const uniqueSeqIdx = ballIndexes.find(
      (idx) => idx.key.matchId === 1 && idx.key.seq === 1 && idx.unique === true
    );
    assert.ok(uniqueSeqIdx, 'Expected unique compound index on { matchId: 1, seq: 1 }');

    assert.ok(
      ballIndexes.some((idx) => idx.key.matchId === 1 && idx.key.innings === 1),
      'Expected compound index on { matchId: 1, innings: 1 }'
    );
    assert.ok(
      ballIndexes.some((idx) => idx.key.matchId === 1 && idx.key.over === 1),
      'Expected compound index on { matchId: 1, over: 1 }'
    );
  });

  it('rejects duplicate seq numbers within the same match and allows same seq in another match', async () => {
    await Match.create([
      buildMatchPayload({ matchId: matchIdA, title: 'Integrity Test A' }),
      buildMatchPayload({ matchId: matchIdB, title: 'Integrity Test B' }),
    ]);

    await Ball.create(buildBallPayload(matchIdA, { seq: 1, runs: 4, batterRuns: 4 }));

    // Duplicate seq in same match must fail with E11000
    await assert.rejects(
      () => Ball.create(buildBallPayload(matchIdA, { seq: 1, runs: 6, batterRuns: 6 })),
      (error) => error.code === 11000
    );

    // Same seq in a different match is allowed
    const otherBall = await Ball.create(
      buildBallPayload(matchIdB, { seq: 1, runs: 1, batterRuns: 1 })
    );
    assert.equal(otherBall.seq, 1);

    // Retrieve ordered by seq and verify score calculation against DB docs
    await Ball.create(
      buildBallPayload(matchIdA, {
        seq: 2,
        ballInOver: 2,
        runs: 1,
        batterRuns: 0,
        extras: 1,
        extraType: 'wide',
      })
    );

    const deliveries = await Ball.find({ matchId: matchIdA }).sort({ seq: 1 }).lean();
    assert.deepEqual(
      deliveries.map((d) => d.seq),
      [1, 2]
    );

    const score = calculateInningsScore(deliveries);
    assert.equal(score.totalRuns, 5);
    assert.equal(score.legalBalls, 1);
    assert.equal(score.overs, '0.1');
    assert.equal(score.extras.wide, 1);
  });
});
