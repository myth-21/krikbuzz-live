export const ROLES = Object.freeze({
  FAN: 'fan',
  ADMIN: 'admin',
});

export const ROLE_VALUES = Object.freeze(Object.values(ROLES));

export const DEMO_MATCH_ID = 'demo';

export const MATCH_FORMATS = Object.freeze({
  T20: 'T20',
  ODI: 'ODI',
  TEST: 'Test',
});

export const MATCH_FORMAT_VALUES = Object.freeze(Object.values(MATCH_FORMATS));

export const MATCH_STATUSES = Object.freeze({
  UPCOMING: 'upcoming',
  LIVE: 'live',
  COMPLETED: 'completed',
});

export const MATCH_STATUS_VALUES = Object.freeze(Object.values(MATCH_STATUSES));

export const EXTRA_TYPES = Object.freeze({
  NONE: 'none',
  WIDE: 'wide',
  NO_BALL: 'no-ball',
  BYE: 'bye',
  LEG_BYE: 'leg-bye',
  PENALTY: 'penalty',
});

export const EXTRA_TYPE_VALUES = Object.freeze(Object.values(EXTRA_TYPES));

export const ILLEGAL_EXTRA_TYPES = Object.freeze([
  EXTRA_TYPES.WIDE,
  EXTRA_TYPES.NO_BALL,
]);

export const WICKET_TYPES = Object.freeze([
  'bowled',
  'caught',
  'lbw',
  'run-out',
  'stumped',
  'hit-wicket',
  'retired-out',
  'obstructing-field',
  'timed-out',
  'hit-ball-twice',
]);

export const PREDICTION_BUCKETS = Object.freeze(['0-5', '6-10', '11+']);

export const PREDICTION_STATUSES = Object.freeze({
  PENDING: 'pending',
  LOCKED: 'locked',
  SCORED: 'scored',
});

export const PREDICTION_STATUS_VALUES = Object.freeze(Object.values(PREDICTION_STATUSES));

export const PREDICTION_POINTS = Object.freeze({
  EXACT: 10,
  ADJACENT: 3,
  MISS: 0,
});
