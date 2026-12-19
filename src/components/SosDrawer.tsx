import { useState } from 'react';
import {
  Check,
  Copy,
  MessageSquare,
  Phone,
  Share2,
  ShieldAlert,
  Volume2,
  X,
} from 'lucide-react';
import { speakWarning, type VoiceLanguage } from '../lib/voiceAlert';
import type { GpsReading } from '../types/maps';

export interface EmergencyContact {
  name: string;
  phone: string;
}

interface SosDrawerProps {
  open: boolean;
  onClose: () => void;
  reading: GpsReading | null;
  vehicleLabel: string;
  voiceLang: VoiceLanguage;
  contact: EmergencyContact;
  onSaveContact: (next: EmergencyContact) => void;
}

export function SosDrawer({
  open,
  onClose,
  reading,
  vehicleLabel,
  voiceLang,
  contact,
  onSaveContact,
}: SosDrawerProps) {
  const [nameInput, setNameInput] = useState(contact.name);
  const [phoneInput, setPhoneInput] = useState(contact.phone);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!open) return null;

  const mapsLink = reading
    ? `https://www.google.com/maps/search/?api=1&query=${reading.lat},${reading.lng}`
    : null;

  const messageText = reading
    ? voiceLang === 'ta'
      ? `அவசர உதவி தேவை (ROADGUARD 360). வாகனம்: ${vehicleLabel}. எனது நேரடி இடம்: ${mapsLink}`
      : `SOS Emergency Alert (ROADGUARD 360). Vehicle: ${vehicleLabel}. My live location: ${mapsLink}`
    : voiceLang === 'ta'
    ? `அவசர உதவி தேவை (ROADGUARD 360). வாகனம்: ${vehicleLabel}. GPS இடம் இன்னும் இணைக்கப்படவில்லை.`
    : `SOS Emergency Alert (ROADGUARD 360). Vehicle: ${vehicleLabel}. GPS lock not yet acquired.`;

  const cleanPhone = phoneInput.replace(/[^\d+]/g, '');
  const smsHref = cleanPhone
    ? `sms:${cleanPhone}?body=${encodeURIComponent(messageText)}`
    : `sms:?body=${encodeURIComponent(messageText)}`;
  const waHref = cleanPhone
    ? `https://wa.me/${cleanPhone.replace(/\+/g, '')}?text=${encodeURIComponent(messageText)}`
    : `https://wa.me/?text=${encodeURIComponent(messageText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSaveContact = () => {
    onSaveContact({ name: nameInput.trim(), phone: phoneInput.trim() });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleSoundSiren = () => {
    const phrase =
      voiceLang === 'ta'
        ? 'அவசர நிலை எச்சரிக்கை. உங்கள் நேரடி இடம் பகிரத் தயாராக உள்ளது.'
        : 'Emergency SOS activated. Your live GPS link is ready to share and call 112.';
    speakWarning(phrase, 'critical', { force: true, chime: true, lang: voiceLang });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#070B14]/85 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Emergency SOS"
    >
      <div className="w-full max-w-md rounded-2xl border border-red-500/50 bg-[#0E1525] text-white shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 bg-red-950/80 border-b border-red-500/35">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-300 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-white">
                {voiceLang === 'ta' ? 'அவசர SOS உதவி' : 'Emergency SOS'}
              </h2>
              <p className="text-[11px] text-red-200/90 tabular-nums">
                {reading
                  ? `${reading.lat.toFixed(5)}, ${reading.lng.toFixed(5)}`
                  : voiceLang === 'ta'
                  ? 'GPS இடம் இன்னும் கிடைக்கவில்லை'
                  : 'Waiting for GPS lock'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close SOS panel"
            className="p-2 rounded-lg text-red-100 hover:bg-white/10 min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Primary Direct Emergency Actions */}
          <div className="grid grid-cols-1 gap-2.5">
            <a
              href="tel:112"
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-sm min-h-[50px]"
            >
              <Phone className="w-4 h-4" aria-hidden="true" />
              {voiceLang === 'ta' ? '112 அவசர எண்ணிற்கு அழைக்க' : 'Call 112 (India Emergency)'}
            </a>

            {cleanPhone && (
              <a
                href={`tel:${cleanPhone}`}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#070B14] font-semibold text-sm min-h-[46px]"
              >
                <Phone className="w-4 h-4" aria-hidden="true" />
                {voiceLang === 'ta'
                  ? `${nameInput || 'நம்பிக்கைக்குரிய நபர்'} அழைக்க`
                  : `Call ${nameInput || 'Trusted Contact'}`}
              </a>
            )}
          </div>

          {/* Share Live Location Row */}
          <div className="grid grid-cols-3 gap-2">
            <a
              href={smsHref}
              className="flex flex-col items-center justify-center gap-1 py-3 px-2 rounded-xl border border-white/15 bg-[#070B14] hover:bg-white/10 text-xs font-medium text-slate-100 min-h-[60px]"
            >
              <MessageSquare className="w-4 h-4 text-sky-300" aria-hidden="true" />
              <span>SMS</span>
            </a>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center justify-center gap-1 py-3 px-2 rounded-xl border border-white/15 bg-[#070B14] hover:bg-white/10 text-xs font-medium text-slate-100 min-h-[60px]"
            >
              <Share2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
              <span>WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={handleCopy}
              className="flex flex-col items-center justify-center gap-1 py-3 px-2 rounded-xl border border-white/15 bg-[#070B14] hover:bg-white/10 text-xs font-medium text-slate-100 min-h-[60px]"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-300" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4 text-amber-300" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleSoundSiren}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-red-400/40 bg-red-950/50 hover:bg-red-900/50 text-red-100 text-xs font-semibold min-h-[42px]"
          >
            <Volume2 className="w-4 h-4" aria-hidden="true" />
            {voiceLang === 'ta' ? 'அவசர ஒலி எச்சரிக்கை இயக்கு' : 'Play Audible SOS Alert'}
          </button>

          {/* Local Trusted Contact Form (saved only on this device) */}
          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <p className="text-xs font-medium text-slate-300">
              {voiceLang === 'ta'
                ? 'நம்பிக்கைக்குரிய தொடர்பு (இந்த போனில் மட்டும் சேமிக்கப்படும்)'
                : 'Trusted Contact (saved locally on this device)'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Contact name"
                className="rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-amber-400/70 min-h-[40px]"
              />
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+91 phone number"
                className="rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-amber-400/70 min-h-[40px]"
              />
            </div>
            <button
              type="button"
              onClick={handleSaveContact}
              className="w-full py-2.5 text-xs font-semibold rounded-lg border border-white/15 bg-white/10 hover:bg-white/15 text-white min-h-[40px]"
            >
              {savedNotice ? 'Contact Saved Locally' : 'Save Trusted Contact'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
