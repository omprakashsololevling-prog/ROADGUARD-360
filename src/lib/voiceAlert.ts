export type VoiceLanguage = 'en' | 'ta';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {
      // Ignore autoplay blocks until next user gesture
    });
  }
  return audioCtx;
}

export function playAlertChime(level: 'caution' | 'critical'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const tones =
    level === 'critical'
      ? [
          { freq: 880, start: 0, dur: 0.11 },
          { freq: 1174, start: 0.13, dur: 0.11 },
          { freq: 880, start: 0.26, dur: 0.16 },
        ]
      : [
          { freq: 622, start: 0, dur: 0.14 },
          { freq: 784, start: 0.17, dur: 0.18 },
        ];

  tones.forEach(({ freq, start, dur }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = level === 'critical' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(0.001, now + start);
    gain.gain.exponentialRampToValueAtTime(level === 'critical' ? 0.16 : 0.09, now + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + dur + 0.02);
  });
}

let lastSpokenAt = 0;

export function speakWarning(
  text: string,
  level: 'caution' | 'critical' = 'caution',
  options?: { force?: boolean; chime?: boolean; lang?: VoiceLanguage }
): boolean {
  const now = Date.now();
  if (!options?.force && now - lastSpokenAt < 5500) {
    return false;
  }
  lastSpokenAt = now;

  if (options?.chime !== false) {
    playAlertChime(level);
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  const targetLang = options?.lang === 'ta' ? 'ta-IN' : 'en-IN';

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = level === 'critical' ? 1.05 : 0.98;
    utterance.pitch = level === 'critical' ? 1.04 : 0.98;
    utterance.volume = 1;
    utterance.lang = targetLang;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      options?.lang === 'ta'
        ? voices.find((v) => /^ta/i.test(v.lang)) ||
          voices.find((v) => /en-IN/i.test(v.lang)) ||
          voices[0]
        : voices.find((v) => /en-IN/i.test(v.lang)) ||
          voices.find((v) => /en-GB|en-US/i.test(v.lang)) ||
          voices[0];
    if (preferred) {
      utterance.voice = preferred;
    }
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore errors
  }
}
