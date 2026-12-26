import { type AppEndpointOptions } from "./app-endpoint.js";
export type CustdInboxNotification = {
    id: string;
    title: string;
    body: string;
    eventKey?: string;
    actionUrl?: string;
    urgent?: boolean;
    readAt?: string | null;
    archivedAt?: string | null;
    createdAt: string;
    metadata?: Record<string, unknown>;
};
export type CustdInboxPage = {
    items: CustdInboxNotification[];
    unreadCount: number;
};
export type CustdNotificationChannelOption = {
    key: string;
    label: string;
    description?: string;
};
export declare const CUSTD_DEFAULT_NOTIFICATION_CHANNELS: readonly CustdNotificationChannelOption[];
export type CustdNotificationPreferencesData = {
    channelPrefs: Record<string, boolean>;
    quietHoursEnabled: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
    timezone: string;
    locale: string;
    updatedAt?: string;
};
export type CustdNotificationInboxHandlers = {
    loadInbox: () => Promise<CustdInboxPage>;
    markRead: (notificationId: string) => Promise<void>;
    markAllRead: () => Promise<void>;
};
export declare function createNotificationInboxHandlers(baseEndpoint?: string, options?: AppEndpointOptions): CustdNotificationInboxHandlers;
export type CustdNotificationInboxProps = {
    items?: CustdInboxNotification[];
    unreadCount?: number;
    loadInbox?: () => Promise<CustdInboxPage>;
    endpoint?: string;
    endpointOptions?: AppEndpointOptions;
    onMarkRead?: (notificationId: string) => Promise<void>;
    onMarkAllRead?: () => Promise<void>;
    label?: string;
    emptyLabel?: string;
    className?: string;
};
export declare function CustdNotificationInbox({ items: providedItems, unreadCount: providedUnreadCount, loadInbox, endpoint, endpointOptions, onMarkRead, onMarkAllRead, label, emptyLabel, className, }: CustdNotificationInboxProps): import("react").JSX.Element;
export type CustdNotificationPreferencesHandlers = {
    loadPreferences: () => Promise<CustdNotificationPreferencesData>;
    savePreferences: (data: CustdNotificationPreferencesData) => Promise<CustdNotificationPreferencesData>;
};
export declare function createNotificationPreferencesHandlers(endpoint?: string, options?: AppEndpointOptions): CustdNotificationPreferencesHandlers;
export type CustdNotificationPreferencesProps = {
    preferences?: CustdNotificationPreferencesData;
    loadPreferences?: () => Promise<CustdNotificationPreferencesData>;
    endpoint?: string;
    endpointOptions?: AppEndpointOptions;
    channels?: readonly CustdNotificationChannelOption[];
    onSave?: (data: CustdNotificationPreferencesData) => Promise<CustdNotificationPreferencesData | undefined> | Promise<void>;
    title?: string;
    className?: string;
};
export declare function CustdNotificationPreferences({ preferences: providedPrefs, loadPreferences, endpoint, endpointOptions, channels, onSave, title, className, }: CustdNotificationPreferencesProps): import("react").JSX.Element;
