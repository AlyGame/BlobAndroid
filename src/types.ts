export type WasteCategory = 'clean' | 'recyclable' | 'organic' | 'mixed';

export type Report = {
  id: string;
  score: number; // 1 (cleanest) to 10 (polluted)
  title: string;
  date: string;
  timestamp: number;
  place: string;
  lat: number;
  lng: number;
  category?: WasteCategory;
  photoDataUrl?: string;
  ownerUsername?: string;
  isCommunity?: boolean;
  cloudKitRecordName?: string;
};

export type Tab = 'scan' | 'map' | 'profile';
export type Language = 'ro' | 'en';
export type Appearance = 'automatic' | 'light' | 'dark';
export type MapFilter = 'mine' | 'community';

export type NotificationSettings = {
  weeklySummary: boolean;
  nearbyAlerts: boolean;
  scanReminders: boolean;
};

export type CloudKitConfig = {
  enabled: boolean;
  containerIdentifier: string;
  apiToken: string;
  environment: 'development' | 'production';
  lastSyncedAt?: number;
};

export type CloudSyncState = 'local' | 'connecting' | 'synced' | 'error';

export type ThemeColors = {
  bg: string;
  surface: string;
  surfaceSecondary: string;
  text: string;
  secondary: string;
  border: string;
  nav: string;
};

export type DialogAction = {
  label: string;
  variant?: 'default' | 'destructive' | 'cancel' | 'primary';
  onPress?: () => void;
};

export type DialogConfig = {
  title: string;
  message?: string;
  actions: DialogAction[];
};

export type UserProfile = {
  firstName: string;
  username: string;
  passwordHash: string;
  avatarDataUrl?: string;
  language: Language;
  createdAt: number;
};
