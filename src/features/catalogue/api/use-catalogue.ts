import useSWR, { useSWRConfig } from "swr";

import type { ProduitCatalogue, ProduitCatalogueDto } from "@/features/interface/catalogue.type";
import { apiRequest } from "@/lib/api/client";
import { apiEndpoints } from "@/lib/api/endpoints";
import { extractList, type ListResponse } from "@/lib/api/list-response";

export function useCatalogue() {
  const { data, error, mutate, isLoading } = useSWR<ListResponse<ProduitCatalogue>>(
    apiEndpoints.catalogue,
    apiRequest,
  );

  return { produits: extractList(data), error, mutate, isLoading };
}

export function useCatalogueActions() {
  const { mutate } = useSWRConfig();
  const refresh = () => mutate(apiEndpoints.catalogue);

  return {
    addProduit: async (payload: ProduitCatalogueDto) => {
      const produit = await apiRequest<ProduitCatalogue>(apiEndpoints.catalogue, {
        method: "POST",
        body: payload,
      });
      await refresh();
      return produit;
    },
    updateProduit: async (id: string, payload: ProduitCatalogueDto) => {
      const produit = await apiRequest<ProduitCatalogue>(apiEndpoints.produitCatalogue(id), {
        method: "PUT",
        body: payload,
      });
      await refresh();
      return produit;
    },
    deleteProduit: async (id: string) => {
      await apiRequest<void>(apiEndpoints.produitCatalogue(id), { method: "DELETE" });
      await refresh();
    },
  };
}
