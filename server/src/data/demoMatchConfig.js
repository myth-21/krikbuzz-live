import { DEMO_MATCH_ID, MATCH_FORMATS, MATCH_STATUSES } from '../utils/constants.js';

export const DEMO_MATCH_DEFINITION = Object.freeze({
  matchId: DEMO_MATCH_ID,
  title: 'India vs Australia — Live Demo T20',
  format: MATCH_FORMATS.T20,
  status: MATCH_STATUSES.LIVE,
  teamA: Object.freeze({
    name: 'India',
    shortCode: 'IND',
  }),
  teamB: Object.freeze({
    name: 'Australia',
    shortCode: 'AUS',
  }),
  venue: 'Wankhede Stadium, Mumbai',
  currentInnings: 1,
});

export const TEAM_ROSTERS = Object.freeze({
  IND: Object.freeze({
    batters: Object.freeze([
      'Rohit Sharma',
      'Shubman Gill',
      'Virat Kohli',
      'Suryakumar Yadav',
      'KL Rahul',
      'Hardik Pandya',
      'Ravindra Jadeja',
      'Axar Patel',
      'Kuldeep Yadav',
      'Jasprit Bumrah',
      'Mohammed Siraj',
    ]),
    bowlers: Object.freeze([
      'Jasprit Bumrah',
      'Mohammed Siraj',
      'Hardik Pandya',
      'Ravindra Jadeja',
      'Kuldeep Yadav',
    ]),
  }),
  AUS: Object.freeze({
    batters: Object.freeze([
      'Travis Head',
      'Mitchell Marsh',
      'Steve Smith',
      'Glenn Maxwell',
      'Marcus Stoinis',
      'Josh Inglis',
      'Tim David',
      'Pat Cummins',
      'Mitchell Starc',
      'Adam Zampa',
      'Josh Hazlewood',
    ]),
    bowlers: Object.freeze([
      'Mitchell Starc',
      'Josh Hazlewood',
      'Pat Cummins',
      'Adam Zampa',
      'Glenn Maxwell',
    ]),
  }),
});

export const getTeamRoster = (shortCode) => {
  const key = typeof shortCode === 'string' ? shortCode.trim().toUpperCase() : '';
  if (TEAM_ROSTERS[key]) return TEAM_ROSTERS[key];

  return {
    batters: Array.from({ length: 11 }, (_, i) => `${key || 'Team'} Batter ${i + 1}`),
    bowlers: Array.from({ length: 5 }, (_, i) => `${key || 'Team'} Bowler ${i + 1}`),
  };
};
