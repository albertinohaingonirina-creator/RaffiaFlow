import { Injectable, computed, inject, signal } from '@angular/core';
import { AppNotification } from '../models/dashboard.model';
import { ApiService } from './api.service';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly api = inject(ApiService);
  readonly notifications = signal<AppNotification[]>([]);
  readonly unreadCount = computed(() => this.notifications().filter((n) => !n.read).length);

  setNotifications(list: AppNotification[]): void {
    this.notifications.set(list || []);
  }

  async markAsRead(id: string): Promise<void> {
    this.notifications.update((list) =>
      list.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    await this.api.call('markNotificationRead', { id }, { silent: true });
  }
}