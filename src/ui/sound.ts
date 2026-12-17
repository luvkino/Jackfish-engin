export type GameSound = 'move' | 'capture' | 'deal' | 'victory';

let audioContext: AudioContext | undefined;

/** Small synthesized cues: no external audio files or network dependencies. */
export function playGameSound(kind: GameSound, enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  const AudioContextConstructor = window.AudioContext;
  if (!AudioContextConstructor) return;
  try {
    audioContext ??= new AudioContextConstructor();
    if (audioContext.state === 'suspended') void audioContext.resume();
    const patterns: Record<GameSound, number[]> = {
      move: [520], capture: [330, 196], deal: [440, 554, 659], victory: [523, 659, 784, 1046],
    };
    const now = audioContext.currentTime;
    patterns[kind].forEach((frequency, index) => {
      const oscillator = audioContext!.createOscillator();
      const gain = audioContext!.createGain();
      const start = now + index * 0.075;
      oscillator.type = 'square';
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.045, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
      oscillator.connect(gain);
      gain.connect(audioContext!.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.1);
    });
  } catch {
    // Audio is optional; a blocked or unavailable audio device must never block a move.
  }
}
