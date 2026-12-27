import { getDemoSimulatorStatus } from '../services/matchSimulator.js';

export const getHealth = (req, res) => {
  res.status(200).json({
    status: 'ok',
  });
};

export const getSimulatorHealth = (req, res) => {
  const simulator = getDemoSimulatorStatus();
  res.status(200).json({
    status: simulator.isStalled ? 'stalled' : 'ok',
    simulator,
  });
};
