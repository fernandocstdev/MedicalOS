'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const EVERY = 2 * 60 * 1000;

/** Mantiene el inicio al día mientras está a la vista: cada dos minutos y al volver a la pestaña. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < EVERY) return;
      last = Date.now();
      router.refresh();
    };
    const timer = setInterval(refresh, EVERY / 4);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [router]);
  return null;
}
