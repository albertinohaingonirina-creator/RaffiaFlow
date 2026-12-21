import { Injectable, signal } from '@angular/core';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
}

interface ConfirmState extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class ConfirmDialogService {
  readonly state = signal<ConfirmState | null>(null);

  open(options: ConfirmOptions): Promise<boolean> {
    return new Promise((resolve) => {
      this.state.set({
        confirmLabel: 'Confirmer',
        cancelLabel: 'Annuler',
        variant: 'primary',
        ...options,
        resolve
      });
    });
  }

  close(result: boolean): void {
    const current = this.state();
    if (current) {
      current.resolve(result);
      this.state.set(null);
    }
  }
}