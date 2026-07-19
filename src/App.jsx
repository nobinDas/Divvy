import { useCallback, useEffect, useState } from 'react';
import { db } from './db.js';
import TripList from './components/TripList.jsx';
import TripView from './components/TripView.jsx';

export default function App() {
  const [trips, setTrips] = useState(null);
  const [tripId, setTripId] = useState(null);

  const reloadTrips = useCallback(async () => {
    const list = await db.trips.orderBy('createdAt').reverse().toArray();
    setTrips(list);
  }, []);

  useEffect(() => {
    reloadTrips();
  }, [reloadTrips]);

  const currentTrip = trips?.find((t) => t.id === tripId);

  if (currentTrip) {
    return (
      <TripView
        key={currentTrip.id}
        trip={currentTrip}
        onBack={() => setTripId(null)}
        onTripsChanged={reloadTrips}
      />
    );
  }

  return <TripList trips={trips} onOpen={setTripId} onChanged={reloadTrips} />;
}
