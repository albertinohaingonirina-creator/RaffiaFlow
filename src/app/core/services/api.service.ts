import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { LoadingService } from './loading.service';
import { ToastService } from './toast.service';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly router = inject(Router);
  private readonly loading = inject(LoadingService);
  private readonly toast = inject(ToastService);

  private readonly CACHE_TTL_MS = 120_000;
  private readonly TOKEN_KEY = 'prixflow_token';
  private readonly USER_KEY = 'prixflow_user';

  private cache = new Map<string, CacheEntry<unknown>>();
  private inFlight = new Map<string, Promise<unknown>>();

  getToken(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
  }

  setSession(token: string, user: unknown): void {
    localStorage.setItem(this.TOKEN_KEY, token);
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
  }

  clearSession(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    Object.keys(localStorage)
      .filter((k) => k.startsWith('raffiaflow_swr_'))
      .forEach((k) => localStorage.removeItem(k));
    this.invalidateCache();
  }

  invalidateCache(): void {
    this.cache.clear();
  }

  async call<T>(
    action: string,
    payload: Record<string, unknown> = {},
    options: { useCache?: boolean; silent?: boolean } = {}
  ): Promise<T> {
    const cacheKey = `${action}::${JSON.stringify(payload)}`;

    if (options.useCache) {
      const hit = this.cache.get(cacheKey);
      if (hit && Date.now() - hit.timestamp < this.CACHE_TTL_MS) {
        return hit.data as T;
      }
      const existingFlight = this.inFlight.get(cacheKey);
      if (existingFlight) {
        return existingFlight as Promise<T>;
      }
    }

    const requestPromise = this.executePost<T>(action, payload, options.silent === true);

    if (options.useCache) {
      this.inFlight.set(cacheKey, requestPromise);
    }

    try {
      const result = await requestPromise;
      if (options.useCache) {
        this.cache.set(cacheKey, { data: result, timestamp: Date.now() });
      }
      return result;
    } finally {
      this.inFlight.delete(cacheKey);
    }
  }

  private async executePost<T>(
    action: string,
    payload: Record<string, unknown>,
    silent: boolean
  ): Promise<T> {
    if (!silent) this.loading.start();

    try {
      const response = await fetch(environment.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action,
          token: this.getToken(),
          payload
        })
      });

      const json = (await response.json()) as { success: boolean; data: T; error?: string };

      if (!json.success) {
        const msg = json.error || 'Erreur serveur inconnue.';
        if (msg.includes('SESSION_EXPIRED')) {
          this.clearSession();
          this.toast.warning('Votre session a expiré. Veuillez vous reconnecter.');
          await this.router.navigate(['/login']);
        }
        throw new Error(msg);
      }

      return json.data;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erreur de communication.';
      if (!silent && !message.includes('SESSION_EXPIRED')) {
        this.toast.error(message);
      }
      throw err;
    } finally {
      if (!silent) this.loading.stop();
    }
  }
}