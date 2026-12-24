import { useEffect, useState } from 'react';

/** Sisa waktu (ms) menuju `deadlineIso`, diperbarui tiap detik. 0 berarti sudah lewat. */
export function useCountdown(deadlineIso: string | null | undefined): number {
  const deadline = deadlineIso ? new Date(deadlineIso).getTime() : NaN;
  const compute = () => (Number.isFinite(deadline) ? Math.max(0, deadline - Date.now()) : 0);
  const [remaining, setRemaining] = useState(compute);

  useEffect(() => {
    setRemaining(compute());
    if (!Number.isFinite(deadline)) return;
    const timer = window.setInterval(() => {
      const next = Math.max(0, deadline - Date.now());
      setRemaining(next);
      if (next <= 0) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadline]);

  return remaining;
}
