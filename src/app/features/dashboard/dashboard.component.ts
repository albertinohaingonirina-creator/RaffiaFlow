import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CategoryAnalytics, DashboardResponse } from '../../core/models/dashboard.model';
import { FicheFilters, FichePrix } from '../../core/models/fiche.model';
import { AuthService } from '../../core/services/auth.service';
import { FichesStoreService } from '../../core/services/fiches-store.service';
import { PdfExportService } from '../../core/services/pdf-export.service';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { DrivePhotoDirective } from '../../shared/directives/drive-photo.directive';

interface DonutSlice {
  label: string;
  count: number;
  avgPrix: number;
  color: string;
  dashArray: string;
  dashOffset: number;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, StatusBadgeComponent, DrivePhotoDirective],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements OnInit {
  readonly store = inject(FichesStoreService);
  readonly auth = inject(AuthService);
  private readonly pdfExport = inject(PdfExportService);
  private readonly router = inject(Router);

  readonly chartMetric = signal<'op' | 'prix'>('op');
  readonly sortCol = signal<string>('updatedAt');
  readonly sortDir = signal<'asc' | 'desc'>('desc');
  readonly page = signal<number>(1);
  readonly pageSize = signal<number>(25);

  readonly filters = signal<FicheFilters>({
    client: '',
    saison: '',
    categorie: '',
    sousCategorie: '',
    codeSylob: '',
    article: '',
    onlyIncomplete: false,
    onlyAlert: false
  });

  readonly baseFilteredFiches = computed(() => {
    const baseFilters = { ...this.filters(), onlyIncomplete: false, onlyAlert: false };
    return this.store.filterFichesLocal(baseFilters, this.auth.globalSearch());
  });

  readonly filteredTableFiches = computed(() => {
    const list = this.store.filterFichesLocal(this.filters(), this.auth.globalSearch());
    const col = this.sortCol();
    const mult = this.sortDir() === 'asc' ? 1 : -1;

    return list.slice().sort((a, b) => {
      const va = this.getSortVal(a, col);
      const vb = this.getSortVal(b, col);
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * mult;
      return String(va).localeCompare(String(vb)) * mult;
    });
  });

  readonly totalPages = computed(() => {
    return Math.max(1, Math.ceil(this.filteredTableFiches().length / this.pageSize()));
  });

  readonly pagedTableFiches = computed(() => {
    const p = Math.min(this.page(), this.totalPages());
    const start = (p - 1) * this.pageSize();
    return this.filteredTableFiches().slice(start, start + this.pageSize());
  });

  readonly computedStats = computed(() => this.store.computeDashboardStats(this.baseFilteredFiches()));

  readonly data = computed<DashboardResponse | null>(() => {
    const refs = this.store.referentials();
    if (!refs && this.store.allFiches().length === 0) return null;
    const stats = this.computedStats();
    return {
      stats: {
        ...stats,
        recentHistory: this.store.recentHistory()
      },
      fiches: this.filteredTableFiches(),
      clients: this.store.clients(),
      referentials: refs!,
      notifications: []
    };
  });

  readonly subCategories = computed(() => {
    const tree = this.store.referentials()?.categoriesTree || {};
    const cat = this.filters().categorie;
    return cat && tree[cat] ? tree[cat] : [];
  });

  readonly categoriesList = computed(() => {
    return Object.keys(this.store.referentials()?.categoriesTree || {});
  });

  readonly chartPoints = computed(() => {
    const analytics = this.computedStats().categoryAnalytics;
    if (analytics.length === 0) return [];
    const metric = this.chartMetric();
    const vals = analytics.map((a) => (metric === 'op' ? a.avgOpReelHeures : a.avgPrixReel));
    const maxVal = Math.max(...vals, 10);

    return analytics.map((a, idx) => {
      const val = metric === 'op' ? a.avgOpReelHeures : a.avgPrixReel;
      const x = analytics.length === 1 ? 260 : 40 + (idx * 440) / (analytics.length - 1);
      const y = 165 - (val / maxVal) * 130;
      return { x, y, val, label: a.categorie };
    });
  });

  readonly splinePath = computed(() => {
    const pts = this.chartPoints();
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;

    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  });

  readonly donutSlices = computed<DonutSlice[]>(() => {
    const analytics: CategoryAnalytics[] = this.computedStats().categoryAnalytics;
    const total = analytics.reduce((s, a) => s + a.count, 0) || 1;
    const palette = ['#2B32D2', '#646AF0', '#A4A8F7', '#D6D8FC', '#4F56E8'];
    const circ = 2 * Math.PI * 44;
    let offset = 0;

    return analytics.map((a, idx) => {
      const pct = a.count / total;
      const len = pct * circ;
      const slice: DonutSlice = {
        label: a.categorie,
        count: a.count,
        avgPrix: a.avgPrixReel,
        color: palette[idx % palette.length],
        dashArray: `${len} ${circ - len}`,
        dashOffset: -offset
      };
      offset += len;
      return slice;
    });
  });

  ngOnInit(): void {
    void this.store.ensureLoaded();
  }

  refreshData(): void {
    void this.store.refreshNow();
  }

  toggleQuickFilter(mode: 'all' | 'incomplete' | 'alert'): void {
    this.page.set(1);
    this.filters.update((f) => ({
      ...f,
      onlyIncomplete: mode === 'incomplete' ? !f.onlyIncomplete : false,
      onlyAlert: mode === 'alert' ? !f.onlyAlert : false
    }));
  }

  updateFilter<K extends keyof FicheFilters>(key: K, value: FicheFilters[K]): void {
    this.page.set(1);
    this.filters.update((f) => {
      const next = { ...f, [key]: value };
      if (key === 'categorie') next.sousCategorie = '';
      return next;
    });
  }

  resetFilters(): void {
    this.page.set(1);
    this.filters.set({
      client: '',
      saison: '',
      categorie: '',
      sousCategorie: '',
      codeSylob: '',
      article: '',
      onlyIncomplete: false,
      onlyAlert: false
    });
  }

  toggleSort(col: string): void {
    if (this.sortCol() === col) {
      this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortCol.set(col);
      this.sortDir.set('asc');
    }
  }

  openFiche(id: string): void {
    void this.router.navigate(['/fiches/detail', id]);
  }

  exportPdf(): void {
    this.pdfExport.exportDashboardFiches(
      this.filteredTableFiches(),
      this.filters(),
      this.auth.isClient()
    );
  }

  exportExcel(): void {
    this.pdfExport.exportFichesExcel(this.filteredTableFiches(), this.auth.isClient());
  }

  private getSortVal(f: FichePrix, col: string): string | number {
    switch (col) {
      case 'article': return f.article;
      case 'codeSylob': return f.codeSylob || '';
      case 'codeArticleClient': return f.codeArticleClient || '';
      case 'indice': return f.indice;
      case 'categorie': return f.categorie;
      case 'difficulte': return f.difficulte;
      case 'prixEstimatif': return f.prixEstimatif ?? -1;
      case 'prixReel': return f.prixReel ?? -1;
      case 'ecartHeures': return f.ecartHeures ?? 0;
      default: return f.updatedAt || '';
    }
  }
}