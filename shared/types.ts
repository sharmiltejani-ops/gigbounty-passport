export type UserRole = 'user' | 'admin';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  pinSetupCompleted: boolean;
  role: UserRole;
  createdAt: string;
}

export type GiftCardStatus = 'assigned' | 'redeemed';

export interface GiftCardPublic {
  giftCardId: string;
  brand: string;
  country: string;
  currency: string;
  amount: number;
  assignedUserId: string;
  assignedUserEmail: string;
  imageUrl?: string;
  status: GiftCardStatus;
  assignedAt: string;
  expiryDate?: string;
  redeemedAt?: string;
}

export interface GiftCardAdminRecord extends GiftCardPublic {
  encryptedCodePreview: string;
}

export interface RevealedGiftCard {
  giftCardId: string;
  brand: string;
  country: string;
  currency: string;
  amount: number;
  code: string;
  redeemedAt: string;
  status: 'redeemed';
}

export interface RedemptionRecord {
  redemptionId: string;
  userId: string;
  userEmail: string;
  giftCardId: string;
  brand: string;
  amount: number;
  currency: string;
  redeemedAt: string;
  status: 'revealed';
}

export interface PinStatusResponse {
  user: UserProfile;
  pinSetupCompleted: boolean;
  isLocked: boolean;
  lockoutRemainingSeconds: number;
  attemptsRemaining: number;
}

export interface AdminBootstrapStatus {
  adminConfiguredViaEnv: boolean;
  adminPasscodeClaimed: boolean;
  canClaimFirstRunAdmin: boolean;
  googleAdminEmailsConfigured: boolean;
}
