import crypto from 'node:crypto';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { SimulatorLease } from '../models/SimulatorLease.js';
import { getTeamRoster } from '../data/demoMatchConfig.js';
import {
  DEMO_MATCH_ID,
  EXTRA_TYPES,
  MATCH_FORMATS,
  MATCH_STATUSES,
} from '../utils/constants.js';
import { calculateInningsScore, isLegalDelivery } from '../utils/scoreCalculator.js';
import {
  isGateDuplicateKeyError,
  lockOverGate,
  runWithGateTransaction,
} from './overGateService.js';

const DEFAULT_INTERVAL_MS = 3000;
const LEASE_TTL_MS = 30000;
const LEASE_RENEW_DIVISOR = 3;
const RECOVERY_INITIAL_DELAY_MS = 2000;
const RECOVERY_MAX_DELAY_MS = 30000;
const SIMULATOR_STALL_THRESHOLD_MS = 30000;
const MAX_WICKETS = 10;

const FORMAT_MAX_OVERS = Object.freeze({
  [MATCH_FORMATS.T20]: 20,
  [MATCH_FORMATS.ODI]: 50,
  [MATCH_FORMATS.TEST]: null,
});

const WICKET_OUTCOMES = Object.freeze([
  { wicketType: 'caught', weight: 45, template: (bat, bowl) => `WICKET! ${bat} skies ${bowl} and is caught safely in the ring.` },
  { wicketType: 'bowled', weight: 25, template: (bat, bowl) => `BOWLED! ${bowl} beats the defence and rattles ${bat}'s stumps.` },
  { wicketType: 'lbw', weight: 15, template: (bat, bowl) => `OUT LBW! ${bowl} traps ${bat} right in front of middle stump.` },
  { wicketType: 'stumped', weight: 8, template: (bat, bowl) => `STUMPED! ${bat} steps down to ${bowl} and the keeper whips the bails off.` },
  { wicketType: 'run-out', weight: 7, template: (bat) => `RUN OUT! Direct hit catches ${bat} short of the crease.` },
]);

const DELIVERY_WEIGHTS = Object.freeze([
  { kind: 'dot', weight: 28 },
  { kind: 'single', weight: 26 },
  { kind: 'two', weight: 10 },
  { kind: 'three', weight: 2 },
  { kind: 'four', weight: 11 },
  { kind: 'six', weight: 5 },
  { kind: 'wide', weight: 5 },
  { kind: 'no-ball', weight: 3 },
  { kind: 'bye', weight: 2 },
  { kind: 'leg-bye', weight: 3 },
  { kind: 'wicket', weight: 5 },
]);

const pickWeighted = (items, rng) => {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let cursor = rng() * total;
  for (const item of items) {
    cursor -= item.weight;
    if (cursor <= 0) return item;
  }
  return items[items.length - 1];
};

const pickFrom = (list, rng) => list[Math.floor(rng() * list.length)];

const getMaxLegalBalls = (format) => {
  const overs = FORMAT_MAX_OVERS[format];
  return overs ? overs * 6 : Infinity;
};

const getMaxInnings = (format) => (format === MATCH_FORMATS.TEST ? 4 : 2);

const createInningsState = (battingRoster, bowlingRoster) => ({
  battingRoster,
  bowlingRoster,
  legalBalls: 0,
  totalRuns: 0,
  wickets: 0,
  strikerIdx: 0,
  nonStrikerIdx: 1,
  nextBatterIdx: 2,
  bowlerIdx: 0,
  dismissedNames: new Set(),
});

const getActiveBatter = (state, idx) => state.battingRoster.batters[idx] || `Batter ${idx + 1}`;
const getActiveBowler = (state) =>
  state.bowlingRoster.bowlers[state.bowlerIdx % state.bowlingRoster.bowlers.length] || 'Bowler 1';

const applyDeliveryToInningsState = (state, delivery) => {
  const batterRuns = Number(delivery.batterRuns) || 0;
  const extras = Number(delivery.extras) || 0;
  const totalRuns = typeof delivery.runs === 'number' ? delivery.runs : batterRuns + extras;
  const extraType = delivery.extraType || EXTRA_TYPES.NONE;
  const legal = isLegalDelivery(delivery);

  state.totalRuns += totalRuns;

  if (legal) {
    state.legalBalls += 1;
  }

  // Handle wicket transition before strike rotation so the incoming batter replaces the dismissed one
  if (delivery.isWicket) {
    const dismissedName =
      typeof delivery.dismissedBatter === 'string'
        ? delivery.dismissedBatter.trim()
        : getActiveBatter(state, state.strikerIdx);

    const key = dismissedName.toLowerCase();
    if (!state.dismissedNames.has(key)) {
      state.dismissedNames.add(key);
      state.wickets = Math.min(MAX_WICKETS, state.wickets + 1);
    }

    if (state.wickets < MAX_WICKETS && state.nextBatterIdx < state.battingRoster.batters.length) {
      const nonStrikerName = getActiveBatter(state, state.nonStrikerIdx).toLowerCase();
      if (nonStrikerName === key) {
        state.nonStrikerIdx = state.nextBatterIdx;
      } else {
        state.strikerIdx = state.nextBatterIdx;
      }
      state.nextBatterIdx += 1;
    }
  }

  // Strike rotation for odd runs scored by running
  const shouldRotateForRuns =
    extraType === EXTRA_TYPES.NONE || extraType === EXTRA_TYPES.NO_BALL
      ? batterRuns % 2 === 1
      : extraType === EXTRA_TYPES.BYE || extraType === EXTRA_TYPES.LEG_BYE
        ? extras % 2 === 1
        : false;

  if (shouldRotateForRuns) {
    [state.strikerIdx, state.nonStrikerIdx] = [state.nonStrikerIdx, state.strikerIdx];
  }

  // End-of-over strike change and bowler rotation
  if (legal && state.legalBalls > 0 && state.legalBalls % 6 === 0) {
    [state.strikerIdx, state.nonStrikerIdx] = [state.nonStrikerIdx, state.strikerIdx];
    state.bowlerIdx = (state.bowlerIdx + 1) % state.bowlingRoster.bowlers.length;
  }
};

export class MatchSimulator {
  constructor({
    matchId = DEMO_MATCH_ID,
    intervalMs = DEFAULT_INTERVAL_MS,
    leaseTtlMs = LEASE_TTL_MS,
    leaseRenewIntervalMs = null,
    autoRecover = false,
    recoveryInitialDelayMs = RECOVERY_INITIAL_DELAY_MS,
    recoveryMaxDelayMs = RECOVERY_MAX_DELAY_MS,
    stallThresholdMs = SIMULATOR_STALL_THRESHOLD_MS,
    useLease = true,
    loopForever = false,
    onBallPersisted = null,
    rng = Math.random,
    logger = console,
  } = {}) {
    this.matchId = matchId.toLowerCase();
    this.intervalMs = Math.max(200, intervalMs);
    this.leaseTtlMs = Math.max(300, leaseTtlMs);
    this.leaseRenewIntervalMs =
      leaseRenewIntervalMs !== null
        ? Math.max(100, leaseRenewIntervalMs)
        : Math.max(100, Math.floor(this.leaseTtlMs / LEASE_RENEW_DIVISOR));
    this.autoRecover = Boolean(autoRecover);
    this.recoveryInitialDelayMs = Math.max(50, recoveryInitialDelayMs);
    this.recoveryMaxDelayMs = Math.max(this.recoveryInitialDelayMs, recoveryMaxDelayMs);
    this.stallThresholdMs = Math.max(1000, stallThresholdMs);
    this.useLease = useLease;
    this.loopForever = Boolean(loopForever);
    this.onBallPersisted = typeof onBallPersisted === 'function' ? onBallPersisted : null;
    this.rng = rng;
    this.logger = logger;
    this.ownerId = `${process.pid}-${crypto.randomUUID()}`;

    this.timer = null;
    this.renewalTimer = null;
    this.recoveryTimer = null;
    this.isRunning = false;
    this.isRecovering = false;
    this.hasActiveLease = false;
    this.leaseLost = false;
    this.inFlightTick = null;
    this.inFlightRenewal = null;
    this.inFlightRecovery = null;
    this.stopRequested = false;
    this.explicitStopRequested = false;

    this.recoveryAttempt = 0;
    this.state = 'idle';
    this.lastDeliveryAt = null;
    this.lastLeaseRenewedAt = null;
    this.lastLeaseLostAt = null;
    this.lastRecoveryAt = null;
    this.lastError = null;

    this.match = null;
    this.lastSeq = 0;
    this.currentCycle = 1;
    this.currentInnings = 1;
    this.inningsStates = new Map();
    this.stateLoaded = false;
  }

  getStatus() {
    const nowMs = Date.now();
    const lastDeliveryMs = this.lastDeliveryAt ? new Date(this.lastDeliveryAt).getTime() : null;
    const msSinceLastDelivery =
      lastDeliveryMs !== null && Number.isFinite(lastDeliveryMs)
        ? Math.max(0, nowMs - lastDeliveryMs)
        : null;
    const isStalled =
      this.state === 'recovering' ||
      this.state === 'lease_lost' ||
      (this.isRunning && msSinceLastDelivery !== null && msSinceLastDelivery > this.stallThresholdMs);

    return {
      matchId: this.matchId,
      ownerId: this.ownerId,
      state: this.state,
      isRunning: this.isRunning,
      isRecovering: this.isRecovering,
      hasActiveLease: this.hasActiveLease,
      leaseLost: this.leaseLost,
      recoveryAttempt: this.recoveryAttempt,
      lastSeq: this.lastSeq,
      cycle: this.currentCycle,
      currentInnings: this.currentInnings,
      lastDeliveryAt: this.lastDeliveryAt,
      msSinceLastDelivery,
      lastLeaseRenewedAt: this.lastLeaseRenewedAt,
      lastLeaseLostAt: this.lastLeaseLostAt,
      lastRecoveryAt: this.lastRecoveryAt,
      lastError: this.lastError,
      isStalled,
      stallThresholdMs: this.stallThresholdMs,
    };
  }

  getRecoveryBackoffMs(attempt = this.recoveryAttempt + 1) {
    const exponent = Math.max(0, attempt - 1);
    return Math.min(this.recoveryInitialDelayMs * 2 ** exponent, this.recoveryMaxDelayMs);
  }

  getRostersForInnings(innings) {
    const teamARoster = getTeamRoster(this.match.teamA.shortCode);
    const teamBRoster = getTeamRoster(this.match.teamB.shortCode);
    return innings % 2 === 1
      ? { battingRoster: teamARoster, bowlingRoster: teamBRoster }
      : { battingRoster: teamBRoster, bowlingRoster: teamARoster };
  }

  getOrCreateInningsState(innings) {
    if (!this.inningsStates.has(innings)) {
      const { battingRoster, bowlingRoster } = this.getRostersForInnings(innings);
      this.inningsStates.set(innings, createInningsState(battingRoster, bowlingRoster));
    }
    return this.inningsStates.get(innings);
  }

  isInningsComplete(innings) {
    const state = this.getOrCreateInningsState(innings);
    if (state.wickets >= MAX_WICKETS) return true;
    if (state.legalBalls >= getMaxLegalBalls(this.match.format)) return true;

    if (innings === 2 && this.inningsStates.has(1)) {
      const target = this.inningsStates.get(1).totalRuns + 1;
      if (state.totalRuns >= target) return true;
    }

    return false;
  }

  /**
   * Attempts to initially acquire (or reclaim an expired) lease for this match.
   * Only used at startup or explicit direct acquisition — never used to steal
   * a lease mid-run during renewal.
   */
  async acquireLease() {
    if (!this.useLease) {
      this.hasActiveLease = true;
      return true;
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.leaseTtlMs);

    try {
      const lease = await SimulatorLease.findOneAndUpdate(
        {
          matchId: this.matchId,
          $or: [{ ownerId: this.ownerId }, { expiresAt: { $lte: now } }],
        },
        {
          $set: {
            ownerId: this.ownerId,
            expiresAt,
          },
          $setOnInsert: {
            matchId: this.matchId,
          },
        },
        {
          upsert: true,
          returnDocument: 'after',
        }
      );

      const acquired = lease?.ownerId === this.ownerId;
      this.hasActiveLease = acquired;
      if (acquired) {
        this.lastLeaseRenewedAt = now.toISOString();
      }
      return acquired;
    } catch (error) {
      // E11000 means another instance actively holds a valid unexpired lease
      if (error.code === 11000) {
        this.hasActiveLease = false;
        return false;
      }
      this.hasActiveLease = false;
      throw error;
    }
  }

  /**
   * Strictly renews an already-owned, unexpired lease.
   * Never upserts and never steals an expired lease from another instance.
   */
  async renewLease() {
    if (!this.useLease) return true;

    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.leaseTtlMs);

    const lease = await SimulatorLease.findOneAndUpdate(
      {
        matchId: this.matchId,
        ownerId: this.ownerId,
        expiresAt: { $gt: now },
      },
      {
        $set: { expiresAt },
      },
      {
        upsert: false,
        returnDocument: 'after',
      }
    );

    const renewed = lease?.ownerId === this.ownerId;
    this.hasActiveLease = renewed;
    if (renewed) {
      this.lastLeaseRenewedAt = now.toISOString();
    }
    return renewed;
  }

  stopDueToLeaseFailure(reason) {
    if (this.leaseLost) return;
    this.leaseLost = true;
    this.hasActiveLease = false;
    this.stopRequested = true;
    this.isRunning = false;
    this.lastLeaseLostAt = new Date().toISOString();
    this.lastError = reason;

    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.renewalTimer) {
      clearTimeout(this.renewalTimer);
      this.renewalTimer = null;
    }

    this.logger.error?.(
      `[sim] Stopping simulator for "${this.matchId}" immediately due to lease failure: ${reason}`
    );

    if (this.autoRecover && !this.explicitStopRequested) {
      this.state = 'recovering';
      this.isRecovering = true;
      this.scheduleLeaseRecovery();
    } else if (!this.explicitStopRequested) {
      this.state = 'lease_lost';
    }
  }

  scheduleLeaseRecovery() {
    if (!this.autoRecover || !this.useLease || this.explicitStopRequested || this.isRunning) {
      return;
    }
    if (this.recoveryTimer) return;

    const nextAttempt = this.recoveryAttempt + 1;
    const delayMs = this.getRecoveryBackoffMs(nextAttempt);
    this.isRecovering = true;
    this.state = 'recovering';

    this.logger.warn?.(
      `[sim] Scheduling lease recovery attempt #${nextAttempt} for "${this.matchId}" in ${delayMs}ms.`
    );

    this.recoveryTimer = setTimeout(async () => {
      this.recoveryTimer = null;
      if (this.explicitStopRequested || this.isRunning) return;

      const result = await this.attemptLeaseRecovery();
      if (!result.recovered && result.retryable !== false && !this.explicitStopRequested) {
        this.scheduleLeaseRecovery();
      }
    }, delayMs);

    if (typeof this.recoveryTimer.unref === 'function') {
      this.recoveryTimer.unref();
    }
  }

  /**
   * Attempts one safe lease recovery cycle:
   *  1. Checks existing lease ownership first — never steals another active simulator's lease.
   *  2. If this process still holds an active lease, renews it strictly instead of overwriting.
   *  3. Otherwise attempts atomic acquisition only when missing or expired.
   *  4. Reconstructs state strictly from persisted Ball documents (preserving seq, cycle,
   *     innings, over, batter/bowler state, and history) before resuming timers.
   */
  async attemptLeaseRecovery() {
    if (this.explicitStopRequested) {
      return { recovered: false, retryable: false, reason: 'explicit_stop' };
    }
    if (this.isRunning && this.hasActiveLease && !this.leaseLost) {
      return { recovered: false, retryable: false, reason: 'already_running' };
    }
    if (this.inFlightRecovery) {
      return this.inFlightRecovery;
    }

    const run = (async () => {
      this.recoveryAttempt += 1;
      const attemptNum = this.recoveryAttempt;
      this.isRecovering = true;
      this.state = 'recovering';

      this.logger.log?.(
        `[sim] Recovery attempt #${attemptNum} for "${this.matchId}" checking lease state...`
      );

      let acquiredNow = false;
      try {
        const now = new Date();
        const existingLease = await SimulatorLease.findOne({ matchId: this.matchId }).lean();

        if (existingLease && new Date(existingLease.expiresAt).getTime() > now.getTime()) {
          if (existingLease.ownerId === this.ownerId) {
            // Current process already owns an unexpired lease — strictly renew it.
            const renewed = await this.renewLease();
            if (!renewed) {
              this.lastError = 'existing own lease could not be renewed';
              this.logger.warn?.(
                `[sim] Recovery #${attemptNum} for "${this.matchId}" failed: own lease could not be renewed.`
              );
              return { recovered: false, retryable: true, reason: 'renew_failed' };
            }
            acquiredNow = true;
          } else {
            // Another active instance holds a valid lease — never steal it.
            this.hasActiveLease = false;
            this.lastError = 'lease held by another active simulator';
            this.logger.warn?.(
              `[sim] Recovery #${attemptNum} for "${this.matchId}" deferred: active lease held by "${existingLease.ownerId}" until ${new Date(existingLease.expiresAt).toISOString()}.`
            );
            return { recovered: false, retryable: true, reason: 'lease_held' };
          }
        } else {
          // Lease is absent or expired — atomically acquire (unique matchId + expiry filter).
          const acquired = await this.acquireLease();
          if (!acquired) {
            this.lastError = 'lease held by another active simulator';
            this.logger.warn?.(
              `[sim] Recovery #${attemptNum} for "${this.matchId}" deferred: another instance acquired the lease concurrently.`
            );
            return { recovered: false, retryable: true, reason: 'lease_held' };
          }
          acquiredNow = true;
        }

        // Wait for any stale in-flight tick from before lease loss to settle before reloading state.
        if (this.inFlightTick) {
          await this.inFlightTick.catch(() => {});
        }

        if (this.explicitStopRequested) {
          if (acquiredNow) await this.releaseLease();
          return { recovered: false, retryable: false, reason: 'explicit_stop' };
        }

        await this.recoverState();

        if (this.match.status === MATCH_STATUSES.COMPLETED && !this.loopForever) {
          if (acquiredNow) await this.releaseLease();
          this.isRecovering = false;
          this.state = 'completed';
          this.logger.log?.(
            `[sim] Recovery #${attemptNum} for "${this.matchId}": match already completed. Staying idle.`
          );
          return { recovered: false, retryable: false, reason: 'match_completed' };
        }

        if (this.explicitStopRequested) {
          if (acquiredNow) await this.releaseLease();
          return { recovered: false, retryable: false, reason: 'explicit_stop' };
        }

        this.stopRequested = false;
        this.leaseLost = false;
        this.isRecovering = false;
        this.isRunning = true;
        this.state = 'running';
        this.recoveryAttempt = 0;
        this.lastRecoveryAt = new Date().toISOString();
        this.lastError = null;

        this.logger.log?.(
          `[sim] Lease reacquired and simulator recovered for "${this.matchId}" (cycle=${this.currentCycle}, lastSeq=${this.lastSeq}, innings=${this.currentInnings}).`
        );

        this.scheduleLeaseRenewal();
        this.scheduleNextTick();

        return {
          recovered: true,
          attempt: attemptNum,
          lastSeq: this.lastSeq,
          cycle: this.currentCycle,
          innings: this.currentInnings,
        };
      } catch (error) {
        this.lastError = error.message || 'recovery database error';
        if (acquiredNow) {
          await this.releaseLease();
        }
        this.logger.error?.(
          `[sim] Recovery attempt #${attemptNum} failed for "${this.matchId}": ${this.lastError}`
        );
        return { recovered: false, retryable: true, reason: 'db_error', error };
      }
    })();

    this.inFlightRecovery = run;
    try {
      return await run;
    } finally {
      this.inFlightRecovery = null;
    }
  }

  scheduleLeaseRenewal() {
    if (!this.useLease || this.stopRequested || !this.isRunning) return;

    this.renewalTimer = setTimeout(async () => {
      if (this.stopRequested || !this.isRunning) return;

      this.inFlightRenewal = (async () => {
        try {
          const renewed = await this.renewLease();
          if (!renewed) {
            this.stopDueToLeaseFailure('lease expired or is owned by another instance');
            return false;
          }
          return true;
        } catch (error) {
          this.stopDueToLeaseFailure(error.message || 'renewal database error');
          return false;
        }
      })();

      const ok = await this.inFlightRenewal;
      this.inFlightRenewal = null;

      if (ok) {
        this.scheduleLeaseRenewal();
      }
    }, this.leaseRenewIntervalMs);

    if (typeof this.renewalTimer.unref === 'function') {
      this.renewalTimer.unref();
    }
  }

  async releaseLease() {
    if (!this.useLease) return { deletedCount: 0 };

    try {
      const result = await SimulatorLease.deleteOne({
        matchId: this.matchId,
        ownerId: this.ownerId,
      });
      this.hasActiveLease = false;
      return result;
    } catch (error) {
      this.logger.warn?.(`[sim] Could not release lease for ${this.matchId}: ${error.message}`);
      return { deletedCount: 0 };
    }
  }

  async advanceToNextCycle() {
    this.currentCycle += 1;
    this.currentInnings = 1;
    this.inningsStates.clear();

    const now = new Date();
    await Match.updateOne(
      { matchId: this.matchId },
      {
        $set: {
          cycle: this.currentCycle,
          currentInnings: 1,
          status: MATCH_STATUSES.LIVE,
          startTime: now,
        },
      }
    );

    this.match.cycle = this.currentCycle;
    this.match.currentInnings = 1;
    this.match.status = MATCH_STATUSES.LIVE;
    this.match.startTime = now;

    this.logger.log?.(
      `[sim] Match "${this.matchId}" rolled over to cycle ${this.currentCycle} (continuing at seq=${this.lastSeq + 1}).`
    );
  }

  async recoverState() {
    const match = await Match.findOne({ matchId: this.matchId });
    if (!match) {
      throw new Error(`Match "${this.matchId}" not found in database.`);
    }

    this.match = match;
    this.inningsStates.clear();
    this.currentCycle = match.cycle || 1;
    this.lastSeq = 0;

    // Fetch ALL historical deliveries so global `lastSeq` is preserved across all cycles.
    const existingBalls = await Ball.find({ matchId: this.matchId })
      .sort({ seq: 1 })
      .lean();

    if (existingBalls.length > 0) {
      const lastBall = existingBalls[existingBalls.length - 1];
      this.lastSeq = lastBall.seq;
      this.lastDeliveryAt = lastBall.createdAt
        ? new Date(lastBall.createdAt).toISOString()
        : this.lastDeliveryAt;
    }

    // Reconstruct active cycle state strictly from deliveries belonging to `this.currentCycle`.
    // Legacy balls missing `cycle` belong to cycle 1.
    const cycleBalls = existingBalls.filter(
      (ball) => (ball.cycle ?? 1) === this.currentCycle
    );

    for (const ball of cycleBalls) {
      const state = this.getOrCreateInningsState(ball.innings);
      applyDeliveryToInningsState(state, ball);
    }

    // Reconcile innings count & totals cleanly using the deterministic scoreCalculator
    const maxInnings = getMaxInnings(match.format);
    let activeInnings = match.currentInnings || 1;

    while (activeInnings <= maxInnings) {
      const inningsBalls = cycleBalls.filter((b) => b.innings === activeInnings);
      const calc = calculateInningsScore(inningsBalls);
      const state = this.getOrCreateInningsState(activeInnings);
      state.totalRuns = calc.totalRuns;
      state.wickets = calc.wickets;
      state.legalBalls = calc.legalBalls;

      if (this.isInningsComplete(activeInnings) && activeInnings < maxInnings) {
        activeInnings += 1;
      } else {
        break;
      }
    }

    this.currentInnings = activeInnings;

    // If a continuously looping match (like `demo`) was already completed when we booted,
    // roll cleanly into the next cycle while preserving all historical balls and `lastSeq`.
    const finalInningsComplete =
      this.currentInnings >= maxInnings && this.isInningsComplete(this.currentInnings);
    if (this.loopForever && (match.status === MATCH_STATUSES.COMPLETED || finalInningsComplete)) {
      await this.advanceToNextCycle();
    }

    this.stateLoaded = true;
  }

  buildNextDelivery() {
    const state = this.getOrCreateInningsState(this.currentInnings);
    const batter = getActiveBatter(state, state.strikerIdx);
    const bowler = getActiveBowler(state);
    const over = Math.floor(state.legalBalls / 6);
    const ballInOver = (state.legalBalls % 6) + 1;

    const outcome = pickWeighted(DELIVERY_WEIGHTS, this.rng).kind;
    let batterRuns = 0;
    let extras = 0;
    let extraType = EXTRA_TYPES.NONE;
    let isWicket = false;
    let wicketType = null;
    let dismissedBatter = null;
    let commentary = '';

    switch (outcome) {
      case 'dot':
        commentary = pickFrom(
          [
            `Good length from ${bowler}, solidly defended by ${batter}. No run.`,
            `${batter} taps it back to ${bowler}. Dot ball.`,
            `Tight line outside off, ${batter} lets it go through to the keeper.`,
          ],
          this.rng
        );
        break;
      case 'single':
        batterRuns = 1;
        commentary = `${batter} nudges ${bowler} into the gap for a quick single.`;
        break;
      case 'two':
        batterRuns = 2;
        commentary = `${batter} places it cleanly through mid-wicket and comes back for two.`;
        break;
      case 'three':
        batterRuns = 3;
        commentary = `Great running! ${batter} drives deep into the outfield for three runs.`;
        break;
      case 'four':
        batterRuns = 4;
        commentary = `FOUR! ${batter} finds the boundary off ${bowler} with crisp timing.`;
        break;
      case 'six':
        batterRuns = 6;
        commentary = `SIX! ${batter} launches ${bowler} high into the stands!`;
        break;
      case 'wide':
        extraType = EXTRA_TYPES.WIDE;
        extras = 1;
        commentary = `WIDE! ${bowler} drifts down the leg side. Extra run added, ball to be re-bowled.`;
        break;
      case 'no-ball': {
        extraType = EXTRA_TYPES.NO_BALL;
        extras = 1;
        const batPick = this.rng();
        batterRuns = batPick < 0.5 ? 0 : batPick < 0.8 ? 1 : 4;
        commentary =
          batterRuns === 4
            ? `NO BALL & FOUR! ${bowler} oversteps and ${batter} dispatches it to the rope!`
            : batterRuns === 1
              ? `NO BALL! ${bowler} oversteps, ${batter} takes a single off the free hit setup.`
              : `NO BALL! ${bowler} oversteps the popping crease. Free extra run.`;
        break;
      }
      case 'bye':
        extraType = EXTRA_TYPES.BYE;
        extras = this.rng() < 0.7 ? 1 : 2;
        commentary = `${extras} bye${extras > 1 ? 's' : ''}! Missed by ${batter} and past the keeper.`;
        break;
      case 'leg-bye':
        extraType = EXTRA_TYPES.LEG_BYE;
        extras = this.rng() < 0.7 ? 1 : 2;
        commentary = `${extras} leg-bye${extras > 1 ? 's' : ''}! Comes off the pad as they scamper across.`;
        break;
      case 'wicket': {
        const dismissal = pickWeighted(WICKET_OUTCOMES, this.rng);
        isWicket = true;
        wicketType = dismissal.wicketType;
        dismissedBatter = batter;
        commentary = dismissal.template(batter, bowler);
        break;
      }
      default:
        commentary = `${bowler} to ${batter}, no run.`;
        break;
    }

    return {
      matchId: this.matchId,
      cycle: this.currentCycle,
      innings: this.currentInnings,
      seq: this.lastSeq + 1,
      over,
      ballInOver,
      batter,
      bowler,
      runs: batterRuns + extras,
      batterRuns,
      extras,
      extraType,
      isWicket,
      wicketType,
      dismissedBatter,
      commentary,
    };
  }

  /**
   * Generates and persists a single delivery. Exposed for deterministic testing as well.
   * Returns `{ status: 'created' | 'completed' | 'skipped_lease', ball?, matchStatus? }`.
   */
  async tick() {
    if (this.inFlightTick) {
      return { status: 'skipped_busy' };
    }

    this.inFlightTick = this._executeTick();
    try {
      return await this.inFlightTick;
    } finally {
      this.inFlightTick = null;
    }
  }

  async _executeTick() {
    if (this.useLease) {
      if (this.leaseLost) {
        return { status: 'lease_lost' };
      }

      if (!this.hasActiveLease) {
        const acquired = await this.acquireLease();
        if (!acquired) {
          return { status: 'skipped_lease' };
        }
      } else {
        let renewed = false;
        try {
          renewed = await this.renewLease();
        } catch (error) {
          this.stopDueToLeaseFailure(error.message || 'renewal database error');
          return { status: 'lease_lost' };
        }

        if (!renewed) {
          this.stopDueToLeaseFailure('lease expired or is owned by another instance');
          return { status: 'lease_lost' };
        }
      }
    }

    if (this.stopRequested) {
      return { status: 'stopped' };
    }

    if (!this.stateLoaded) {
      await this.recoverState();
    }

    if (this.match.status === MATCH_STATUSES.COMPLETED) {
      if (this.loopForever) {
        await this.advanceToNextCycle();
      } else {
        return { status: 'completed', matchStatus: MATCH_STATUSES.COMPLETED };
      }
    }

    const maxInnings = getMaxInnings(this.match.format);

    // Check if the current innings already ended before generating another delivery
    if (this.isInningsComplete(this.currentInnings)) {
      if (this.currentInnings < maxInnings) {
        this.currentInnings += 1;
        await Match.updateOne(
          { matchId: this.matchId },
          { $set: { currentInnings: this.currentInnings, status: MATCH_STATUSES.LIVE } }
        );
        this.match.currentInnings = this.currentInnings;
        this.match.status = MATCH_STATUSES.LIVE;
      } else if (this.loopForever) {
        await this.advanceToNextCycle();
      } else {
        await Match.updateOne(
          { matchId: this.matchId },
          { $set: { status: MATCH_STATUSES.COMPLETED } }
        );
        this.match.status = MATCH_STATUSES.COMPLETED;
        return { status: 'completed', matchStatus: MATCH_STATUSES.COMPLETED };
      }
    }

    const deliveryPayload = this.buildNextDelivery();

    // Abort before opening the ball/gate transaction if a concurrent renewal failure
    // or stop request arrived while recovering state or transitioning innings/cycle.
    if (this.leaseLost) {
      return { status: 'lease_lost' };
    }
    if (this.stopRequested) {
      return { status: 'stopped' };
    }

    let savedBall;
    try {
      // Atomically persist the delivery AND lock the shared OverPredictionGate document
      // in a single MongoDB ACID transaction so prediction submission and ball persistence
      // are strictly serialized on `(matchId, cycle, innings, over)`.
      savedBall = await runWithGateTransaction(Ball, async (session) => {
        const [createdBall] = await Ball.create([deliveryPayload], { session });
        await lockOverGate({
          matchId: deliveryPayload.matchId,
          cycle: deliveryPayload.cycle,
          innings: deliveryPayload.innings,
          over: deliveryPayload.over,
          seq: createdBall.seq,
          session,
        });
        return createdBall;
      });
    } catch (error) {
      // Another writer inserted this seq concurrently — re-sync from MongoDB without corrupting state
      if (error.code === 11000 && !isGateDuplicateKeyError(error)) {
        this.logger.warn?.(
          `[sim] Sequence conflict on ${this.matchId} seq=${deliveryPayload.seq}. Re-syncing from MongoDB.`
        );
        await this.recoverState();
        return { status: 'resynced' };
      }
      this.logger.error?.(
        `[sim] Failed to persist delivery for ${this.matchId}: ${error.message}`
      );
      throw error;
    }

    // Advance in-memory sequence and state ONLY after successful MongoDB persistence
    this.lastSeq = savedBall.seq;
    this.lastDeliveryAt = savedBall.createdAt
      ? new Date(savedBall.createdAt).toISOString()
      : new Date().toISOString();
    const state = this.getOrCreateInningsState(this.currentInnings);
    applyDeliveryToInningsState(state, savedBall);

    // Broadcast non-blockingly AFTER successful DB persistence.
    if (this.onBallPersisted) {
      try {
        this.onBallPersisted(savedBall);
      } catch (error) {
        this.logger.warn?.(
          `[sim] onBallPersisted callback error for ${this.matchId} seq=${savedBall.seq}: ${error.message}`
        );
      }
    }

    // Immediately transition match state if this ball ended the innings or the match
    if (this.isInningsComplete(this.currentInnings)) {
      if (this.currentInnings < maxInnings) {
        this.currentInnings += 1;
        await Match.updateOne(
          { matchId: this.matchId },
          { $set: { currentInnings: this.currentInnings, status: MATCH_STATUSES.LIVE } }
        );
        this.match.currentInnings = this.currentInnings;
      } else if (this.loopForever) {
        await this.advanceToNextCycle();
      } else {
        await Match.updateOne(
          { matchId: this.matchId },
          { $set: { status: MATCH_STATUSES.COMPLETED } }
        );
        this.match.status = MATCH_STATUSES.COMPLETED;
      }
    } else if (this.match.status !== MATCH_STATUSES.LIVE) {
      await Match.updateOne(
        { matchId: this.matchId },
        { $set: { status: MATCH_STATUSES.LIVE, currentInnings: this.currentInnings } }
      );
      this.match.status = MATCH_STATUSES.LIVE;
    }

    return {
      status: 'created',
      ball: savedBall,
      matchStatus: this.match.status,
      currentInnings: this.currentInnings,
      currentCycle: this.currentCycle,
    };
  }

  scheduleNextTick() {
    if (this.stopRequested || !this.isRunning) return;

    this.timer = setTimeout(async () => {
      if (this.stopRequested || !this.isRunning) return;

      try {
        const result = await this.tick();
        if (result.status === 'completed') {
          this.logger.log?.(`[sim] Match "${this.matchId}" completed. Simulator stopped.`);
          this.isRunning = false;
          this.state = 'completed';
          if (this.renewalTimer) {
            clearTimeout(this.renewalTimer);
            this.renewalTimer = null;
          }
          await this.releaseLease();
          return;
        }
        if (
          result.status === 'lease_lost' ||
          result.status === 'skipped_lease' ||
          result.status === 'stopped'
        ) {
          this.isRunning = false;
          return;
        }
      } catch {
        // Error already logged; retry on next interval unless lease failure stopped the simulator
      }

      this.scheduleNextTick();
    }, this.intervalMs);

    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  async start() {
    if (this.isRunning) {
      return { started: false, reason: 'already_running' };
    }

    const hasLease = await this.acquireLease();
    if (!hasLease) {
      this.logger.warn?.(
        `[sim] Another server instance currently holds the lease for "${this.matchId}". Skipping start.`
      );
      return { started: false, reason: 'lease_held' };
    }

    try {
      await this.recoverState();
    } catch (error) {
      await this.releaseLease();
      throw error;
    }

    if (this.match.status === MATCH_STATUSES.COMPLETED) {
      this.logger.log?.(`[sim] Match "${this.matchId}" is already completed. Simulator idle.`);
      await this.releaseLease();
      return { started: false, reason: 'match_completed' };
    }

    this.explicitStopRequested = false;
    this.stopRequested = false;
    this.leaseLost = false;
    this.isRecovering = false;
    this.isRunning = true;
    this.recoveryAttempt = 0;
    this.state = 'running';
    this.lastError = null;
    this.logger.log?.(
      `[sim] Simulator started for "${this.matchId}" (cycle=${this.currentCycle}, lastSeq=${this.lastSeq}, innings=${this.currentInnings}, loopForever=${this.loopForever}, autoRecover=${this.autoRecover}, interval=${this.intervalMs}ms, leaseTtl=${this.leaseTtlMs}ms, renewEvery=${this.leaseRenewIntervalMs}ms)`
    );
    this.scheduleLeaseRenewal();
    this.scheduleNextTick();
    return { started: true };
  }

  async stop() {
    this.explicitStopRequested = true;
    this.stopRequested = true;
    this.isRunning = false;
    this.isRecovering = false;
    this.state = 'stopped';

    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    if (this.renewalTimer) {
      clearTimeout(this.renewalTimer);
      this.renewalTimer = null;
    }

    if (this.recoveryTimer) {
      clearTimeout(this.recoveryTimer);
      this.recoveryTimer = null;
    }

    if (this.inFlightRecovery) {
      await this.inFlightRecovery.catch(() => {});
    }

    if (this.inFlightRenewal) {
      await this.inFlightRenewal.catch(() => {});
    }

    if (this.inFlightTick) {
      await this.inFlightTick.catch(() => {});
    }

    // Never call release if ownership was already lost (ownerId filter also protects DB).
    if (!this.leaseLost && this.hasActiveLease) {
      await this.releaseLease();
    }
    this.logger.log?.(`[sim] Simulator stopped for "${this.matchId}".`);
  }
}

let demoSimulator = null;

export const getDemoSimulatorStatus = () => {
  if (!demoSimulator) {
    return {
      matchId: DEMO_MATCH_ID,
      state: 'idle',
      isRunning: false,
      isRecovering: false,
      hasActiveLease: false,
      leaseLost: false,
      recoveryAttempt: 0,
      lastSeq: 0,
      cycle: 1,
      currentInnings: 1,
      lastDeliveryAt: null,
      msSinceLastDelivery: null,
      lastLeaseRenewedAt: null,
      lastLeaseLostAt: null,
      lastRecoveryAt: null,
      lastError: null,
      isStalled: false,
      stallThresholdMs: SIMULATOR_STALL_THRESHOLD_MS,
    };
  }
  return demoSimulator.getStatus();
};

export const startDemoSimulator = async ({
  intervalMs = DEFAULT_INTERVAL_MS,
  onBallPersisted = null,
} = {}) => {
  if (!demoSimulator) {
    demoSimulator = new MatchSimulator({
      matchId: DEMO_MATCH_ID,
      intervalMs,
      useLease: true,
      loopForever: true,
      autoRecover: true,
      onBallPersisted,
    });
  } else {
    demoSimulator.loopForever = true;
    demoSimulator.autoRecover = true;
    if (typeof onBallPersisted === 'function') {
      demoSimulator.onBallPersisted = onBallPersisted;
    }
  }
  return demoSimulator.start();
};

export const stopDemoSimulator = async () => {
  if (demoSimulator) {
    await demoSimulator.stop();
  }
};
