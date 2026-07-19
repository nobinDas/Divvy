import { useCallback, useEffect, useState } from 'react';
import { db } from './db.js';
import TripList from './components/TripList.jsx';
import TripView from './components/TripView.jsx';
import Splash from './components/Splash.jsx';

// Play the intro once per session; skip it for automated tests and for users
// who prefer reduced motion.
function shouldShowSplash() {
  if (navigator.webdriver) return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return !sessionStorage.getItem('divvy-splash-shown');
}

export default function App() {
  const [trips, setTrips] = useState(null);
  const [tripId, setTripId] = useState(null);
  const [splashing, setSplashing] = useState(shouldShowSplash);

  const finishSplash = useCallback(() => {
    sessionStorage.setItem('divvy-splash-shown', '1');
    setSplashing(false);
  }, []);

  const reloadTrips = useCallback(async () => {
    const list = await db.trips.orderBy('createdAt').reverse().toArray();
    setTrips(list);
  }, []);

  useEffect(() => {
    reloadTrips();
  }, [reloadTrips]);

  const currentTrip = trips?.find((t) => t.id === tripId);

  return (
    <>
      {currentTrip ? (
        <TripView
          key={currentTrip.id}
          trip={currentTrip}
          onBack={() => setTripId(null)}
          onTripsChanged={reloadTrips}
        />
      ) : (
        <TripList trips={trips} onOpen={setTripId} onChanged={reloadTrips} />
      )}
      {splashing && <Splash onDone={finishSplash} />}
    </>
  );
}
