/** Produit ou service proposé dans les devis, indépendant du stock. */
export interface ProduitCatalogue {
  id: string;
  designation: string;
  categorie: string | null;
  /** Prix de vente conseillé, en FCFA TTC. */
  prixUnitaire: number;
}

export type ProduitCatalogueDto = Omit<ProduitCatalogue, "id">;
