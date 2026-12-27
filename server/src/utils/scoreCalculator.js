import { EXTRA_TYPES, ILLEGAL_EXTRA_TYPES } from './constants.js';

const ILLEGAL_EXTRA_SET = new Set(ILLEGAL_EXTRA_TYPES);

/**
 * Determines whether a delivery counts as a legal ball toward overs.
 * Wides and no-balls are NOT legal deliveries; byes and leg-byes ARE legal deliveries.
 */
export const isLegalDelivery = (delivery) => {
  const extraType = delivery?.extraType || EXTRA_TYPES.NONE;
  return !ILLEGAL_EXTRA_SET.has(extraType);
};

/**
 * Converts a legal ball count into standard cricket overs notation (e.g., 6 -> "1.0", 7 -> "1.1").
 */
export const formatOvers = (legalBalls = 0) => {
  const safeBalls = Math.max(0, Math.floor(Number(legalBalls) || 0));
  const completedOvers = Math.floor(safeBalls / 6);
  const remainingBalls = safeBalls % 6;
  return `${completedOvers}.${remainingBalls}`;
};

/**
 * Deterministically computes an innings summary from an ordered or unordered list of deliveries.
 * Guards against duplicate sequence numbers and double-counted wickets.
 */
export const calculateInningsScore = (deliveries = [], options = {}) => {
  if (!Array.isArray(deliveries)) {
    throw new TypeError('deliveries must be an array');
  }

  const inningsFilter =
    typeof options.innings === 'number' ? options.innings : null;

  const seenSequences = new Set();
  const dismissedBatters = new Set();

  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0;
  let totalDeliveries = 0;

  const extras = {
    total: 0,
    wide: 0,
    noBall: 0,
    bye: 0,
    legBye: 0,
    penalty: 0,
  };

  for (const delivery of deliveries) {
    if (!delivery) continue;

    if (inningsFilter !== null && delivery.innings !== inningsFilter) {
      continue;
    }

    // Prevent double-counting duplicate deliveries sharing the same sequence number
    if (delivery.seq !== undefined && delivery.seq !== null) {
      const seqKey = `${delivery.innings ?? 'all'}:${delivery.seq}`;
      if (seenSequences.has(seqKey)) {
        continue;
      }
      seenSequences.add(seqKey);
    }

    const batterRuns = Number(delivery.batterRuns) || 0;
    const deliveryExtras = Number(delivery.extras) || 0;
    const deliveryRuns =
      typeof delivery.runs === 'number'
        ? delivery.runs
        : batterRuns + deliveryExtras;
    const extraType = delivery.extraType || EXTRA_TYPES.NONE;

    totalRuns += deliveryRuns;
    totalDeliveries += 1;

    if (deliveryExtras > 0) {
      extras.total += deliveryExtras;
      if (extraType === EXTRA_TYPES.WIDE) extras.wide += deliveryExtras;
      else if (extraType === EXTRA_TYPES.NO_BALL) extras.noBall += deliveryExtras;
      else if (extraType === EXTRA_TYPES.BYE) extras.bye += deliveryExtras;
      else if (extraType === EXTRA_TYPES.LEG_BYE) extras.legBye += deliveryExtras;
      else if (extraType === EXTRA_TYPES.PENALTY) extras.penalty += deliveryExtras;
    }

    if (isLegalDelivery(delivery)) {
      legalBalls += 1;
    }

    if (delivery.isWicket) {
      const dismissedKey =
        typeof delivery.dismissedBatter === 'string'
          ? delivery.dismissedBatter.trim().toLowerCase()
          : '';

      if (dismissedKey) {
        if (!dismissedBatters.has(dismissedKey)) {
          dismissedBatters.add(dismissedKey);
          wickets += 1;
        }
      } else {
        wickets += 1;
      }
    }
  }

  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInCurrentOver = legalBalls % 6;
  const runRate =
    legalBalls === 0 ? 0 : Number((totalRuns / (legalBalls / 6)).toFixed(2));

  return {
    totalRuns,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    completedOvers,
    ballsInCurrentOver,
    runRate,
    extras,
    totalDeliveries,
  };
};
