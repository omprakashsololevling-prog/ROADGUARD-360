import { useEffect, useState } from 'react';
import { LandingPage, type PrototypeDeviceMode } from './components/LandingPage';
import { PrototypeView } from './components/PrototypeView';

export default function App() {
  const [view, setView] = useState<'landing' | 'prototype'>('landing');
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [deviceMode, setDeviceMode] = useState<PrototypeDeviceMode>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return 'mobile';
    }
    return 'car';
  });

  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const handleLaunchPrototype = (mode: PrototypeDeviceMode) => {
    setDeviceMode(mode);
    setView('prototype');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  return (
    <>
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {view === 'prototype' ? (
        <PrototypeView
          initialMode={deviceMode}
          onExit={() => {
            setView('landing');
            window.scrollTo({ top: 0, behavior: 'instant' });
          }}
        />
      ) : (
        <LandingPage onLaunchPrototype={handleLaunchPrototype} />
      )}
    </>
  );
}
