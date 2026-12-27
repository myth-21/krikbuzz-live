import { Match } from '../models/Match.js';
import { DEMO_MATCH_DEFINITION } from '../data/demoMatchConfig.js';
import { DEMO_MATCH_ID } from '../utils/constants.js';

/**
 * Ensures the `demo` match exists in MongoDB without creating duplicates
 * or overwriting existing status/innings/deliveries on server restarts.
 */
export const ensureDemoMatch = async () => {
  const existing = await Match.findOne({ matchId: DEMO_MATCH_ID });
  if (existing) {
    return { match: existing, created: false };
  }

  const match = await Match.findOneAndUpdate(
    { matchId: DEMO_MATCH_ID },
    {
      $setOnInsert: {
        ...DEMO_MATCH_DEFINITION,
        startTime: new Date(),
      },
    },
    {
      upsert: true,
      returnDocument: 'after',
      setDefaultsOnInsert: true,
      runValidators: true,
    }
  );

  return { match, created: true };
};
