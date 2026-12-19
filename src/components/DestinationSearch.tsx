import { useCallback, useState, type FormEvent } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';

export interface SelectedDestination {
  label: string;
  address: string;
  location: google.maps.LatLngLiteral;
}

interface DestinationSearchProps {
  biasLat?: number | null;
  biasLng?: number | null;
  activeDestination: SelectedDestination | null;
  onSelect: (destination: SelectedDestination) => void;
  onClear: () => void;
  placeholder?: string;
}

export function DestinationSearch({
  biasLat,
  biasLng,
  activeDestination,
  onSelect,
  onClear,
  placeholder = 'Search any city, road, or place worldwide...',
}: DestinationSearchProps) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [selecting, setSelecting] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const { suggestions, isLoading, error, retry, resetSession } = useAutocompleteSuggestions(
    query,
    biasLat,
    biasLng
  );

  const handleInput = useCallback((event: FormEvent<HTMLInputElement>) => {
    setDetailError(null);
    setQuery(event.currentTarget.value);
  }, []);

  const handlePick = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      setSelecting(true);
      setDetailError(null);
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
        });
        const loc = place.location;
        if (!loc) {
          setDetailError('No coordinates available for that location.');
          setSelecting(false);
          return;
        }
        const label =
          place.displayName || suggestion.placePrediction.mainText?.text || 'Destination';
        const address =
          place.formattedAddress || suggestion.placePrediction.text?.text || label;

        onSelect({
          label,
          address,
          location: { lat: loc.lat(), lng: loc.lng() },
        });
        setQuery('');
        resetSession();
      } catch (err) {
        const msg = String(err ?? '');
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('429')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Place fetchFields failed:', err);
        setDetailError('Unable to load destination details. Try another search.');
      } finally {
        setSelecting(false);
      }
    },
    [placesLib, onSelect, resetSession]
  );

  return (
    <div className="relative w-full">
      <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#070B14]/95 px-3 min-h-[44px] focus-within:border-amber-400/70 transition-colors">
        <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
        <input
          type="text"
          value={query}
          onInput={handleInput}
          placeholder={activeDestination ? activeDestination.label : placeholder}
          aria-label="Search destination"
          className="w-full bg-transparent text-sm text-white placeholder:text-slate-400 outline-none py-2.5"
        />
        {(isLoading || selecting) && (
          <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" aria-hidden="true" />
        )}
        {(query || activeDestination) && !isLoading && !selecting && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDetailError(null);
              resetSession();
              if (activeDestination) onClear();
            }}
            aria-label="Clear destination"
            className="p-1.5 text-slate-400 hover:text-white rounded-md transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-amber-400/30 bg-amber-950/70 px-3 py-2 text-xs text-amber-200"
        >
          <span>Search unavailable right now.</span>
          <button
            type="button"
            onClick={retry}
            className="font-semibold underline hover:text-white whitespace-nowrap shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {detailError && (
        <p className="mt-1.5 text-xs text-amber-300" role="alert">
          {detailError}
        </p>
      )}

      {suggestions.length > 0 && (
        <ul
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-xl border border-white/15 bg-[#0B1220] shadow-2xl overflow-hidden max-h-64 overflow-y-auto divide-y divide-white/10"
          role="listbox"
        >
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => {
                    void handlePick(suggestion);
                  }}
                  className="w-full px-3.5 py-3 text-left hover:bg-white/10 transition-colors flex items-start gap-2.5 min-h-[48px]"
                >
                  <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-white truncate">
                      {pred.mainText?.text || pred.text.text}
                    </span>
                    {pred.secondaryText?.text && (
                      <span className="block text-xs text-slate-400 truncate">
                        {pred.secondaryText.text}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
