import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Match } from '../src/models/Match.js';
import { Prediction } from '../src/models/Prediction.js';
import app from '../src/app.js';

const startTestServer = async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  return { server, baseUrl: `http://127.0.0.1:${port}` };
};

describe('GET /api/matches/:id/leaderboard', () => {
  let server;
  let baseUrl;
  const matchA = `lb-a-${Date.now()}`;
  const matchB = `lb-b-${Date.now()}`;
  const runTag = `${Date.now()}-${Math.floor(Math.random() * 1e5)}`;
  const emails = [
    `lb-zara-${runTag}@example.com`,
    `lb-aarav-${runTag}@example.com`,
    `lb-maya-${runTag}@example.com`,
    `lb-pending-${runTag}@example.com`,
  ];
  let users = [];

  before(async () => {
    await connectDatabase();
    ({ server, baseUrl } = await startTestServer());

    await Match.create([
      {
        matchId: matchA,
        title: 'Leaderboard Match A',
        format: 'T20',
        status: 'live',
        cycle: 2,
        teamA: { name: 'India', shortCode: 'IND' },
        teamB: { name: 'England', shortCode: 'ENG' },
        venue: 'Test Stadium',
        startTime: new Date(),
        currentInnings: 1,
      },
      {
        matchId: matchB,
        title: 'Leaderboard Match B',
        format: 'T20',
        status: 'live',
        cycle: 1,
        teamA: { name: 'Australia', shortCode: 'AUS' },
        teamB: { name: 'South Africa', shortCode: 'RSA' },
        venue: 'Other Stadium',
        startTime: new Date(),
        currentInnings: 1,
      },
    ]);

    users = await User.create([
      { name: 'Zara Khan', email: emails[0], password: 'Password123!' },
      { name: 'Aarav Patel', email: emails[1], password: 'Password123!' },
      { name: 'Maya Verma', email: emails[2], password: 'Password123!' },
      { name: 'Pending Only', email: emails[3], password: 'Password123!' },
    ]);

    // Seed predictions across multiple cycles, statuses, and matches
    await Prediction.create([
      // Zara: 10 (cycle 1) + 3 (cycle 2) = 13 pts, 2 scored predictions
      { userId: users[0]._id, matchId: matchA, cycle: 1, innings: 1, over: 0, predictedBucket: '0-5', actualRuns: 4, points: 10, status: 'scored' },
      { userId: users[0]._id, matchId: matchA, cycle: 2, innings: 1, over: 0, predictedBucket: '6-10', actualRuns: 3, points: 3, status: 'scored' },
      // Pending prediction for Zara must NOT be counted
      { userId: users[0]._id, matchId: matchA, cycle: 2, innings: 1, over: 1, predictedBucket: '11+', actualRuns: null, points: null, status: 'pending' },
      // Match B prediction for Zara must NOT leak into Match A
      { userId: users[0]._id, matchId: matchB, cycle: 1, innings: 1, over: 0, predictedBucket: '11+', actualRuns: 14, points: 10, status: 'scored' },

      // Aarav: 10 pts, 1 scored prediction (tied on 10 pts with Maya, fewer predictions? Both 1 -> alphabetical)
      { userId: users[1]._id, matchId: matchA, cycle: 1, innings: 1, over: 1, predictedBucket: '6-10', actualRuns: 8, points: 10, status: 'scored' },

      // Maya: 10 pts, 1 scored prediction
      { userId: users[2]._id, matchId: matchA, cycle: 2, innings: 1, over: 2, predictedBucket: '11+', actualRuns: 12, points: 10, status: 'scored' },

      // Pending/locked-only user must NOT appear on leaderboard at all
      { userId: users[3]._id, matchId: matchA, cycle: 2, innings: 1, over: 3, predictedBucket: '0-5', actualRuns: null, points: null, status: 'locked' },
    ]);
  });

  after(async () => {
    await Prediction.deleteMany({ matchId: { $in: [matchA, matchB] } });
    await Match.deleteMany({ matchId: { $in: [matchA, matchB] } });
    await User.deleteMany({ email: { $in: emails } });
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDatabase();
  });

  it('aggregates all cycles for a match, excludes pending/locked/other matches, breaks ties deterministically, and omits private fields', async () => {
    const res = await fetch(`${baseUrl}/api/matches/${matchA}/leaderboard`);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.matchId, matchA);
    assert.equal(body.leaderboard.length, 3);

    // 1: Zara (13 pts, 2 preds across cycle 1 + 2)
    assert.deepEqual(body.leaderboard[0], {
      rank: 1,
      userId: users[0]._id.toString(),
      name: 'Zara Khan',
      totalPoints: 13,
      predictionsCount: 2,
    });

    // 2: Aarav (10 pts, 1 pred — beats Maya alphabetically on tie)
    assert.deepEqual(body.leaderboard[1], {
      rank: 2,
      userId: users[1]._id.toString(),
      name: 'Aarav Patel',
      totalPoints: 10,
      predictionsCount: 1,
    });

    // 3: Maya (10 pts, 1 pred)
    assert.deepEqual(body.leaderboard[2], {
      rank: 3,
      userId: users[2]._id.toString(),
      name: 'Maya Verma',
      totalPoints: 10,
      predictionsCount: 1,
    });

    // Verify no private user fields are leaked
    for (const entry of body.leaderboard) {
      assert.equal('email' in entry, false);
      assert.equal('password' in entry, false);
      assert.equal('role' in entry, false);
      assert.equal('createdAt' in entry, false);
    }
  });

  it('returns an empty leaderboard for a match with no scored predictions', async () => {
    const emptyMatch = `lb-empty-${Date.now()}`;
    await Match.create({
      matchId: emptyMatch,
      title: 'Empty Match',
      format: 'T20',
      status: 'upcoming',
      cycle: 1,
      teamA: { name: 'Team A', shortCode: 'TMA' },
      teamB: { name: 'Team B', shortCode: 'TMB' },
      venue: 'Empty Ground',
      startTime: new Date(),
      currentInnings: 1,
    });

    try {
      const res = await fetch(`${baseUrl}/api/matches/${emptyMatch}/leaderboard`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.matchId, emptyMatch);
      assert.deepEqual(body.leaderboard, []);
    } finally {
      await Match.deleteOne({ matchId: emptyMatch });
    }
  });

  it('returns 404 when the match does not exist', async () => {
    const res = await fetch(`${baseUrl}/api/matches/nonexistent-lb-match/leaderboard`);
    assert.equal(res.status, 404);
  });
});
