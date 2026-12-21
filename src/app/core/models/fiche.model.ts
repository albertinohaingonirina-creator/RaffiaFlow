export interface PhotoItem {
  id: string;
  name: string;
  url: string;
  downloadUrl?: string;
  uploadedAt: string;
}

export interface OperationDetail {
  op: string;
  heures: number;
}

export interface OperationsBlock {
  totalHeures: number;
  details: OperationDetail[];
}

export interface ConsoItem {
  matiere: string;
  quantiteKg: number;
  isClientMaterial: boolean;
}

export interface CompositionItem {
  matiere: string;
  quantiteKg: number;
  pourcentage: number;
}

export interface PricingRules {
  tauxHoraireAtelier: number;
  coutMoyenMatiereKg: number;
  margePourcent: number;
  coeffDifficulte: Record<string, number>;
}

export interface FichePrix {
  id: string;
  article: string;
  codeSylob?: string;
  codeArticleClient?: string;
  client: string;
  saison: string;
  indice: string;
  categorie: string;
  sousCategorie: string;
  photos: PhotoItem[];
  operationsEstimatif?: OperationsBlock;
  operationsReel?: OperationsBlock;
  conso: ConsoItem[];
  poidsSacKg?: number;
  totalConsoKg?: number;
  difficulteRaw?: string;
  difficulte: number;
  prixEstimatif: number | null;
  prixReel: number | null;
  devise?: 'EUR' | 'USD' | 'MGA' | string;
  ecartPrix?: number | null;
  ecartPrixPct?: number | null;
  archived?: boolean;
  composition: CompositionItem[];
  compositionVisibleAuto: boolean;
  compositionValid100?: boolean;
  ecartHeures?: number;
  ecartPct?: number;
  isEcartAlerte?: boolean;
  isIncomplete: boolean;
  clientViewType?: 'LOEWE' | 'OTHER';
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
  expectedUpdatedAt?: string;
}

export interface FicheHistoryEntry {
  id: string;
  ficheId: string;
  article: string;
  indice: string;
  codeSylob: string;
  champ: string;
  ancienneValeur: string;
  nouvelleValeur: string;
  motif: string;
  auteur: string;
  source: 'MANUEL' | 'FICHE_TC';
  createdAt: string;
}

export interface FicheFilters {
  client?: string;
  saison?: string;
  categorie?: string;
  sousCategorie?: string;
  indice?: string;
  codeSylob?: string;
  codeArticleClient?: string;
  article?: string;
  search?: string;
  onlyIncomplete?: boolean;
  onlyAlert?: boolean;
  includeArchived?: boolean;
}

export interface Referentials {
  indices: string[];
  saisons: string[];
  categoriesTree: Record<string, string[]>;
  ecartSeuilHeures: number;
  pricingRules?: PricingRules;
}