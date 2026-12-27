import api from './api.js';

export const fetchCurrentPrediction = async (matchId) => {
  const { data } = await api.get(
    `/matches/${encodeURIComponent(matchId)}/predictions/current`
  );
  return data;
};

export const fetchMyPredictions = async (matchId) => {
  const { data } = await api.get(
    `/matches/${encodeURIComponent(matchId)}/predictions/me`
  );
  return data;
};

export const submitMatchPrediction = async (matchId, { innings, over, bucket }) => {
  const { data } = await api.post(
    `/matches/${encodeURIComponent(matchId)}/predictions`,
    { innings, over, bucket }
  );
  return data;
};

export const fetchMatchLeaderboard = async (matchId) => {
  const { data } = await api.get(
    `/matches/${encodeURIComponent(matchId)}/leaderboard`
  );
  return data;
};
