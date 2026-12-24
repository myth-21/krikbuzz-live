import { useCallback, useEffect, useState } from 'react';
import { fetchHealthStatus } from '../services/healthService.js';

export const useHealthCheck = () => {
  const [status, setStatus] = useState('checking');
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState(null);

  const recheck = useCallback(async () => {
    setStatus('checking');
    setError(null);

    try {
      const data = await fetchHealthStatus();
      if (data?.status === 'ok') {
        setPayload(data);
        setStatus('online');
      } else {
        setPayload(data);
        setStatus('offline');
        setError('Unexpected response format from /api/health.');
      }
    } catch (err) {
      setPayload(null);
      setStatus('offline');
      setError(err.message || 'Backend API is unreachable.');
    }
  }, []);

  useEffect(() => {
    recheck();
  }, [recheck]);

  return { status, payload, error, recheck };
};
