export type WasteCategory = 'clean' | 'recyclable' | 'organic' | 'mixed';
export type ReportStatus = 'reported' | 'cleaned' | 'archived';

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
  status?: ReportStatus;
  cleanedAt?: number;
  cleanedBy?: string;
  pointsEarned?: number;
  detectionResult?: string;
  detectedLabels?: string[];
  frequencyTitle?: string;
  frequencyDescription?: string;
};

export type Tab = 'scan' | 'map' | 'rewards' | 'profile';
export type Language = 'ro' | 'en';
export type Appearance = 'automatic' | 'light' | 'dark';
export type MapFilter = 'all' | 'mine' | 'community';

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

export type UsernameStatus =
  | { status: 'available' }
  | { status: 'owned_by_current'; displayName: string }
  | { status: 'taken' }
  | { status: 'invalid' }
  | { status: 'reserved' };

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
  passwordHash?: string;
  recoveryCodeHash?: string;
  recoveryCodePreview?: string;
  avatarDataUrl?: string;
  language: Language;
  referredBy?: string;
  bonusPoints?: number;
  deviceUUID?: string;
  devicePublicKey?: string;
  createdAt: number;
};

export type PartnerCategory = 'cafe' | 'mobility' | 'retail' | 'wellness' | 'services';
export type PartnerStatus = 'active' | 'pending' | 'suspended';

export type PartnerAccount = {
  id: string;
  businessName: string;
  email: string;
  passwordHash: string;
  category: PartnerCategory;
  city: string;
  status: PartnerStatus;
  createdAt: number;
  cloudKitRecordName?: string;
};

export type RewardCategory = 'food' | 'mobility' | 'shopping' | 'eco';

export type Reward = {
  id: string;
  partnerId: string;
  partnerName: string;
  title: string;
  description: string;
  imageUrl?: string;
  pointsCost: number;
  category: RewardCategory;
  active: boolean;
  stockLimit?: number;
  redemptionCount: number;
  createdAt: number;
  cloudKitRecordName?: string;
};

export type RewardRedemption = {
  id: string;
  rewardId: string;
  rewardTitle: string;
  partnerId: string;
  partnerName: string;
  username: string;
  pointsCost: number;
  code: string;
  redeemedAt: number;
  cloudKitRecordName?: string;
};

export type PortalSession = {
  role: 'partner' | 'admin';
  email: string;
  name: string;
  partnerId?: string;
};
