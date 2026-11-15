import { Property, SyncQueueItem, User, SystemSettings, ActivityLog, AccessRequest, AdMobRemoteConfig } from '../types';

const API_BASE = '/api';

export class ApiError extends Error {
  status: number;
  data?: any;
  constructor(message: string, status: number, data?: any) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('property_hub_token');
  const headers = new Headers(options.headers || {});
  
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    credentials: options.credentials || 'same-origin',
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');

  if (!response.ok) {
    let errMsg = `Request failed (${response.status})`;
    let errorData: any = undefined;
    if (isJson) {
      try {
        const errorJson = await response.json();
        errorData = errorJson;
        if (errorJson.error) errMsg = errorJson.error;
      } catch {
        // ignore
      }
    } else {
      const text = await response.text();
      if (text && !text.includes('<!doctype') && !text.includes('<html')) {
        errMsg = text.slice(0, 150);
      } else if (response.status === 401 || response.status === 403) {
        errMsg = 'Session expired or access unauthorized. Please sign in again.';
      } else if (response.status === 404) {
        errMsg = 'API route not found. Please refresh the page.';
      } else if (response.status >= 500) {
        errMsg = 'Server is currently initializing. Please try again in a few seconds.';
      }
    }
    throw new ApiError(errMsg, response.status, errorData);
  }

  if (!isJson) {
    throw new ApiError('Unexpected response format from server. Please refresh your browser.', 500);
  }

  return response.json() as Promise<T>;
}

export const api = {
  // ================= AUTH =================
  async login(username: string, password: string): Promise<{ user: User; token: string; expires_at: string }> {
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },

  async register(username: string, full_name: string, password: string): Promise<{ user: User; token: string; expires_at: string }> {
    return request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, full_name, password }),
    });
  },

  async requestAccess(data: {
    full_name: string;
    phone: string;
    email: string;
    agency_name?: string;
    city?: string;
    desired_username: string;
    password: string;
  }): Promise<{
    success: boolean;
    message: string;
    user?: User;
    token?: string;
    expires_at?: string;
    request_id?: string;
    owner_email?: string;
    owner_whatsapp?: string;
    mailto_link?: string;
    whatsapp_link?: string;
    email_notification?: {
      to: string;
      subject: string;
      body: string;
    };
  }> {
    try {
      return await request('/auth/request-access', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 404) {
        return await request('/request-access', {
          method: 'POST',
          body: JSON.stringify(data),
        });
      }
      throw err;
    }
  },

  async verify(): Promise<{ user: User }> {
    return request('/auth/verify');
  },

  async logout(): Promise<void> {
    try {
      await request('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore if offline
    }
  },

  async getOwnerQuestions(): Promise<{
    questions: Array<{ id: string; question: string }>;
    is_customized: boolean;
    pin_customized: boolean;
  }> {
    return request('/auth/owner-questions', { cache: 'no-store' });
  },

  async verifyOwnerChallenge(payload: {
    pin: string;
    answers: Array<{ id?: string; answer: string }>;
    math_num1: number;
    math_num2: number;
    math_answer: number;
  }, tokenOverride?: string): Promise<{ verified: boolean }> {
    const headers: Record<string, string> = {};
    if (tokenOverride) {
      headers['Authorization'] = `Bearer ${tokenOverride}`;
    }
    return request('/auth/verify-owner-challenge', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  },

  // ================= PROPERTIES (USER SPECIFIC) =================
  async getProperties(): Promise<{ properties: Property[] }> {
    return request('/properties');
  },

  async getProperty(id: string): Promise<{ property: Property }> {
    return request(`/properties/${id}`);
  },

  async createProperty(property: Partial<Property>): Promise<{ property: Property }> {
    return request('/properties', {
      method: 'POST',
      body: JSON.stringify(property),
    });
  },

  async updateProperty(id: string, property: Partial<Property>): Promise<{ property: Property }> {
    return request(`/properties/${id}`, {
      method: 'PUT',
      body: JSON.stringify(property),
    });
  },

  async deleteProperty(id: string): Promise<{ success: boolean; deleted_id: string }> {
    return request(`/properties/${id}`, {
      method: 'DELETE',
    });
  },

  // ================= BATCH SYNC =================
  async syncBatch(items: SyncQueueItem[]): Promise<{
    processed: string[];
    rejected: { id: string; reason: string }[];
    latestProperties: Property[];
  }> {
    return request('/properties/sync', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  },

  // ================= OWNER BACKEND =================
  async getOwnerOverview(): Promise<{
    users: (User & { properties_count: number; available_count: number; sold_count: number; on_hold_count: number; images_count: number })[];
    properties_count: number;
    images_count: number;
    portfolio_value: number;
    activity_logs: ActivityLog[];
    settings: SystemSettings;
    database_file_size: number;
  }> {
    return request('/owner/overview');
  },

  async createOwnerUser(data: { username: string; full_name: string; password: string; role?: 'user' | 'owner' }): Promise<{ user: User }> {
    return request('/owner/users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateOwnerUserStatus(userId: string, is_active: boolean): Promise<{ success: boolean }> {
    return request(`/owner/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active }),
    });
  },

  async resetOwnerUserPassword(userId: string, new_password: string): Promise<{ success: boolean; message: string }> {
    return request(`/owner/users/${userId}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ new_password }),
    });
  },

  async deleteOwnerUser(userId: string): Promise<{ success: boolean }> {
    return request(`/owner/users/${userId}`, {
      method: 'DELETE',
    });
  },

  async getOwnerProperties(): Promise<{ properties: (Property & { employee_username: string; employee_name: string })[] }> {
    return request('/owner/properties');
  },

  async updateOwnerProperty(id: string, data: Partial<Property>): Promise<{ property: Property }> {
    return request(`/owner/properties/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteOwnerProperty(id: string): Promise<{ success: boolean }> {
    return request(`/owner/properties/${id}`, {
      method: 'DELETE',
    });
  },

  async getOwnerBackup(): Promise<any> {
    return request('/owner/backup');
  },

  async restoreOwnerBackup(databasePayload: any): Promise<{ success: boolean; restored_properties_count: number }> {
    return request('/owner/restore', {
      method: 'POST',
      body: JSON.stringify(databasePayload),
    });
  },

  async updateOwnerSettings(settings: Partial<SystemSettings>): Promise<{ settings: SystemSettings }> {
    return request('/owner/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    });
  },

  // ================= OWNER ACCESS & PAYMENT REQUESTS =================
  async getOwnerAccessRequests(): Promise<{ requests: AccessRequest[] }> {
    return request('/owner/access-requests');
  },

  async approveOwnerAccessRequest(requestId: string): Promise<{ success: boolean; message: string }> {
    return request(`/owner/access-requests/${requestId}/approve`, {
      method: 'POST',
    });
  },

  async rejectOwnerAccessRequest(requestId: string, reason?: string): Promise<{ success: boolean; message: string }> {
    return request(`/owner/access-requests/${requestId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async deleteOwnerAccessRequest(requestId: string): Promise<{ success: boolean }> {
    return request(`/owner/access-requests/${requestId}`, {
      method: 'DELETE',
    });
  },

  // ================= AD-SUPPORTED & PRO SUBSCRIPTIONS =================
  async getSettings(): Promise<SystemSettings> {
    return request('/settings');
  },

  async upgradeToPro(notes?: string): Promise<{ success: boolean; message: string; user: User }> {
    return request('/subscription/upgrade', {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  },

  async updateUserSubscription(
    userId: string,
    subscription_tier: 'free' | 'pro',
    is_ad_free: boolean,
    days?: number
  ): Promise<{ success: boolean; user: any }> {
    return request(`/owner/users/${userId}/subscription`, {
      method: 'PATCH',
      body: JSON.stringify({ subscription_tier, is_ad_free, days }),
    });
  },

  async toggleAds(ads_enabled?: boolean): Promise<{ success: boolean; ads_enabled: boolean }> {
    return request('/owner/ads-toggle', {
      method: 'PATCH',
      body: JSON.stringify({ ads_enabled }),
    });
  },

  async createSponsorAd(adData: Partial<import('../types').SponsorAd>): Promise<{
    success: boolean;
    ad: import('../types').SponsorAd;
    sponsor_ads: import('../types').SponsorAd[];
  }> {
    return request('/owner/sponsor-ads', {
      method: 'POST',
      body: JSON.stringify(adData),
    });
  },

  async updateSponsorAd(
    adId: string,
    adData: Partial<import('../types').SponsorAd>
  ): Promise<{
    success: boolean;
    ad: import('../types').SponsorAd;
    sponsor_ads: import('../types').SponsorAd[];
  }> {
    return request(`/owner/sponsor-ads/${adId}`, {
      method: 'PUT',
      body: JSON.stringify(adData),
    });
  },

  async deleteSponsorAd(adId: string): Promise<{
    success: boolean;
    deleted_id: string;
    sponsor_ads: import('../types').SponsorAd[];
  }> {
    return request(`/owner/sponsor-ads/${adId}`, {
      method: 'DELETE',
    });
  },

  // ================= REMOTE ADMOB CONTROL PANEL =================
  async getRemoteAdMobConfig(): Promise<{
    ads_enabled: boolean;
    admob_config: AdMobRemoteConfig;
    server_time: string;
  }> {
    return request('/admob/config', { cache: 'no-store' });
  },

  async reportAdMobSdkStatus(payload: {
    sdk_available: boolean;
    sdk_version?: string;
    embedded_app_id?: string;
    consent_ready?: boolean;
  }): Promise<{ success: boolean; admob_config: AdMobRemoteConfig }> {
    return request('/admob/sdk-status', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getOwnerAdMobConfig(): Promise<{
    ads_enabled: boolean;
    admob_config: AdMobRemoteConfig;
    audit_logs: ActivityLog[];
  }> {
    return request('/owner/admob/config', { cache: 'no-store' });
  },

  async updateOwnerAdMobConfig(payload: {
    production_ads_enabled?: boolean;
    native_ad_unit_id?: string;
    banner_ad_unit_id?: string;
    banner_ads_enabled?: boolean;
    native_ad_frequency?: number;
    client_native_sdk_available?: boolean;
    client_consent_ready?: boolean;
  }): Promise<{
    success: boolean;
    ads_enabled: boolean;
    admob_config: AdMobRemoteConfig;
  }> {
    return request('/owner/admob/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  // ================= OWNER SECURITY & PASSWORD MANAGEMENT =================
  async getOwnerSecurityStatus(): Promise<import('../types').OwnerSecurityStatus> {
    return request('/owner/security', { cache: 'no-store' });
  },

  async changeOwnerPassword(payload: {
    current_password: string;
    new_password: string;
    confirm_password: string;
  }): Promise<{
    success: boolean;
    message: string;
    security: import('../types').OwnerSecurityStatus;
  }> {
    return request('/owner/security/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async changeOwnerUsername(payload: {
    current_password: string;
    new_username: string;
  }): Promise<{
    success: boolean;
    message: string;
    username: string;
    security: import('../types').OwnerSecurityStatus;
  }> {
    return request('/owner/security/change-username', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateOwnerSecurityQuestions(payload: {
    current_password: string;
    new_pin?: string;
    confirm_new_pin?: string;
    questions: Array<{
      id?: string;
      question: string;
      answer?: string;
      confirm_answer?: string;
    }>;
  }): Promise<{
    success: boolean;
    message: string;
    security: import('../types').OwnerSecurityStatus;
  }> {
    return request('/owner/security/questions', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
};
