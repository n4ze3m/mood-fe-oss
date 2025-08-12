import {
  MapContainer,
  TileLayer,
  Marker,
  useMapEvents,
  Popup,
  CircleMarker,
} from "react-leaflet";
import L from "leaflet";
import { useEffect, useRef, useState, useCallback } from "react";
import Picker from "@emoji-mart/react";
import data from "@emoji-mart/data";

const emojiIcon = (emoji: string) =>
  L.divIcon({
    html: `<div style="font-size:22px">${emoji}</div>`,
    className: "",
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });

const ClickHandler = (props: {
  onClick: (lat: number, lng: number, containerPoint?: L.Point) => void;
}) => {
  useMapEvents({
    click(e) {
      props.onClick(e.latlng.lat, e.latlng.lng, e.containerPoint);
    },
  });
  return null;
};

type MoodPin = {
  id: string;
  lat: number;
  lng: number;
  emoji: string;
  timestamp: Date;
};

const useIsMobile = () => {
  const [isMobile, setIsMobile] = useState<boolean>(
    typeof window !== "undefined" ? window.innerWidth <= 768 : false
  );
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return isMobile;
};

const neo = {
  // Neo-brutalism palette
  colors: {
    bg: "#ffffff",
    text: "#111111",
    primary: "#00E5FF", // Accent cyan
    primaryText: "#111111",
    danger: "#FF4D4F",
    badge: "#FFEB3B", // Punchy yellow
    border: "#111111",
    shadow: "#111111",
  },
  card: {
    backgroundColor: "#ffffff",
    border: "3px solid #111111",
    boxShadow: "6px 6px 0 #111111",
    borderRadius: 12,
  } as React.CSSProperties,
  button: {
    backgroundColor: "#00E5FF",
    color: "#111111",
    border: "3px solid #111111",
    boxShadow: "6px 6px 0 #111111",
    borderRadius: 14,
    fontWeight: 800,
    cursor: "pointer",
    transform: "translateZ(0)",
    transition: "transform 0.08s ease",
  } as React.CSSProperties,
  pill: {
    backgroundColor: "#FFEB3B",
    color: "#111111",
    border: "3px solid #111111",
    boxShadow: "6px 6px 0 #111111",
    borderRadius: 999,
    fontWeight: 800,
  } as React.CSSProperties,
};

export const MapView = () => {
  const [moods, setMoods] = useState<MoodPin[]>([]);
  const [selectedEmoji, setSelectedEmoji] = useState<string>("😊");
  const [currentLocation, setCurrentLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [showTopEmojiPicker, setShowTopEmojiPicker] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationResolved, setLocationResolved] = useState(false);
  const [initialCentered, setInitialCentered] = useState(false);

  const isMobile = useIsMobile();
  const mapRef = useRef<L.Map | null>(null);

  // Load saved pins
  useEffect(() => {
    try {
      const raw = localStorage.getItem("moodPins");
      if (raw) {
        const parsed = JSON.parse(raw) as Array<
          Omit<MoodPin, "timestamp"> & { timestamp: string }
        >;
        const restored: MoodPin[] = parsed.map((p) => ({
          ...p,
          timestamp: new Date(p.timestamp),
        }));
        setMoods(restored);
      }
    } catch {
      // Ignore malformed localStorage
    }
  }, []);

  // Persist pins
  useEffect(() => {
    const serializable = moods.map((m) => ({
      ...m,
      timestamp: m.timestamp.toISOString(),
    }));
    localStorage.setItem("moodPins", JSON.stringify(serializable));
  }, [moods]);

  // Get user's current location
  useEffect(() => {
    if (!navigator.geolocation) {
      setCurrentLocation({ lat: 40.7128, lng: -74.006 });
      setLocationResolved(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCurrentLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setLocationResolved(true);
      },
      () => {
        setCurrentLocation({ lat: 40.7128, lng: -74.006 });
        setLocationResolved(true);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
    );
  }, []);

  // Recenter once when we first know user's location
  useEffect(() => {
    if (currentLocation && mapRef.current && !initialCentered) {
      mapRef.current.setView([currentLocation.lat, currentLocation.lng], isMobile ? 13 : 14, { animate: false });
      setInitialCentered(true);
    }
  }, [currentLocation, isMobile, initialCentered]);

  const addMoodPin = useCallback(
    (lat: number, lng: number, emoji: string) => {
      const newMood: MoodPin = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        lat,
        lng,
        emoji,
        timestamp: new Date(),
      };
      setMoods((prev) => [...prev, newMood]);
    },
    []
  );

  const handleMapClick = (lat: number, lng: number) => {
    // Clear logic: clicking map always pins the currently selected emoji
    addMoodPin(lat, lng, selectedEmoji);
  };

  const handleCurrentLocationPin = () => {
    if (!navigator.geolocation) {
      if (currentLocation) addMoodPin(currentLocation.lat, currentLocation.lng, selectedEmoji);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const fresh = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setCurrentLocation(fresh);
        addMoodPin(fresh.lat, fresh.lng, selectedEmoji);
        // Smoothly fly to position & zoom in
        mapRef.current?.flyTo([fresh.lat, fresh.lng], 16, { duration: 1.0 });
        setLocating(false);
      },
      () => {
        if (currentLocation) addMoodPin(currentLocation.lat, currentLocation.lng, selectedEmoji);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  const centerLocation = currentLocation || {
    lat: 40.7128,
    lng: -74.006,
  };

  const handleMapReady = () => {
    setMapLoaded(true);
    setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 120);
    // Reposition zoom control to bottom-right
    if (mapRef.current) {
      L.control
        .zoom({ position: "bottomright" })
        .addTo(mapRef.current as L.Map);
    }
  };

  return (
    <div style={{ position: "relative", width: "100%", height: "100vh" }}>
      <MapContainer
        center={[centerLocation.lat, centerLocation.lng]}
        zoom={isMobile ? 13 : 14}
        minZoom={3}
        maxZoom={18}
        maxBounds={[[-85, -180], [85, 180]]}
        maxBoundsViscosity={1.0}
        style={{ width: "100%", height: "100%", zIndex: 1 }}
        ref={mapRef as any}
        whenReady={handleMapReady}
        worldCopyJump={false}
        zoomControl={false}
        scrollWheelZoom={true}
        wheelPxPerZoomLevel={80}
      >
        <TileLayer
          // Light / white basemap (CartoDB Positron)
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> & <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          maxZoom={20}
          minZoom={3}
          keepBuffer={4}
          updateWhenIdle={false}
          updateWhenZooming={true}
          noWrap={true}
        />

        <ClickHandler onClick={handleMapClick} />

        {moods.map((mood) => (
          <Marker
            key={mood.id}
            position={[mood.lat, mood.lng]}
            icon={emojiIcon(mood.emoji)}
          >
            <Popup>
              <div style={{ minWidth: 120 }}>
                <div style={{ fontSize: 28, textAlign: "center" }}>{mood.emoji}</div>
                <div style={{ fontSize: 12, textAlign: "center", color: "#555", marginTop: 6 }}>
                  {mood.timestamp.toLocaleString()}
                </div>
              </div>
            </Popup>
          </Marker>
        ))}

        {currentLocation && (
          <CircleMarker
            center={[currentLocation.lat, currentLocation.lng]}
            radius={10}
            pathOptions={{ color: '#00AEEF', fillColor: '#00E5FF', fillOpacity: 0.4, weight: 3 }}
          />
        )}
      </MapContainer>

      {!locationResolved && (
        <div className="absolute inset-0 z-[1100] flex items-center justify-center pointer-events-none">
          <div style={{ ...neo.card, padding: '14px 20px', background: '#fff' }}>Locating you…</div>
        </div>
      )}

      {/* Top-left: mood selector */}
      <div className="absolute top-5 left-5 z-[1000] flex flex-col gap-3 items-start">
        {/* Mood selector pill */}
        <button
          onClick={() => setShowTopEmojiPicker((s) => !s)}
          style={{
            ...neo.pill,
            padding: "10px 16px",
            fontSize: 16,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
          onMouseDown={(e) => {
            const el = e.currentTarget;
            el.style.transform = "translate(2px, 2px)";
            el.style.boxShadow = "2px 2px 0 #111111";
          }}
          onMouseUp={(e) => {
            const el = e.currentTarget;
            el.style.transform = "translate(0, 0)";
            el.style.boxShadow = "6px 6px 0 #111111";
          }}
          aria-haspopup="dialog"
          aria-expanded={showTopEmojiPicker}
          aria-label="Select mood emoji"
        >
          <span style={{ fontSize: 22 }}>{selectedEmoji}</span>
          {!isMobile && (
            <span style={{ fontWeight: 900, letterSpacing: 0.4 }}>
              Your mood
            </span>
          )}
          <span
            style={{
              marginLeft: 6,
              fontWeight: 900,
              transform: showTopEmojiPicker ? "rotate(180deg)" : "none",
              transition: "transform 0.12s ease",
            }}
          >
            ▾
          </span>
        </button>

        {showTopEmojiPicker && (
          <div
            role="dialog"
            aria-label="Emoji picker"
            style={{
              ...neo.card,
              padding: 10,
              backgroundColor: neo.colors.bg,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <Picker
              data={data}
              onEmojiSelect={(emoji: any) => {
                setSelectedEmoji(emoji.native);
                setShowTopEmojiPicker(false);
              }}
              theme="light"
              set="native"
              previewPosition="none"
              skinTonePosition="none"
              searchPosition="sticky"
              navPosition="top"
              emojiSize={22}
              perLine={isMobile ? 8 : 10}
            />
          </div>
        )}

      </div>

      {/* Top-right: info/help */}
      <div className="absolute top-5 right-5 z-[1000] flex flex-col items-end gap-3">
        <button
          onClick={() => setShowHelp((s) => !s)}
          style={{
            ...neo.button,
            padding: "10px 12px",
            fontSize: 16,
            lineHeight: 1,
            backgroundColor: "#fff",
          }}
          aria-label="Help: how to drop a mood pin"
        >
          ℹ️
        </button>
        {showHelp && (
          <div
            style={{
              ...neo.card,
              padding: "10px 14px",
              backgroundColor: "#fff",
              maxWidth: 240,
              fontSize: 14,
            }}
            className="text-gray-800"
          >
            Click anywhere on the map to drop your mood {selectedEmoji}. Use the bottom button to pin your current GPS location.
          </div>
        )}
      </div>

      {/* Bottom-center: pin current location */}
      {mapLoaded && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[1000] flex">
          <button
            onClick={handleCurrentLocationPin}
            style={{
              ...neo.button,
              padding: "14px 20px",
              fontSize: 16,
              display: "flex",
              alignItems: "center",
              gap: 10,
              backgroundColor: neo.colors.primary,
              color: neo.colors.primaryText,
              minWidth: 220,
              justifyContent: 'center'
            }}
            onMouseDown={(e) => {
              const el = e.currentTarget;
              el.style.transform = "translate(2px, 2px)";
              el.style.boxShadow = "2px 2px 0 #111111";
            }}
            onMouseUp={(e) => {
              const el = e.currentTarget;
              el.style.transform = "translate(0, 0)";
              el.style.boxShadow = "6px 6px 0 #111111";
            }}
            title="Pin mood at your current GPS location"
            aria-busy={locating}
            aria-live="polite"
          >
            <span>{locating ? '⏳' : '📍'}</span>
            <span style={{ fontWeight: 900, whiteSpace: 'nowrap' }}>
              {locating ? 'Locating…' : 'Pin my location'}
            </span>
            <span style={{ fontSize: 18 }}>{selectedEmoji}</span>
          </button>
        </div>
      )}
    </div>
  );
};