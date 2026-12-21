import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { FicheFilters, FicheHistoryEntry, FichePrix } from '../models/fiche.model';

@Injectable({ providedIn: 'root' })
export class PdfExportService {
  exportDashboardFiches(fiches: FichePrix[], filters: FicheFilters, isClientView: boolean): void {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(16);
    doc.setTextColor(43, 50, 210);
    doc.text('RaffiaFlow — Raffia Connection | Export Fiches de Prix', 14, 16);

    doc.setFontSize(9);
    doc.setTextColor(90, 96, 127);
    const filterSummary = [
      filters.client ? `Client: ${filters.client}` : '',
      filters.saison ? `Saison: ${filters.saison}` : '',
      filters.categorie ? `Catégorie: ${filters.categorie}` : '',
      filters.indice ? `Indice: ${filters.indice}` : ''
    ].filter(Boolean).join(' | ') || 'Tous les modèles';

    doc.text(`Filtres : ${filterSummary} — Généré le ${new Date().toLocaleString('fr-FR')}`, 14, 22);

    const headers = isClientView
      ? [['Article', 'Client', 'Saison', 'Indice', 'Catégorie', 'Difficulté', 'Prix Est.', 'Prix Réel', 'Date']]
      : [['Article', 'Code Sylob', 'Code Client', 'Indice', 'Catégorie', 'Diff.', 'Prix Est.', 'Prix Réel', 'Écart Prix', 'Écart Op.', 'Date']];

    const body = fiches.map((f) => {
      const dev = f.devise || 'EUR';
      const prixEst = f.prixEstimatif !== null ? `${f.prixEstimatif} ${dev}` : '—';
      const prixReel = f.prixReel !== null ? `${f.prixReel} ${dev}` : '—';
      const ecartPx = f.ecartPrix !== null && f.ecartPrix !== undefined ? `${f.ecartPrix} ${dev}` : '—';
      const dateStr = f.updatedAt ? new Date(f.updatedAt).toLocaleDateString('fr-FR') : '—';
      if (isClientView) {
        return [f.article, f.client, f.saison, f.indice, f.categorie, `${f.difficulte}/5`, prixEst, prixReel, dateStr];
      }
      return [
        f.article,
        f.codeSylob || '—',
        f.codeArticleClient || '—',
        f.indice,
        f.categorie,
        `${f.difficulte}/5`,
        prixEst,
        prixReel,
        ecartPx,
        `${f.ecartHeures ?? 0}h`,
        dateStr
      ];
    });

    autoTable(doc, {
      startY: 27,
      head: headers,
      body,
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [43, 50, 210], textColor: 255 }
    });

    doc.save(`raffiaflow-fiches-${Date.now()}.pdf`);
  }

  exportFichesExcel(fiches: FichePrix[], isClientView: boolean): void {
    const rows = fiches.map((f) => {
      const base: Record<string, unknown> = {
        Article: f.article,
        Client: f.client,
        Saison: f.saison,
        Indice: f.indice,
        Categorie: f.categorie,
        SousCategorie: f.sousCategorie,
        Difficulte: f.difficulte,
        PrixEstimatif: f.prixEstimatif ?? '',
        PrixReel: f.prixReel ?? '',
        Devise: f.devise || 'EUR',
        DateMiseAJour: f.updatedAt ? new Date(f.updatedAt).toLocaleDateString('fr-FR') : ''
      };
      if (!isClientView) {
        base['CodeSylob'] = f.codeSylob || '';
        base['CodeArticleClient'] = f.codeArticleClient || '';
        base['EcartPrix'] = f.ecartPrix ?? '';
        base['OpEstimatifH'] = f.operationsEstimatif?.totalHeures ?? 0;
        base['OpReelH'] = f.operationsReel?.totalHeures ?? 0;
        base['EcartOpH'] = f.ecartHeures ?? 0;
        base['Statut'] = f.archived ? 'Archivée' : (f.isIncomplete ? 'Incomplète' : 'Complète');
      }
      return base;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Fiches_Prix');
    XLSX.writeFile(wb, `raffiaflow-fiches-${Date.now()}.xlsx`);
  }

  exportSingleFiche(fiche: FichePrix, isClient: boolean): void {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const isLoewe = fiche.client.toUpperCase() === 'LOEWE';
    const dev = fiche.devise || 'EUR';

    doc.setFillColor(43, 50, 210);
    doc.rect(0, 0, 210, 28, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(15);
    doc.text(fiche.article, 14, 13);
    doc.setFontSize(10);
    doc.text(`RaffiaFlow | Client : ${fiche.client} | Saison : ${fiche.saison} | Indice : ${fiche.indice}`, 14, 21);

    const rows: [string, string][] = [
      ['Catégorie', `${fiche.categorie} — ${fiche.sousCategorie}`],
      ['Difficulté', `${fiche.difficulte}`],
      ['Prix estimatif', fiche.prixEstimatif !== null ? `${fiche.prixEstimatif} ${dev}` : 'Non saisi'],
      ['Prix réel', fiche.prixReel !== null ? `${fiche.prixReel} ${dev}` : 'Non saisi'],
      ['Date mise à jour', new Date(fiche.updatedAt).toLocaleString('fr-FR')]
    ];

    if (!isClient || isLoewe) {
      rows.unshift(['Code article client', fiche.codeArticleClient || '—']);
      rows.push(['Opérations estimatif (total)', `${fiche.operationsEstimatif?.totalHeures ?? 0} h`]);
      rows.push(['Opérations réel (total)', `${fiche.operationsReel?.totalHeures ?? 0} h`]);
    }
    if (!isClient) {
      rows.unshift(['Code Sylob', fiche.codeSylob || '—']);
    }

    autoTable(doc, {
      startY: 34,
      head: [['Champ', 'Valeur']],
      body: rows,
      headStyles: { fillColor: [43, 50, 210] },
      styles: { fontSize: 9 }
    });

    const nextY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

    if (fiche.conso && fiche.conso.length > 0) {
      autoTable(doc, {
        startY: nextY,
        head: [['Matière (Conso)', 'Quantité (kg)']],
        body: fiche.conso.map((c) => [c.matiere, `${c.quantiteKg} kg`]),
        headStyles: { fillColor: [79, 86, 232] },
        styles: { fontSize: 9 }
      });
    }

    if (fiche.compositionVisibleAuto && fiche.composition.length > 0) {
      const compY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
      autoTable(doc, {
        startY: compY,
        head: [['Composition (Masters)', 'Pourcentage (%)']],
        body: fiche.composition.map((c) => [c.matiere, `${c.pourcentage} %`]),
        headStyles: { fillColor: [6, 118, 71] },
        styles: { fontSize: 9 }
      });
    }

    doc.save(`raffiaflow-${fiche.article.replace(/\s+/g, '_')}-${fiche.indice}.pdf`);
  }

  exportAuditPdf(entries: FicheHistoryEntry[]): void {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(15);
    doc.setTextColor(43, 50, 210);
    doc.text('RaffiaFlow — Journal d\'Audit Immuable', 14, 15);

    autoTable(doc, {
      startY: 22,
      head: [['Date', 'Article', 'Indice', 'Code Sylob', 'Auteur', 'Champ', 'Ancienne', 'Nouvelle', 'Motif']],
      body: entries.map((h) => [
        new Date(h.createdAt).toLocaleString('fr-FR'),
        h.article,
        h.indice,
        h.codeSylob,
        h.auteur,
        h.champ,
        h.ancienneValeur,
        h.nouvelleValeur,
        h.motif
      ]),
      styles: { fontSize: 7.5 },
      headStyles: { fillColor: [43, 50, 210] }
    });

    doc.save(`raffiaflow-audit-${Date.now()}.pdf`);
  }

  exportAuditExcel(entries: FicheHistoryEntry[]): void {
    const rows = entries.map((h) => ({
      Date: new Date(h.createdAt).toLocaleString('fr-FR'),
      Article: h.article,
      Indice: h.indice,
      CodeSylob: h.codeSylob,
      Auteur: h.auteur,
      Source: h.source,
      Champ: h.champ,
      AncienneValeur: h.ancienneValeur,
      NouvelleValeur: h.nouvelleValeur,
      Motif: h.motif
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Audit_Historique');
    XLSX.writeFile(wb, `raffiaflow-audit-${Date.now()}.xlsx`);
  }
}