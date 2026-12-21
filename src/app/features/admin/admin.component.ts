import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PricingRules, Referentials } from '../../core/models/fiche.model';
import { RbacMatrix, UserProfile, UserRole } from '../../core/models/user.model';
import { ApiService } from '../../core/services/api.service';
import { FichesStoreService } from '../../core/services/fiches-store.service';
import { ToastService } from '../../core/services/toast.service';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { DraggableModalDirective } from '../../shared/directives/draggable-modal.directive';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, StatusBadgeComponent, DraggableModalDirective],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.scss'
})
export class AdminComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly store = inject(FichesStoreService);
  private readonly toast = inject(ToastService);

  readonly users = signal<UserProfile[]>([]);
  readonly rbac = signal<RbacMatrix | null>(null);
  readonly pricingRules = signal<PricingRules>({
    tauxHoraireAtelier: 4.5,
    coutMoyenMatiereKg: 18,
    margePourcent: 25,
    coeffDifficulte: { '1': 1.0, '2': 1.05, '3': 1.12, '4': 1.2, '5': 1.3 }
  });

  readonly userModalOpen = signal<boolean>(false);
  readonly editingUser = signal<Partial<UserProfile>>({});

  readonly roles: UserRole[] = ['ADMIN', 'MERCHANDISER', 'RESPONSABLE_MERCH', 'BE', 'CLIENT'];
  readonly diffLevels = ['1', '2', '3', '4', '5'];
  readonly allPermissions: string[] = [
    'dashboard:view',
    'fiches:standard:view',
    'fiches:standard:edit',
    'fiches:client:view',
    'fiches:export',
    'fiches:import_tc',
    'history:view',
    'admin:users',
    'admin:rbac'
  ];

  ngOnInit(): void {
    void this.loadAll();
  }

  async loadAll(): Promise<void> {
    const [u, matrix, refs] = await Promise.all([
      this.api.call<UserProfile[]>('getUsers'),
      this.api.call<RbacMatrix>('getRbacConfig'),
      this.api.call<Referentials>('getReferentials')
    ]);
    this.users.set(u || []);
    this.rbac.set(matrix);
    if (refs?.pricingRules) {
      this.pricingRules.set(structuredClone(refs.pricingRules));
    }
  }

  openNewUser(): void {
    this.editingUser.set({
      name: '',
      email: '',
      role: 'MERCHANDISER',
      clientScope: '',
      active: true,
      password: ''
    });
    this.userModalOpen.set(true);
  }

  openEditUser(u: UserProfile): void {
    this.editingUser.set({ ...u, password: '' });
    this.userModalOpen.set(true);
  }

  async saveUser(): Promise<void> {
    await this.api.call('saveUser', { user: this.editingUser() });
    this.userModalOpen.set(false);
    this.toast.success('Utilisateur enregistré.');
    await this.loadAll();
  }

  hasRolePerm(role: UserRole, perm: string): boolean {
    const m = this.rbac();
    return !!m && Array.isArray(m[role]) && m[role].includes(perm);
  }

  toggleRolePerm(role: UserRole, perm: string): void {
    this.rbac.update((m) => {
      if (!m) return m;
      const current = m[role] || [];
      const next = current.includes(perm)
        ? current.filter((p) => p !== perm)
        : [...current, perm];
      return { ...m, [role]: next };
    });
  }

  async saveRbac(): Promise<void> {
    await this.api.call('saveRbacConfig', { matrix: this.rbac() });
    this.toast.success('Matrice RBAC mise à jour.');
  }

  updatePricingNum(field: 'tauxHoraireAtelier' | 'coutMoyenMatiereKg' | 'margePourcent', val: number): void {
    this.pricingRules.update((r) => ({ ...r, [field]: Number(val) || 0 }));
  }

  updateDiffCoeff(level: string, val: number): void {
    this.pricingRules.update((r) => ({
      ...r,
      coeffDifficulte: { ...r.coeffDifficulte, [level]: Number(val) || 1 }
    }));
  }

  async savePricingRules(): Promise<void> {
    await this.api.call('savePricingRules', { rules: this.pricingRules() });
    await this.store.refreshNow();
    this.toast.success('Paramètres du générateur de prix enregistrés.');
  }
}