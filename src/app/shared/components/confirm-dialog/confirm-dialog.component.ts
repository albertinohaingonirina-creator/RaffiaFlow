import { Component, inject } from '@angular/core';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { DraggableModalDirective } from '../../directives/draggable-modal.directive';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [DraggableModalDirective],
  templateUrl: './confirm-dialog.component.html',
  styleUrl: './confirm-dialog.component.scss'
})
export class ConfirmDialogComponent {
  readonly confirmSvc = inject(ConfirmDialogService);
}