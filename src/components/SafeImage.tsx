import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function SafeImage({ src, alt, className = '', fallbackTitle }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0F172A] via-[#0E1525] to-[#172033] text-slate-300 p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <ShieldAlert className="w-8 h-8 text-amber-400/80 mb-2" aria-hidden="true" />
        <span className="text-sm font-medium text-slate-200">{fallbackTitle ?? alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
