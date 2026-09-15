import { createContext, useContext, useState, ReactNode } from 'react';

type TripContextType = {
    tripStarted: boolean;
    startTrip: () => void;
    resetTrip: () => void;
};

const TripContext = createContext<TripContextType | undefined>(undefined);

export function TripProvider({ children }: { children: ReactNode }) {
    const [tripStarted, setTripStarted] = useState(false);

    const startTrip = () => setTripStarted(true);
    const resetTrip = () => setTripStarted(false);

    return (
        <TripContext.Provider value={{ tripStarted, startTrip, resetTrip }}>
            {children}
        </TripContext.Provider>
    );
}

export function useTrip() {
    const context = useContext(TripContext);
    if (!context) throw new Error('useTrip must be used within TripProvider');
    return context;
}