import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { FicheHistoryEntry } from '../../core/models/fiche.model';
import { ApiService } from '../../core/services/api.service';
import { PdfExportService } from '../../core/services/pdf-export.service';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'app-audit-log',
  standalone: true,
  imports: [CommonModule, FormsModule, StatusBadgeComponent],
  templateUrl: './audit-log.component.html',
  styleUrl: './audit-log.component.scss'
})
export class AuditLogComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly pdfExport = inject(PdfExportService);
  private readonly router = inject(Router);

  readonly entries = signal<FicheHistoryEntry[]>([]);
  readonly searchText = signal<string>('');
  readonly sourceFilter = signal<string>('');
  readonly page = signal<number>(1);
  readonly pageSize = 30;

  readonly filteredEntries = computed(() => {
    const q = this.searchText().trim().toLowerCase();
    const src = this.sourceFilter();
    return this.entries().filter((h) => {
      if (src && h.source !== src) return false;
      if (!q) return true;
      return (
        h.article.toLowerCase().includes(q) ||
        h.auteur.toLowerCase().includes(q) ||
        h.champ.toLowerCase().includes(q) ||
        h.motif.toLowerCase().includes(q) ||
        (h.codeSylob || '').toLowerCase().includes(q)
      );
    });
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredEntries().length / this.pageSize)));

  readonly pagedEntries = computed(() => {
    const p = Math.min(this.page(), this.totalPages());
    const start = (p - 1) * this.pageSize;
    return this.filteredEntries().slice(start, start + this.pageSize);
  });

  ngOnInit(): void {
    void this.loadHistory();
  }

  async loadHistory(): Promise<void> {
    const list = await this.api.call<FicheHistoryEntry[]>('getHistory', {});
    this.entries.set(list || []);
  }

  openFiche(id: string): void {
    if (id) void this.router.navigate(['/fiches/detail', id]);
  }

  exportPdf(): void {
    this.pdfExport.exportAuditPdf(this.filteredEntries());
  }

  exportExcel(): void {
    this.pdfExport.exportAuditExcel(this.filteredEntries());
  }
}