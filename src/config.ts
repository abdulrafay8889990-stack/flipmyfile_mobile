import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;

/** Which build this is: "store" (sign-in only) or "web" (APK from flipmyfile.space, may link to pricing). */
export const CHANNEL: 'store' | 'web' = extra.channel === 'web' ? 'web' : 'store';
export const API_URL = String(extra.apiUrl ?? 'https://api.flipmyfile.space').replace(/\/$/, '');
export const SITE_URL = String(extra.siteUrl ?? 'https://flipmyfile.space').replace(/\/$/, '');
export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';
/** Store builds never point to a purchase: the plan is managed on the website. */
export const CAN_LINK_TO_PRICING = CHANNEL === 'web';
