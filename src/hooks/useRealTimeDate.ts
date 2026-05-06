import { useState, useEffect } from 'react';
import { startOfDay, format } from 'date-fns';

export function useRealTimeDate() {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    // Check every minute to see if the day has changed
    const timer = setInterval(() => {
      const current = new Date();
      if (format(current, 'yyyy-MM-dd') !== format(now, 'yyyy-MM-dd')) {
        setNow(current);
      }
    }, 60000);

    return () => clearInterval(timer);
  }, [now]);

  return {
    date: now,
    todayStr: format(now, 'yyyy-MM-dd'),
    startOfToday: startOfDay(now).toISOString()
  };
}
