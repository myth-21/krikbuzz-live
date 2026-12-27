import { OverPredictionGate } from '../models/OverPredictionGate.js';

const MAX_GATE_TX_RETRIES = 6;

export const isGateDuplicateKeyError = (error) => {
  if (!error || error.code !== 11000) return false;
  const msg = String(error.message || '');
  return (
    msg.includes('idx_over_gate_unique') ||
    msg.includes('overpredictiongates') ||
    Boolean(error.keyPattern && 'over' in error.keyPattern && 'cycle' in error.keyPattern && !('userId' in error.keyPattern))
  );
};

export const isTransientTxError = (error) => {
  if (!error) return false;
  if (typeof error.hasErrorLabel === 'function' && error.hasErrorLabel('TransientTransactionError')) {
    return true;
  }
  return error.code === 112; // WriteConflict
};

/**
 * Executes a transaction callback with bounded retries for OverPredictionGate
 * upsert contention (E11000 on idx_over_gate_unique) and WriteConflict errors.
 * Never swallows E11000 from Prediction or Ball unique indexes.
 */
export const runWithGateTransaction = async (Model, fn, { maxRetries = MAX_GATE_TX_RETRIES } = {}) => {
  let attempt = 0;

  while (true) {
    attempt += 1;
    const session = await Model.startSession();
    try {
      let result;
      await session.withTransaction(
        async () => {
          result = await fn(session, attempt);
        },
        {
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
        }
      );
      return result;
    } catch (error) {
      const shouldRetry =
        attempt < maxRetries &&
        (isGateDuplicateKeyError(error) || isTransientTxError(error));

      if (shouldRetry) {
        continue;
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }
};

/**
 * Acquires an exclusive write lock on an OPEN OverPredictionGate inside `session`.
 * Returns `{ ok: true, gate }` if open and locked for this transaction, or `{ ok: false, gate }`
 * if the over has already been locked by ball persistence.
 */
export const acquireOpenOverGate = async ({ matchId, cycle, innings, over, session }) => {
  const normalizedId = matchId.toLowerCase();
  const existing = await OverPredictionGate.findOne({
    matchId: normalizedId,
    cycle,
    innings,
    over,
  }).session(session);

  if (!existing) {
    const [created] = await OverPredictionGate.create(
      [
        {
          matchId: normalizedId,
          cycle,
          innings,
          over,
          locked: false,
          lockedAtSeq: null,
          revision: 1,
        },
      ],
      { session }
    );
    return { ok: true, gate: created };
  }

  if (existing.locked) {
    return { ok: false, gate: existing };
  }

  // Unconditional write on the gate document forces WiredTiger to serialize this
  // prediction transaction against any concurrent ball-persistence transaction.
  const lockedForWrite = await OverPredictionGate.findOneAndUpdate(
    { _id: existing._id, locked: false },
    { $inc: { revision: 1 } },
    { session, returnDocument: 'after' }
  );

  if (!lockedForWrite) {
    return { ok: false, gate: existing };
  }

  return { ok: true, gate: lockedForWrite };
};

/**
 * Atomically marks the OverPredictionGate for `(matchId, cycle, innings, over)` as `locked: true`
 * inside `session` (or standalone if `session` is omitted for defense-in-depth calls).
 * Avoids MongoDB `$min` treating `null` as less than positive integers.
 */
export const lockOverGate = async ({ matchId, cycle, innings, over, seq = null, session = null }) => {
  const normalizedId = matchId.toLowerCase();
  const queryOptions = session ? { session } : {};
  const existing = await OverPredictionGate.findOne(
    { matchId: normalizedId, cycle, innings, over },
    null,
    queryOptions
  );

  const hasSeq = Number.isInteger(seq) && seq >= 1;

  if (!existing) {
    const [created] = await OverPredictionGate.create(
      [
        {
          matchId: normalizedId,
          cycle,
          innings,
          over,
          locked: true,
          lockedAtSeq: hasSeq ? seq : null,
          revision: 1,
        },
      ],
      queryOptions
    );
    return created;
  }

  const nextLockedAtSeq = hasSeq
    ? existing.lockedAtSeq === null
      ? seq
      : Math.min(existing.lockedAtSeq, seq)
    : existing.lockedAtSeq;

  return OverPredictionGate.findOneAndUpdate(
    { _id: existing._id },
    {
      $set: {
        locked: true,
        lockedAtSeq: nextLockedAtSeq,
      },
      $inc: { revision: 1 },
    },
    { ...queryOptions, returnDocument: 'after' }
  );
};
