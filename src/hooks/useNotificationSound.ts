import { useEffect, useRef } from "react";

/**
 * Plays a notification sound when the count increases.
 * Uses the Web Audio API to generate a pleasant chime.
 */
export const useNotificationSound = (count: number | undefined) => {
  const prevCountRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    // Skip on first render (initial load)
    if (prevCountRef.current === undefined) {
      prevCountRef.current = count ?? 0;
      return;
    }

    const currentCount = count ?? 0;
    const prevCount = prevCountRef.current;

    if (currentCount > prevCount) {
      playNotificationChime();
    }

    prevCountRef.current = currentCount;
  }, [count]);
};

function playNotificationChime() {
  try {
    const ctx = new AudioContext();
    const now = ctx.currentTime;

    // First tone
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(587.33, now); // D5
    gain1.gain.setValueAtTime(0.3, now);
    gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
    osc1.connect(gain1).connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.3);

    // Second tone (higher)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(880, now + 0.15); // A5
    gain2.gain.setValueAtTime(0.01, now);
    gain2.gain.setValueAtTime(0.3, now + 0.15);
    gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
    osc2.connect(gain2).connect(ctx.destination);
    osc2.start(now + 0.15);
    osc2.stop(now + 0.5);

    // Cleanup
    setTimeout(() => ctx.close(), 1000);
  } catch (e) {
    // Audio may be blocked by browser autoplay policy — fail silently
    console.warn("Could not play notification sound:", e);
  }
}
