import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { LoadingService } from '../../../core/services/loading.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ThemeService } from '../../../core/services/theme.service';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.scss'
})
export class LayoutComponent {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  readonly loading = inject(LoadingService);
  readonly notifSvc = inject(NotificationService);
  private readonly confirm = inject(ConfirmDialogService);
  private readonly router = inject(Router);

  readonly collapsed = signal<boolean>(false);
  readonly fichesSubmenuOpen = signal<boolean>(true);
  readonly notifOpen = signal<boolean>(false);
  readonly currentTitle = signal<string>('Dashboard');

  readonly initials = computed(() => {
    const name = this.auth.currentUser()?.name || 'U';
    return name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  });

  constructor() {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.updateBreadcrumb(e.urlAfterRedirects);
      });
    this.updateBreadcrumb(this.router.url);
  }

  toggleSidebar(): void {
    this.collapsed.update((v) => !v);
  }

  toggleFichesMenu(): void {
    if (this.collapsed()) {
      this.collapsed.set(false);
    }
    this.fichesSubmenuOpen.update((v) => !v);
  }

  async openNotification(id: string, ficheId: string): Promise<void> {
    await this.notifSvc.markAsRead(id);
    this.notifOpen.set(false);
    if (ficheId) {
      await this.router.navigate(['/fiches/detail', ficheId]);
    }
  }

  async requestLogout(): Promise<void> {
    const ok = await this.confirm.open({
      title: 'Déconnexion',
      message: 'Voulez-vous fermer votre session RaffiaFlow ?',
      confirmLabel: 'Se déconnecter',
      variant: 'danger'
    });
    if (ok) {
      await this.auth.logout();
    }
  }

  private updateBreadcrumb(url: string): void {
    if (url.includes('/dashboard')) this.currentTitle.set('Dashboard');
    else if (url.includes('/fiches/standard')) this.currentTitle.set('Fiches Standard');
    else if (url.includes('/fiches/client')) this.currentTitle.set('Fiches Client');
    else if (url.includes('/fiches/detail')) this.currentTitle.set('Détail Fiche de Prix');
    else if (url.includes('/import-tc')) this.currentTitle.set('Extraction Fiche T&C');
    else if (url.includes('/audit')) this.currentTitle.set('Journal d\'Audit');
    else if (url.includes('/admin')) this.currentTitle.set('Administration & RBAC');
    else if (url.includes('/profile')) this.currentTitle.set('Mon Profil');
    else this.currentTitle.set('RaffiaFlow');
  }
}