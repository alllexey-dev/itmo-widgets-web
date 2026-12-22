import { api } from '../../api/client';
import type { PrivacySettings } from './types';

export const PRIVACY_PATH = '/api/users/me/privacy';

/** Only the restrictions in force now. */
export const RESTRICTIONS_PATH = '/api/users/me/restrictions';

/** Backend requires every audience but the birthday in a PUT; a null birthday keeps the stored one. */
export function savePrivacy(settings: PrivacySettings): Promise<PrivacySettings> {
  return api.put<PrivacySettings>(PRIVACY_PATH, settings);
}
