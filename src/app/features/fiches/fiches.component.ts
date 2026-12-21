import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FicheFilters, FichePrix } from '../../core/models/fiche.model';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { FichesStoreService } from '../../core/services/fiches-store.service';
import { PdfExportService } from '../../core/services/pdf-export.service';
import { ToastService } from '../../core/services/toast.service';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { DraggableModalDirective } from '../../shared/directives/draggable-modal.directive';
import { DrivePhotoDirective } from '../../shared/directives/drive-photo.directive';

@Component({
  selector: 'app-fiches',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, StatusBadgeComponent, DraggableModalDirective, DrivePhotoDirective],
  templateUrl: './fiches.component.html',
  styleUrl: './fiches.component.scss'
})
export class FichesComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly store = inject(FichesStoreService);
  readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly pdfExport = inject(PdfExportService);

  readonly mode = signal<'standard' | 'client'>('standard');
  readonly createModalOpen = signal<boolean>(false);
  readonly previewClientType = signal<'' | 'LOEWE' | 'OTHER'>('');
  readonly page = signal<number>(1);
  readonly pageSize = signal<number>(25);

  readonly clients = this.store.clients;
  readonly referentials = this.store.referentials;

  readonly filters = signal<FicheFilters>({
    client: '',
    saison: '',
    categorie: '',
    sousCategorie: '',
    indice: '',
    codeSylob: '',
    codeArticleClient: '',
    article: '',
    includeArchived: false
  });

  readonly isLoeweMode = computed(() => {
    if (this.previewClientType() === 'LOEWE') return true;
    if (this.previewClientType() === 'OTHER') return false;
    const scope = (this.auth.currentUser()?.clientScope || '').toUpperCase();
    return this.mode() === 'client' && (scope === 'LOEWE' || this.filters().client?.toUpperCase() === 'LOEWE');
  });

  readonly categoriesList = computed(() => Object.keys(this.referentials()?.categoriesTree || {}));

  readonly subCategories = computed(() => {
    const tree = this.referentials()?.categoriesTree || {};
    const cat = this.filters().categorie;
    return cat && tree[cat] ? tree[cat] : [];
  });

  readonly modalSubCategories = computed(() => {
    const tree = this.referentials()?.categoriesTree || {};
    const cat = this.createForm.get('categorie')?.value || '';
    return cat && tree[cat] ? tree[cat] : [];
  });

  readonly displayedFiches = computed(() => {
    let list = this.store.filterFichesLocal(this.filters(), this.auth.globalSearch());
    if (this.mode() === 'client' && this.previewClientType() === 'LOEWE') {
      list = list.filter((f) => f.client.toUpperCase() === 'LOEWE');
    } else if (this.mode() === 'client' && this.previewClientType() === 'OTHER') {
      list = list.filter((f) => f.client.toUpperCase() !== 'LOEWE');
    }
    return list;
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.displayedFiches().length / this.pageSize())));

  readonly pagedFiches = computed(() => {
    const p = Math.min(this.page(), this.totalPages());
    const start = (p - 1) * this.pageSize();
    return this.displayedFiches().slice(start, start + this.pageSize());
  });

  readonly createForm = this.fb.nonNullable.group({
    article: ['', Validators.required],
    client: ['LOEWE', Validators.required],
    saison: ['SS27', Validators.required],
    indice: ['Proto 1', Validators.required],
    categorie: ['Sac', Validators.required],
    sousCategorie: ['Tote Bag - Basket'],
    codeSylob: ['', Validators.required],
    codeArticleClient: [''],
    difficulteRaw: ['3/5', Validators.required],
    poidsSacKg: [0.5],
    prixEstimatif: [null as number | null],
    prixReel: [null as number | null],
    devise: ['EUR'],
    motif: ['Création manuelle de fiche de prix', Validators.required]
  });

  ngOnInit(): void {
    const routeMode = this.route.snapshot.data['mode'] as 'standard' | 'client' | undefined;
    this.mode.set(routeMode || (this.auth.isClient() ? 'client' : 'standard'));
    void this.store.ensureLoaded();
  }

  updateFilter<K extends keyof FicheFilters>(key: K, val: FicheFilters[K]): void {
    this.page.set(1);
    this.filters.update((f) => {
      const next = { ...f, [key]: val };
      if (key === 'categorie') next.sousCategorie = '';
      return next;
    });
  }

  openDetail(id: string): void {
    void this.router.navigate(['/fiches/detail', id]);
  }

  exportListPdf(): void {
    this.pdfExport.exportDashboardFiches(this.displayedFiches(), this.filters(), this.mode() === 'client');
  }

  exportListExcel(): void {
    this.pdfExport.exportFichesExcel(this.displayedFiches(), this.mode() === 'client');
  }

  async submitCreate(): Promise<void> {
    if (this.createForm.invalid) return;
    const raw = this.createForm.getRawValue();
    const created = await this.api.call<FichePrix>('saveFiche', {
      fiche: {
        ...raw,
        archived: false,
        photos: [],
        conso: [],
        operationsEstimatif: { totalHeures: 0, details: [] },
        operationsReel: { totalHeures: 0, details: [] }
      },
      motif: raw.motif
    });
    this.store.upsertFicheLocally(created);
    this.api.invalidateCache();
    this.createModalOpen.set(false);
    this.toast.success('Fiche créée avec succès.');
  }
}