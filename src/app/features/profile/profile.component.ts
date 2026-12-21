import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, StatusBadgeComponent],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss'
})
export class ProfileComponent {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  readonly savingPw = signal<boolean>(false);

  readonly pwForm = this.fb.nonNullable.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(6)]],
    confirmPassword: ['', Validators.required]
  });

  async updatePassword(): Promise<void> {
    if (this.pwForm.invalid || this.savingPw()) return;
    const { currentPassword, newPassword, confirmPassword } = this.pwForm.getRawValue();
    if (newPassword !== confirmPassword) {
      this.toast.warning('La confirmation ne correspond pas au nouveau mot de passe.');
      return;
    }

    this.savingPw.set(true);
    try {
      await this.api.call('changePassword', { currentPassword, newPassword });
      this.pwForm.reset();
      this.toast.success('Votre mot de passe a été mis à jour.');
    } finally {
      this.savingPw.set(false);
    }
  }

  async logout(): Promise<void> {
    const ok = await this.confirm.open({
      title: 'Déconnexion',
      message: 'Confirmez-vous la fermeture de votre session ?',
      confirmLabel: 'Déconnexion',
      variant: 'danger'
    });
    if (ok) await this.auth.logout();
  }
}