/**
 * Returns only the public, safe delivery fields shared across REST APIs,
 * WebSocket replay, and live broadcasts.
 */
export const toPublicBall = (ball) => ({
  matchId: ball.matchId,
  cycle: ball.cycle ?? 1,
  innings: ball.innings,
  seq: ball.seq,
  over: ball.over,
  ballInOver: ball.ballInOver,
  batter: ball.batter,
  bowler: ball.bowler,
  runs: ball.runs,
  batterRuns: ball.batterRuns,
  extras: ball.extras,
  extraType: ball.extraType,
  isWicket: ball.isWicket,
  wicketType: ball.wicketType,
  dismissedBatter: ball.dismissedBatter,
  commentary: ball.commentary,
  createdAt: ball.createdAt
    ? typeof ball.createdAt === 'string'
      ? ball.createdAt
      : ball.createdAt.toISOString()
    : undefined,
});

export const toBallMessage = (ball) => {
  const publicBall = toPublicBall(ball);
  return {
    type: 'ball',
    seq: publicBall.seq,
    matchId: publicBall.matchId,
    ball: publicBall,
  };
};
