import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import * as XLSX from 'xlsx';
import { ApiService } from '../../core/services/api.service';
import { FichesStoreService } from '../../core/services/fiches-store.service';
import { ToastService } from '../../core/services/toast.service';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';

interface TcImportPreview {
  article: string;
  codeSylob: string;
  codeArticleClient: string;
  client: string;
  saison: string;
  indice: string;
  categorie: string;
  sousCategorie: string;
  difficulteRaw: string;
  poidsSacKg: number;
  operationsEstimatif: { totalHeures: number; details: { op: string; heures: number }[] };
  operationsReel: { totalHeures: number; details: { op: string; heures: number }[] };
  conso: { matiere: string; quantiteKg: number; isClientMaterial: boolean }[];
}

@Component({
  selector: 'app-import-tc',
  standalone: true,
  imports: [CommonModule, FormsModule, StatusBadgeComponent],
  templateUrl: './import-tc.component.html',
  styleUrl: './import-tc.component.scss'
})
export class ImportTcComponent {
  private readonly api = inject(ApiService);
  readonly store = inject(FichesStoreService);
  private readonly toast = inject(ToastService);

  readonly sheetUrlOrId = signal<string>('');
  readonly sheetTabName = signal<string>('');
  readonly selectedFileName = signal<string>('');
  readonly dragging = signal<boolean>(false);
  readonly previewItems = signal<TcImportPreview[]>([]);
  readonly motif = signal<string>('Extraction Fiche T&C');

  downloadTemplate(): void {
    const headers = [
      'article', 'codeSylob', 'codeArticleClient', 'client', 'saison', 'indice',
      'categorie', 'sousCategorie', 'difficulte', 'poidsSacKg', 'opEst', 'opReel', 'matiere', 'consoKg'
    ];
    const example = [
      'LOEWE MINI PUZZLE RAFFIA', 'SYL-LW-088', 'A510U95X21', 'LOEWE', 'SS27', 'Masters',
      'Sac', 'Mini / Micro Bags - Mini', '4/5', 0.35, 15, 17.5, 'Raphia', 0.35
    ];
    const ws = XLSX.utils.aoa_to_sheet([headers, example]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Modele_TC');
    XLSX.writeFile(wb, 'Modele_Fiche_TC_RaffiaFlow.xlsx');
    this.toast.success('Modèle Excel T&C téléchargé.');
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDragLeave(): void {
    this.dragging.set(false);
  }

  async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      await this.processFile(file);
    }
  }

  async onFileUpload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    await this.processFile(file);
    input.value = '';
  }

  removePreviewRow(idx: number): void {
    this.previewItems.update((list) => list.filter((_, i) => i !== idx));
  }

  clearPreview(): void {
    this.previewItems.set([]);
    this.selectedFileName.set('');
  }

  extractFirstDigit(raw: string): number {
    const m = String(raw || '').match(/[1-5]/);
    return m ? Number(m[0]) : 1;
  }

  async syncGoogleSheet(): Promise<void> {
    if (!this.sheetUrlOrId().trim()) {
      this.toast.warning('Collez le lien ou l\'ID du Google Sheet T&C.');
      return;
    }
    const res = await this.api.call<{ importedCount: number }>('syncFromGoogleSheet', {
      sheetUrlOrId: this.sheetUrlOrId().trim(),
      sheetName: this.sheetTabName().trim(),
      motif: this.motif()
    });
    await this.store.refreshNow();
    this.toast.success(`${res.importedCount} fiche(s) synchronisées depuis le Google Sheet T&C.`);
  }

  async runImport(): Promise<void> {
    if (this.previewItems().length === 0) {
      this.toast.warning('Chargez d\'abord un fichier Excel, CSV ou Image/PDF T&C.');
      return;
    }

    const res = await this.api.call<{ importedCount: number }>('importFicheTC', {
      items: this.previewItems(),
      motif: this.motif().trim() || 'Importation Fiche T&C'
    });

    await this.store.refreshNow();
    this.toast.success(`${res.importedCount} fiche(s) T&C importée(s) avec succès.`);
    this.clearPreview();
  }

  private async processFile(file: File): Promise<void> {
    this.selectedFileName.set(file.name);
    const lower = file.name.toLowerCase();

    if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws);
      const items = rows
        .filter((r) => !!r['article'])
        .map((r) => this.mapRowToPreview(r));

      this.previewItems.set(items);
      this.toast.info(`${items.length} fiche(s) lue(s) depuis ${file.name}.`);
      return;
    }

    if (lower.endsWith('.csv')) {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) {
        this.toast.error('Fichier CSV vide ou sans entête.');
        return;
      }

      const sep = lines[0].includes(';') ? ';' : ',';
      const headers = lines[0].split(sep).map((h) => h.trim());
      const items: TcImportPreview[] = lines.slice(1).map((line) => {
        const cols = line.split(sep);
        const obj: Record<string, unknown> = {};
        headers.forEach((h, i) => { obj[h] = cols[i]?.trim() || ''; });
        return this.mapRowToPreview(obj);
      }).filter((x) => !!x.article);

      this.previewItems.set(items);
      this.toast.info(`${items.length} fiche(s) lue(s) depuis ${file.name}.`);
      return;
    }

    if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.pdf')) {
      const base64Data = await this.readAsBase64(file);
      const res = await this.api.call<{ item: TcImportPreview }>('ocrImportTC', {
        fileName: file.name,
        mimeType: file.type || 'image/png',
        base64Data
      });
      this.previewItems.update((list) => [res.item, ...list]);
      this.toast.success(`Extraction OCR terminée pour ${file.name}. Vérifiez la ligne ci-dessous avant d'importer.`);
      return;
    }

    this.toast.error('Format non supporté. Utilisez .xlsx, .csv, .png, .jpg ou .pdf.');
  }

  private mapRowToPreview(r: Record<string, unknown>): TcImportPreview {
    const get = (keys: string[]) => {
      for (const k of keys) {
        const found = Object.keys(r).find((rk) => rk.trim().toLowerCase() === k.toLowerCase());
        if (found && r[found] !== undefined && r[found] !== '') return r[found];
      }
      return '';
    };

    const matiere = String(get(['matiere', 'matière', 'consoMatiere']) || '').trim();
    const consoKg = Number(get(['consoKg', 'conso', 'quantiteKg'])) || 0;

    return {
      article: String(get(['article', 'nomArticle', 'modele']) || '').trim(),
      codeSylob: String(get(['codeSylob', 'sylob']) || '').trim(),
      codeArticleClient: String(get(['codeArticleClient', 'codeClient']) || '').trim(),
      client: String(get(['client']) || 'LOEWE').trim(),
      saison: String(get(['saison', 'collection']) || 'SS27').trim(),
      indice: String(get(['indice']) || 'Proto 1').trim(),
      categorie: String(get(['categorie', 'catégorie']) || 'Sac').trim(),
      sousCategorie: String(get(['sousCategorie', 'sous-catégorie']) || '').trim(),
      difficulteRaw: String(get(['difficulte', 'difficulté']) || '3/5').trim(),
      poidsSacKg: Number(get(['poidsSacKg', 'poids'])) || 0,
      operationsEstimatif: { totalHeures: Number(get(['opEst', 'operationsEstimatif'])) || 0, details: [] },
      operationsReel: { totalHeures: Number(get(['opReel', 'operationsReel'])) || 0, details: [] },
      conso: matiere ? [{ matiere, quantiteKg: consoKg, isClientMaterial: true }] : []
    };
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