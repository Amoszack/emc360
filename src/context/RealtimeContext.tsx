import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { api, getStoredToken, resolveApiUrl } from '../lib/api';
import { useAuth } from './AuthContext';
import type { CountyEvent, NotificationItem } from '../types';

export interface FieldLocationDelta {
  officerId: string;
  officerName?: string;
  officerRole?: string;
  docketId?: string | null;
  projectId?: string | null;
  sessionId?: string | null;
  sessionStatus?: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracyMeters?: number | null;
  deviceCapturedAt?: string | null;
  serverReceivedAt?: string | null;
  isOfflineCapture?: boolean;
  freshnessState?: string;
  distanceToSiteMeters?: number | null;
  distanceLabel?: string;
  withinGeofence?: boolean;
  geofenceOutcome?: string;
  permissionError?: string | null;
  updatedAt?: string;
}

export interface VerificationDeltaEvent {
  submissionType: 'inspection' | 'progress' | 'photo' | string;
  submissionId: string;
  projectId: string;
  projectCode?: string;
  decision?: string;
  verificationStatus?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  submittedAt?: string;
  geofenceOutcome?: string;
  distanceMeters?: number | null;
}

interface RealtimeContextType {
  isConnected: boolean;
  unreadCount: number;
  recentEvents: CountyEvent[];
  notifications: NotificationItem[];
  loadingNotifications: boolean;
  fetchNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  lastEvent: CountyEvent | null;
  liveLocationDeltas: Record<string, FieldLocationDelta>;
  locationUpdateSeq: number;
  lastVerificationEvent: VerificationDeltaEvent | null;
  verificationSeq: number;
}

const RealtimeContext = createContext<RealtimeContextType | undefined>(undefined);

export const RealtimeProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [isConnected, setIsConnected] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentEvents, setRecentEvents] = useState<CountyEvent[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [lastEvent, setLastEvent] = useState<CountyEvent | null>(null);
  const [liveLocationDeltas, setLiveLocationDeltas] = useState<Record<string, FieldLocationDelta>>({});
  const [locationUpdateSeq, setLocationUpdateSeq] = useState(0);
  const [lastVerificationEvent, setLastVerificationEvent] = useState<VerificationDeltaEvent | null>(null);
  const [verificationSeq, setVerificationSeq] = useState(0);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    const token = getStoredToken();
    if (!token) return;
    try {
      setLoadingNotifications(true);
      const res = await api.getNotifications({ limit: 50 });
      if (res) {
        setUnreadCount(res.unreadCount || 0);
        setNotifications(res.notifications || []);
      }
    } catch (err: any) {
      if (import.meta.env?.DEV) {
        console.warn('Notifications fetch standby:', err.message);
      }
    } finally {
      setLoadingNotifications(false);
    }
  }, [user]);

  const markAsRead = async (id: string) => {
    try {
      await api.markNotificationRead(id);
      setNotifications(prev =>
        prev.map(n => (n.id === id ? { ...n, is_read: 1 } : n))
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (err) {
      console.error('Error marking notification as read:', err);
    }
  };

  const markAllAsRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications(prev => prev.map(n => ({ ...n, is_read: 1 })));
      setUnreadCount(0);
    } catch (err) {
      console.error('Error marking all notifications as read:', err);
    }
  };

  // Setup EventSource for SSE Real-Time Stream
  useEffect(() => {
    if (!user) {
      setIsConnected(false);
      setUnreadCount(0);
      setNotifications([]);
      setLiveLocationDeltas({});
      setLastVerificationEvent(null);
      return;
    }

    const token = getStoredToken();
    if (!token) return;

    fetchNotifications();

    let eventSource: EventSource | null = null;
    let reconnectTimeout: any = null;

    const connectSSE = () => {
      try {
        const streamUrl = resolveApiUrl(`/events/stream?token=${encodeURIComponent(token)}`);
        eventSource = new EventSource(streamUrl);

        eventSource.addEventListener('connected', () => {
          setIsConnected(true);
        });

        eventSource.addEventListener('county_operation', (e: MessageEvent) => {
          try {
            const data: CountyEvent = JSON.parse(e.data);
            setLastEvent(data);
            setRecentEvents(prev => [data, ...prev.slice(0, 49)]);

            // Automatically refresh notification state for fresh unread badge
            fetchNotifications();
          } catch (err) {
            console.error('Error parsing SSE event data:', err);
          }
        });

        eventSource.addEventListener('field_location_updated', (e: MessageEvent) => {
          try {
            const delta: FieldLocationDelta = JSON.parse(e.data);
            if (delta?.officerId) {
              setLiveLocationDeltas(prev => ({
                ...prev,
                [delta.officerId]: {
                  ...(prev[delta.officerId] || {}),
                  ...delta,
                },
              }));
              setLocationUpdateSeq(seq => seq + 1);
            }
          } catch (err) {
            console.error('Error parsing field_location_updated SSE:', err);
          }
        });

        eventSource.addEventListener('inspection_verification_updated', (e: MessageEvent) => {
          try {
            const delta: VerificationDeltaEvent = JSON.parse(e.data);
            setLastVerificationEvent(delta);
            setVerificationSeq(seq => seq + 1);
          } catch (err) {
            console.error('Error parsing inspection_verification_updated SSE:', err);
          }
        });

        eventSource.onerror = () => {
          setIsConnected(false);
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          // Reconnect with backoff
          reconnectTimeout = setTimeout(connectSSE, 5000);
        };
      } catch (err) {
        console.error('SSE initialization error:', err);
        setIsConnected(false);
        reconnectTimeout = setTimeout(connectSSE, 5000);
      }
    };

    connectSSE();

    // Fallback polling every 30s to guarantee data freshness even if SSE drops
    const pollingInterval = setInterval(() => {
      fetchNotifications();
    }, 30000);

    return () => {
      if (eventSource) {
        eventSource.close();
      }
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
      clearInterval(pollingInterval);
    };
  }, [user?.id, fetchNotifications]);

  return (
    <RealtimeContext.Provider
      value={{
        isConnected,
        unreadCount,
        recentEvents,
        notifications,
        loadingNotifications,
        fetchNotifications,
        markAsRead,
        markAllAsRead,
        lastEvent,
        liveLocationDeltas,
        locationUpdateSeq,
        lastVerificationEvent,
        verificationSeq,
      }}
    >
      {children}
    </RealtimeContext.Provider>
  );
};

export const useRealtime = (): RealtimeContextType => {
  const context = useContext(RealtimeContext);
  if (!context) {
    throw new Error('useRealtime must be used within a RealtimeProvider');
  }
  return context;
};
