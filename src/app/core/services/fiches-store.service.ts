import { Injectable, inject, signal } from '@angular/core';
import {
  CategoryAnalytics,
  ClientCategoryBreakdown,
  DashboardKpis,
  DashboardResponse,
  DifficultyBucket
} from '../models/dashboard.model';
import { FicheFilters, FicheHistoryEntry, FichePrix, Referentials } from '../models/fiche.model';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { NotificationService } from './notification.service';

@Injectable({ providedIn: 'root' })
export class FichesStoreService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly notifSvc = inject(NotificationService);

  private readonly STORAGE_PREFIX = 'raffiaflow_swr_';
  private readonly STALE_MS = 120_000;

  readonly allFiches = signal<FichePrix[]>([]);
  readonly recentHistory = signal<FicheHistoryEntry[]>([]);
  readonly referentials = signal<Referentials | null>(null);
  readonly clients = signal<string[]>([]);
  readonly syncing = signal<boolean>(false);
  private lastLoadedAt = 0;

  constructor() {
    this.hydrateFromLocalStorage();
  }

  async ensureLoaded(forceRefresh = false): Promise<void> {
    const hasData = this.allFiches().length > 0;
    const isFresh = Date.now() - this.lastLoadedAt < this.STALE_MS;

    if (!forceRefresh && hasData && isFresh) return;

    if (hasData && !forceRefresh) {
      void this.fetchAndStore(true);
      return;
    }

    await this.fetchAndStore(false);
  }

  async refreshNow(): Promise<void> {
    this.api.invalidateCache();
    await this.fetchAndStore(false);
  }

  getFicheSnapshot(id: string): FichePrix | null {
    return this.allFiches().find((f) => f.id === id) || null;
  }

  upsertFicheLocally(updated: FichePrix): void {
    this.allFiches.update((list) => {
      const exists = list.some((f) => f.id === updated.id);
      return exists ? list.map((f) => (f.id === updated.id ? updated : f)) : [updated, ...list];
    });
    this.persistToLocalStorage();
  }

  filterFichesLocal(filters: FicheFilters, globalSearch = ''): FichePrix[] {
    const q = globalSearch.trim().toLowerCase();
    const isClient = this.auth.isClient();

    return this.allFiches().filter((item) => {
      if (!filters.includeArchived && item.archived) return false;
      if (filters.onlyIncomplete && !item.isIncomplete) return false;
      if (filters.onlyAlert && !item.isEcartAlerte) return false;

      if (filters.client && item.client.toLowerCase() !== filters.client.toLowerCase()) return false;
      if (filters.saison && item.saison.toLowerCase() !== filters.saison.toLowerCase()) return false;
      if (filters.categorie && item.categorie.toLowerCase() !== filters.categorie.toLowerCase()) return false;
      if (filters.sousCategorie && item.sousCategorie.toLowerCase() !== filters.sousCategorie.toLowerCase()) return false;
      if (filters.indice && item.indice.toLowerCase() !== filters.indice.toLowerCase()) return false;

      if (filters.codeSylob && !isClient) {
        if (!(item.codeSylob || '').toLowerCase().includes(filters.codeSylob.toLowerCase())) return false;
      }
      if (filters.codeArticleClient) {
        if (!(item.codeArticleClient || '').toLowerCase().includes(filters.codeArticleClient.toLowerCase())) return false;
      }
      if (filters.article) {
        if (!item.article.toLowerCase().includes(filters.article.toLowerCase())) return false;
      }
      if (q) {
        const hitArticle = item.article.toLowerCase().includes(q);
        const hitSylob = !isClient && (item.codeSylob || '').toLowerCase().includes(q);
        const hitClient = (item.codeArticleClient || '').toLowerCase().includes(q);
        if (!hitArticle && !hitSylob && !hitClient) return false;
      }
      return true;
    });
  }

  computeDashboardStats(filtered: FichePrix[]): {
    kpis: DashboardKpis;
    difficultyDist: DifficultyBucket[];
    categoryAnalytics: CategoryAnalytics[];
    clientCategoryBreakdown: ClientCategoryBreakdown[];
  } {
    const activeOnly = filtered.filter((f) => !f.archived);
    const totalModels = activeOnly.length;
    const incompleteCount = activeOnly.filter((f) => f.isIncomplete).length;
    const alertCount = activeOnly.filter((f) => f.isEcartAlerte).length;
    const avgEcartHeures =
      totalModels > 0
        ? Math.round((activeOnly.reduce((s, f) => s + (Number(f.ecartHeures) || 0), 0) / totalModels) * 100) / 100
        : 0;

    const difficultyDist: DifficultyBucket[] = [1, 2, 3, 4, 5].map((level) => ({
      level,
      count: activeOnly.filter((f) => Number(f.difficulte) === level).length
    }));

    const catMap = new Map<string, { count: number; sumOp: number; opCnt: number; sumPx: number; pxCnt: number }>();
    const ccMap = new Map<string, { client: string; cat: string; sub: string; count: number; sumOp: number; sumPx: number; pxCnt: number }>();
    const byClient: Record<string, number> = {};

    for (const f of activeOnly) {
      const cat = f.categorie || 'Non classé';
      const entry = catMap.get(cat) || { count: 0, sumOp: 0, opCnt: 0, sumPx: 0, pxCnt: 0 };
      entry.count += 1;
      const opH = Number(f.operationsReel?.totalHeures) || 0;
      if (opH > 0) {
        entry.sumOp += opH;
        entry.opCnt += 1;
      }
      if (f.prixReel !== null && f.prixReel !== undefined) {
        entry.sumPx += Number(f.prixReel);
        entry.pxCnt += 1;
      }
      catMap.set(cat, entry);

      const ccKey = `${f.client}||${cat}||${f.sousCategorie || ''}`;
      const cc = ccMap.get(ccKey) || { client: f.client, cat, sub: f.sousCategorie || '', count: 0, sumOp: 0, sumPx: 0, pxCnt: 0 };
      cc.count += 1;
      cc.sumOp += opH;
      if (f.prixReel !== null && f.prixReel !== undefined) {
        cc.sumPx += Number(f.prixReel);
        cc.pxCnt += 1;
      }
      ccMap.set(ccKey, cc);

      byClient[f.client] = (byClient[f.client] || 0) + 1;
    }

    const categoryAnalytics: CategoryAnalytics[] = Array.from(catMap.entries()).map(([categorie, c]) => ({
      categorie,
      count: c.count,
      avgOpReelHeures: c.opCnt > 0 ? Math.round((c.sumOp / c.opCnt) * 100) / 100 : 0,
      avgPrixReel: c.pxCnt > 0 ? Math.round((c.sumPx / c.pxCnt) * 100) / 100 : 0
    }));

    const clientCategoryBreakdown: ClientCategoryBreakdown[] = Array.from(ccMap.values()).map((r) => ({
      client: r.client,
      categorie: r.cat,
      sousCategorie: r.sub,
      count: r.count,
      avgOpReelHeures: r.count > 0 ? Math.round((r.sumOp / r.count) * 100) / 100 : 0,
      avgPrixReel: r.pxCnt > 0 ? Math.round((r.sumPx / r.pxCnt) * 100) / 100 : 0
    }));

    return {
      kpis: { totalModels, incompleteCount, alertCount, avgEcartHeures, byClient },
      difficultyDist,
      categoryAnalytics,
      clientCategoryBreakdown
    };
  }

  private async fetchAndStore(silent: boolean): Promise<void> {
    this.syncing.set(true);
    try {
      const res = await this.api.call<DashboardResponse>(
        'getDashboardData',
        { filters: {} },
        { useCache: true, silent }
      );
      this.allFiches.set(res.fiches || []);
      this.recentHistory.set(res.stats?.recentHistory || []);
      this.clients.set(res.clients || []);
      this.referentials.set(res.referentials);
      this.notifSvc.setNotifications(res.notifications || []);
      this.lastLoadedAt = Date.now();
      this.persistToLocalStorage();
    } finally {
      this.syncing.set(false);
    }
  }

  private persistToLocalStorage(): void {
    const userId = this.auth.currentUser()?.id;
    if (!userId) return;
    try {
      localStorage.setItem(
        this.STORAGE_PREFIX + userId,
        JSON.stringify({
          ts: this.lastLoadedAt,
          fiches: this.allFiches(),
          history: this.recentHistory(),
          clients: this.clients(),
          referentials: this.referentials()
        })
      );
    } catch {}
  }

  private hydrateFromLocalStorage(): void {
    const userId = this.auth.currentUser()?.id;
    if (!userId) return;
    try {
      const raw = localStorage.getItem(this.STORAGE_PREFIX + userId);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        ts: number;
        fiches: FichePrix[];
        history: FicheHistoryEntry[];
        clients: string[];
        referentials: Referentials;
      };
      this.allFiches.set(parsed.fiches || []);
      this.recentHistory.set(parsed.history || []);
      this.clients.set(parsed.clients || []);
      this.referentials.set(parsed.referentials || null);
      this.lastLoadedAt = parsed.ts || 0;
    } catch {}
  }
}