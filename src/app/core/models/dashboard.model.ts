import { FicheHistoryEntry, FichePrix, Referentials } from './fiche.model';

export interface DashboardKpis {
  totalModels: number;
  incompleteCount: number;
  alertCount: number;
  avgEcartHeures: number;
  byClient: Record<string, number>;
}

export interface DifficultyBucket {
  level: number;
  count: number;
}

export interface CategoryAnalytics {
  categorie: string;
  count: number;
  avgOpReelHeures: number;
  avgPrixReel: number;
}

export interface ClientCategoryBreakdown {
  client: string;
  categorie: string;
  sousCategorie: string;
  count: number;
  avgOpReelHeures: number;
  avgPrixReel: number;
}

export interface AppNotification {
  id: string;
  type: 'ECART_OP' | 'INCOMPLETE' | 'MODIFICATION';
  title: string;
  message: string;
  ficheId: string;
  read: boolean;
  createdAt: string;
}

export interface DashboardResponse {
  stats: {
    kpis: DashboardKpis;
    difficultyDist: DifficultyBucket[];
    categoryAnalytics: CategoryAnalytics[];
    clientCategoryBreakdown: ClientCategoryBreakdown[];
    recentHistory: FicheHistoryEntry[];
  };
  fiches: FichePrix[];
  clients: string[];
  referentials: Referentials;
  notifications: AppNotification[];
}