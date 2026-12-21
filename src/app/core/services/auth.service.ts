import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LoginResponse, UserProfile } from '../models/user.model';
import { ApiService } from './api.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly USER_KEY = 'prixflow_user';

  readonly currentUser = signal<UserProfile | null>(this.loadStoredUser());
  readonly isAuthenticated = computed(() => !!this.currentUser() && !!this.api.getToken());
  readonly globalSearch = signal<string>('');

  async login(email: string, password: string): Promise<UserProfile> {
    const res = await this.api.call<LoginResponse>('login', { email, password });
    const fullUser: UserProfile = { ...res.user, permissions: res.permissions };
    this.api.setSession(res.token, fullUser);
    this.currentUser.set(fullUser);
    return fullUser;
  }

  async refreshMe(): Promise<void> {
    if (!this.api.getToken()) return;
    const res = await this.api.call<{ user: UserProfile; permissions: string[] }>('me', {}, { silent: true });
    const fullUser: UserProfile = { ...res.user, permissions: res.permissions };
    this.api.setSession(this.api.getToken()!, fullUser);
    this.currentUser.set(fullUser);
  }

  async logout(): Promise<void> {
    try {
      await this.api.call('logout', {}, { silent: true });
    } catch {
      // Ignore network error on logout
    }
    this.api.clearSession();
    this.currentUser.set(null);
    await this.router.navigate(['/login']);
  }

  hasPermission(perm: string): boolean {
    const user = this.currentUser();
    if (!user) return false;
    if (user.role === 'ADMIN') return true;
    return Array.isArray(user.permissions) && user.permissions.includes(perm);
  }

  isClient(): boolean {
    return this.currentUser()?.role === 'CLIENT';
  }

  getDefaultRoute(): string {
    return this.hasPermission('dashboard:view') ? '/dashboard' : '/fiches/client';
  }

  private loadStoredUser(): UserProfile | null {
    const raw = localStorage.getItem(this.USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as UserProfile;
    } catch {
      return null;
    }
  }
}