import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ConsoItem, FicheHistoryEntry, FichePrix, OperationDetail, PricingRules } from '../../core/models/fiche.model';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../core/services/confirm-dialog.service';
import { FichesStoreService } from '../../core/services/fiches-store.service';
import { PdfExportService } from '../../core/services/pdf-export.service';
import { ToastService } from '../../core/services/toast.service';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { DraggableModalDirective } from '../../shared/directives/draggable-modal.directive';
import { DrivePhotoDirective } from '../../shared/directives/drive-photo.directive';

@Component({
  selector: 'app-fiche-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, StatusBadgeComponent, DraggableModalDirective, DrivePhotoDirective],
  templateUrl: './fiche-detail.component.html',
  styleUrl: './fiche-detail.component.scss'
})
export class FicheDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  readonly store = inject(FichesStoreService);
  readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);
  private readonly pdfExport = inject(PdfExportService);

  readonly fiche = signal<FichePrix | null>(null);
  readonly history = signal<FicheHistoryEntry[]>([]);
  readonly historyModalOpen = signal<boolean>(false);
  readonly cloneModalOpen = signal<boolean>(false);
  readonly cloneTargetIndice = signal<string>('Proto 2');
  readonly cloneMotif = signal<string>('Passage au nouvel indice');

  readonly prixEstimatif = signal<number | null>(null);
  readonly prixReel = signal<number | null>(null);
  readonly devise = signal<string>('EUR');
  readonly poidsSacKg = signal<number>(0);
  readonly difficulteRaw = signal<string>('1');
  readonly motif = signal<string>('');
  readonly consoItems = signal<ConsoItem[]>([]);
  readonly opEstDetails = signal<OperationDetail[]>([]);
  readonly opReelDetails = signal<OperationDetail[]>([]);

  readonly canEdit = computed(() => this.auth.hasPermission('fiches:standard:edit'));
  readonly isClient = computed(() => this.auth.isClient());

  readonly liveTotalConsoKg = computed(() => {
    const sum = this.consoItems().reduce((acc, c) => acc + (Number(c.quantiteKg) || 0), 0);
    return Math.round(sum * 1000) / 1000;
  });

  readonly liveCompositionValid100 = computed(() => {
    const poids = Number(this.poidsSacKg()) || 0;
    const total = this.liveTotalConsoKg();
    if (total <= 0) return false;
    return poids <= 0 || Math.abs(total - poids) <= 0.02;
  });

  readonly liveEcartPrix = computed(() => {
    const est = this.prixEstimatif();
    const reel = this.prixReel();
    if (est === null || reel === null) return null;
    return Math.round((reel - est) * 100) / 100;
  });

  readonly suggestedPrices = computed(() => {
    const rules: PricingRules = this.store.referentials()?.pricingRules || {
      tauxHoraireAtelier: 4.5,
      coutMoyenMatiereKg: 18,
      margePourcent: 25,
      coeffDifficulte: { '1': 1.0, '2': 1.05, '3': 1.12, '4': 1.2, '5': 1.3 }
    };

    const diffMatch = String(this.difficulteRaw() || '1').match(/[1-5]/);
    const diffLevel = diffMatch ? diffMatch[0] : '1';
    const coeff = Number(rules.coeffDifficulte?.[diffLevel] ?? 1);

    const estH = this.opEstDetails().reduce((s, o) => s + (Number(o.heures) || 0), 0)
      || Number(this.fiche()?.operationsEstimatif?.totalHeures || 0);
    const reelH = this.opReelDetails().reduce((s, o) => s + (Number(o.heures) || 0), 0)
      || Number(this.fiche()?.operationsReel?.totalHeures || 0);

    const matCost = this.liveTotalConsoKg() * Number(rules.coutMoyenMatiereKg || 0);
    const margeMult = 1 + Number(rules.margePourcent || 0) / 100;

    const calc = (h: number) => {
      const base = h * Number(rules.tauxHoraireAtelier || 0) + matCost;
      return Math.round(base * coeff * margeMult * 100) / 100;
    };

    return {
      estimatif: calc(estH),
      reel: calc(reelH),
      tauxHoraire: rules.tauxHoraireAtelier,
      marge: rules.margePourcent,
      coeff
    };
  });

  ngOnInit(): void {
    void this.store.ensureLoaded();
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id) void this.loadDetail(id);
    });
  }

  async loadDetail(id: string): Promise<void> {
    const cached = this.store.getFicheSnapshot(id);
    if (cached) {
      this.applyFicheState(cached);
    }

    const res = await this.api.call<{ fiche: FichePrix; history: FicheHistoryEntry[] }>(
      'getFicheById',
      { id },
      { useCache: true, silent: !!cached }
    );
    this.applyFicheState(res.fiche);
    this.store.upsertFicheLocally(res.fiche);
    this.history.set(res.history || []);
  }

  applySuggestedPrice(target: 'est' | 'reel' | 'both'): void {
    const sug = this.suggestedPrices();
    if (target === 'est' || target === 'both') this.prixEstimatif.set(sug.estimatif);
    if (target === 'reel' || target === 'both') this.prixReel.set(sug.reel);
    if (!this.motif().trim()) {
      this.motif.set('Calcul automatique du prix suggéré selon données techniques');
    }
    this.toast.info('Prix suggéré appliqué (pensez à cliquer sur Enregistrer).');
  }

  addConso(): void {
    this.consoItems.update((list) => [...list, { matiere: '', quantiteKg: 0, isClientMaterial: true }]);
  }

  removeConso(idx: number): void {
    this.consoItems.update((list) => list.filter((_, i) => i !== idx));
  }

  addOperation(target: 'est' | 'reel'): void {
    if (target === 'est') {
      this.opEstDetails.update((l) => [...l, { op: '', heures: 0 }]);
    } else {
      this.opReelDetails.update((l) => [...l, { op: '', heures: 0 }]);
    }
  }

  async saveChanges(): Promise<void> {
    const current = this.fiche();
    if (!current || !this.canEdit()) return;

    const cleanMotif = this.motif().trim();
    if (!cleanMotif) {
      this.toast.warning('Le motif de modification est obligatoire.');
      return;
    }

    const totalEst = this.opEstDetails().reduce((s, o) => s + (Number(o.heures) || 0), 0);
    const totalReel = this.opReelDetails().reduce((s, o) => s + (Number(o.heures) || 0), 0);

    const payloadFiche: FichePrix = {
      ...current,
      prixEstimatif: this.prixEstimatif(),
      prixReel: this.prixReel(),
      devise: this.devise(),
      poidsSacKg: this.poidsSacKg(),
      difficulteRaw: this.difficulteRaw(),
      conso: this.consoItems(),
      operationsEstimatif: { totalHeures: totalEst, details: this.opEstDetails() },
      operationsReel: { totalHeures: totalReel, details: this.opReelDetails() },
      expectedUpdatedAt: current.updatedAt
    };

    const updated = await this.api.call<FichePrix>('saveFiche', {
      fiche: payloadFiche,
      motif: cleanMotif
    });

    this.store.upsertFicheLocally(updated);
    this.api.invalidateCache();
    this.toast.success('Fiche enregistrée et journalisée dans l\'historique.');
    await this.loadDetail(updated.id);
  }

  async executeClone(): Promise<void> {
    const current = this.fiche();
    if (!current) return;
    const cloned = await this.api.call<FichePrix>('cloneFicheToIndice', {
      ficheId: current.id,
      targetIndice: this.cloneTargetIndice(),
      motif: this.cloneMotif()
    });
    this.store.upsertFicheLocally(cloned);
    this.api.invalidateCache();
    this.cloneModalOpen.set(false);
    this.toast.success(`Fiche clonée vers l'indice ${cloned.indice}.`);
    await this.router.navigate(['/fiches/detail', cloned.id]);
  }

  async toggleArchive(): Promise<void> {
    const current = this.fiche();
    if (!current || !this.canEdit()) return;
    const nextArchived = !current.archived;

    const ok = await this.confirm.open({
      title: nextArchived ? 'Archiver la fiche' : 'Restaurer la fiche',
      message: nextArchived
        ? 'La fiche sera masquée des vues actives mais conservée avec son historique.'
        : 'La fiche redeviendra active dans les listes et tableaux de bord.',
      confirmLabel: nextArchived ? 'Archiver' : 'Restaurer',
      variant: nextArchived ? 'danger' : 'primary'
    });
    if (!ok) return;

    const reason = this.motif().trim() || (nextArchived ? 'Archivage de la fiche' : 'Restauration de la fiche');
    const updated = await this.api.call<FichePrix>('saveFiche', {
      fiche: { ...current, archived: nextArchived },
      motif: reason
    });

    this.store.upsertFicheLocally(updated);
    this.api.invalidateCache();
    this.toast.success(nextArchived ? 'Fiche archivée.' : 'Fiche restaurée.');
    await this.loadDetail(updated.id);
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const current = this.fiche();
    if (!file || !current) return;

    const cleanMotif = this.motif().trim() || 'Ajout photo modèle';
    const base64 = await this.readAsBase64(file);

    const updated = await this.api.call<FichePrix>('uploadPhoto', {
      ficheId: current.id,
      fileName: file.name,
      mimeType: file.type,
      base64Data: base64,
      motif: cleanMotif
    });

    const latestPhoto = updated.photos?.[updated.photos.length - 1];
    if (latestPhoto?.id) {
      try {
        localStorage.setItem('raffiaflow_img_' + latestPhoto.id, base64);
      } catch {}
    }

    this.store.upsertFicheLocally(updated);
    this.api.invalidateCache();
    this.toast.success('Photo ajoutée sur Google Drive.');
    input.value = '';
    await this.loadDetail(current.id);
  }

  async removePhoto(photoId: string): Promise<void> {
    const current = this.fiche();
    if (!current) return;

    const ok = await this.confirm.open({
      title: 'Supprimer la photo',
      message: 'Cette suppression sera enregistrée dans l\'historique immuable. Continuer ?',
      confirmLabel: 'Supprimer',
      variant: 'danger'
    });
    if (!ok) return;

    const cleanMotif = this.motif().trim() || 'Suppression photo modèle';
    const updated = await this.api.call<FichePrix>('deletePhoto', {
      ficheId: current.id,
      photoId,
      motif: cleanMotif
    });

    localStorage.removeItem('raffiaflow_img_' + photoId);
    this.store.upsertFicheLocally(updated);
    this.api.invalidateCache();
    this.toast.success('Photo supprimée.');
    await this.loadDetail(current.id);
  }

  exportPdf(): void {
    const f = this.fiche();
    if (f) this.pdfExport.exportSingleFiche(f, this.isClient());
  }

  private applyFicheState(f: FichePrix): void {
    this.fiche.set(f);
    this.prixEstimatif.set(f.prixEstimatif);
    this.prixReel.set(f.prixReel);
    this.devise.set(f.devise || 'EUR');
    this.poidsSacKg.set(f.poidsSacKg || 0);
    this.difficulteRaw.set(f.difficulteRaw || String(f.difficulte));
    this.consoItems.set(structuredClone(f.conso || []));
    this.opEstDetails.set(structuredClone(f.operationsEstimatif?.details || []));
    this.opReelDetails.set(structuredClone(f.operationsReel?.details || []));
    this.motif.set('');
  }

  private readAsBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
}