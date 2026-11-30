import { useCallback, useEffect, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiIsLoaded,
  useApiLoadingStatus,
  useMapsLibrary,
  APILoadingStatus,
} from '@vis.gl/react-google-maps';
import { Compass, ExternalLink, MapPin, Navigation } from 'lucide-react';

const SCHOOL_NAME = 'MAS Uswatun Hasanah';
const SCHOOL_ADDRESS =
  'Jl. Jayamekar No. 83, Jayamekar, Padalarang, Kabupaten Bandung Barat 40553';

interface ResolvedLocation {
  name: string;
  address: string;
  position: { lat: number; lng: number };
}

function CampusPlaceResolver({
  initialCoords,
  onResolved,
  onFailed,
}: {
  initialCoords: { lat: number; lng: number; formattedAddress?: string } | null;
  onResolved: (loc: ResolvedLocation) => void;
  onFailed: () => void;
}) {
  const placesLib = useMapsLibrary('places');

  useEffect(() => {
    if (initialCoords) {
      onResolved({
        name: SCHOOL_NAME,
        address: initialCoords.formattedAddress || SCHOOL_ADDRESS,
        position: { lat: initialCoords.lat, lng: initialCoords.lng },
      });
      return;
    }
    if (!placesLib || !placesLib.Place) return;

    let cancelled = false;
    (async () => {
      const queries = [
        `${SCHOOL_NAME}, ${SCHOOL_ADDRESS}`,
        SCHOOL_ADDRESS,
        'Jayamekar, Padalarang, Kabupaten Bandung Barat',
      ];
      for (const textQuery of queries) {
        try {
          const { places } = await placesLib.Place.searchByText({
            textQuery,
            fields: ['displayName', 'formattedAddress', 'location'],
            language: 'id',
            region: 'ID',
          });
          const first = places?.[0];
          if (!cancelled && first?.location) {
            onResolved({
              name: SCHOOL_NAME,
              address: first.formattedAddress || SCHOOL_ADDRESS,
              position: {
                lat: first.location.lat(),
                lng: first.location.lng(),
              },
            });
            return;
          }
        } catch {
          // Try next query
        }
      }
      if (!cancelled) {
        onFailed();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialCoords, placesLib, onResolved, onFailed]);

  return null;
}

function SchoolMarkerWithInfo({ location }: { location: ResolvedLocation }) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(true);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={location.position}
        title={location.name}
        onClick={() => setOpen(true)}
      >
        <Pin background="#15803D" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={1.2} />
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} maxWidth={270} onCloseClick={() => setOpen(false)}>
          <div className="p-1 text-slate-900">
            <p className="text-[11px] font-semibold text-emerald-700">Lokasi Resmi Madrasah</p>
            <h4 className="mt-0.5 text-sm font-semibold text-slate-900">{location.name}</h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{location.address}</p>
            <p className="mt-1.5 text-[11px] text-slate-500">Senin – Sabtu, 06:30 – 15:30 WIB</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function MapStatusOverlay({
  hasCoords,
  lookupFailed,
  directionsHref,
}: {
  hasCoords: boolean;
  lookupFailed: boolean;
  directionsHref: string;
}) {
  const isLoaded = useApiIsLoaded();
  const status = useApiLoadingStatus();

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE || lookupFailed) {
    return (
      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-100/95 p-6 text-center dark:bg-slate-900/95">
        <MapPin className="h-7 w-7 text-amber-600" />
        <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          {SCHOOL_NAME}
        </p>
        <p className="mt-1 max-w-md text-xs text-slate-600 dark:text-slate-400">
          {SCHOOL_ADDRESS}
        </p>
        <a
          href={directionsHref}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
        >
          <Navigation className="h-3.5 w-3.5" />
          <span>Buka di Google Maps</span>
        </a>
      </div>
    );
  }

  if (!isLoaded || !hasCoords) {
    return (
      <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-100/80 text-xs font-medium text-slate-600 dark:bg-slate-900/80 dark:text-slate-300">
        Memuat peta lokasi MAS Uswatun Hasanah...
      </div>
    );
  }

  return null;
}

export function SchoolMap({
  apiKey,
  schoolCoords,
}: {
  apiKey: string;
  schoolCoords: { lat: number; lng: number; formattedAddress?: string } | null;
}) {
  const [resolved, setResolved] = useState<ResolvedLocation | null>(
    schoolCoords
      ? {
          name: SCHOOL_NAME,
          address: schoolCoords.formattedAddress || SCHOOL_ADDRESS,
          position: { lat: schoolCoords.lat, lng: schoolCoords.lng },
        }
      : null
  );
  const [lookupFailed, setLookupFailed] = useState(false);
  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [zoom, setZoom] = useState(16);

  const handleResolved = useCallback((loc: ResolvedLocation) => {
    setLookupFailed(false);
    setResolved(loc);
  }, []);

  const handleFailed = useCallback(() => {
    setLookupFailed(true);
  }, []);

  const directionsHref = resolved
    ? `https://www.google.com/maps/dir/?api=1&destination=${resolved.position.lat},${resolved.position.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${SCHOOL_NAME}, ${SCHOOL_ADDRESS}`
      )}`;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-8">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Compass className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              <span>Peta Lokasi MAS Uswatun Hasanah</span>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setMapType('roadmap')}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  mapType === 'roadmap'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                Peta Jalan
              </button>
              <button
                type="button"
                onClick={() => setMapType('hybrid')}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  mapType === 'hybrid'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                Satelit
              </button>
            </div>
          </div>

          <div className="relative h-[380px] w-full sm:h-[440px]">
            {apiKey ? (
              <APIProvider apiKey={apiKey} libraries={['marker', 'places']} language="id" region="ID">
                <CampusPlaceResolver
                  initialCoords={schoolCoords}
                  onResolved={handleResolved}
                  onFailed={handleFailed}
                />
                <MapStatusOverlay
                  hasCoords={Boolean(resolved)}
                  lookupFailed={lookupFailed}
                  directionsHref={directionsHref}
                />
                {resolved && (
                  <GoogleMap
                    mapId="DEMO_MAP_ID"
                    center={resolved.position}
                    zoom={zoom}
                    mapTypeId={mapType}
                    gestureHandling="greedy"
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                    onCameraChanged={(ev) => {
                      setZoom(ev.detail.zoom);
                    }}
                    style={{ width: '100%', height: '100%' }}
                  >
                    <SchoolMarkerWithInfo location={resolved} />
                  </GoogleMap>
                )}
              </APIProvider>
            ) : (
              <div className="flex h-full flex-col items-center justify-center bg-slate-100 p-6 text-center dark:bg-slate-900">
                <MapPin className="h-8 w-8 text-emerald-700 dark:text-emerald-400" />
                <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {SCHOOL_NAME}
                </p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {SCHOOL_ADDRESS}
                </p>
                <a
                  href={directionsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  <span>Buka di Google Maps</span>
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col justify-between gap-4 lg:col-span-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Informasi Lokasi Madrasah
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {SCHOOL_ADDRESS}
          </p>

          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="py-3">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Gedung Utama & Ruang Kelas
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Ruang belajar, Kantor Kepala Madrasah, & Layanan PPDB
              </p>
            </div>
            <div className="py-3">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Perpustakaan & Laboratorium
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Koleksi cetak/e-book, Lab Komputer, & Lab Sains
              </p>
            </div>
            <div className="py-3">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Masjid & Layanan Bimbingan Konseling
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Pembinaan keagamaan, BK karir & ruang konsultasi privat
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Navigasi Rute</p>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{SCHOOL_NAME}</p>
          {resolved && (
            <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {resolved.position.lat.toFixed(5)}, {resolved.position.lng.toFixed(5)}
            </p>
          )}
          <a
            href={directionsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-emerald-700 dark:hover:bg-emerald-800"
          >
            <Navigation className="h-3.5 w-3.5" />
            <span>Petunjuk Arah Google Maps</span>
            <ExternalLink className="h-3.5 w-3.5 opacity-75" />
          </a>
        </div>
      </div>
    </div>
  );
}
