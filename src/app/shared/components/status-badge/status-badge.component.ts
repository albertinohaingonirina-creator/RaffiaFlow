import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './status-badge.component.html',
  styleUrl: './status-badge.component.scss'
})
export class StatusBadgeComponent {
  @Input() variant: 'success' | 'danger' | 'warning' | 'info' | 'neutral' = 'neutral';
  @Input() label = '';
  @Input() pulse = false;
}