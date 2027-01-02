import useSWR, { useSWRConfig } from "swr";

import type {
  EcheanceFactureDto,
  Facture,
  FactureInterventionDto,
  FactureOptionsDto,
  PropositionFacture,
  StatutFacture,
} from "@/features/interface/facture.type";
import { apiRequest } from "@/lib/api/client";
import { apiEndpoints } from "@/lib/api/endpoints";
import { extractList, type ListResponse } from "@/lib/api/list-response";

export function useFactures() {
  const { data, error, mutate, isLoading } = useSWR<ListResponse<Facture>>(
    apiEndpoints.factures,
    apiRequest,
  );

  return { factures: extractList(data), error, mutate, isLoading };
}

/** Lignes proposées pour une intervention, toujours relues sur l'API (le stock a pu bouger). */
export const chargerProposition = (interventionId: string) =>
  apiRequest<PropositionFacture>(apiEndpoints.propositionFacture(interventionId));

export function useFactureActions() {
  const { mutate } = useSWRConfig();

  // Les devis et les interventions affichent leur facture : ils sont rafraîchis aussi.
  // Seules les ressources déjà affichées sont rechargées (un commercial n'a pas les interventions).
  const refresh = () =>
    mutate(
      (key) =>
        typeof key === "string" &&
        [apiEndpoints.factures, apiEndpoints.contrats, apiEndpoints.interventions].some((prefixe) =>
          key.startsWith(prefixe),
        ),
    );

  return {
    facturerDevis: async (contratId: string, payload: FactureOptionsDto) => {
      const facture = await apiRequest<Facture>(apiEndpoints.factureDevis(contratId), {
        method: "POST",
        body: payload,
      });
      await refresh();
      return facture;
    },
    facturerIntervention: async (interventionId: string, payload: FactureInterventionDto) => {
      const facture = await apiRequest<Facture>(apiEndpoints.factureIntervention(interventionId), {
        method: "POST",
        body: payload,
      });
      await refresh();
      return facture;
    },
    changerStatutFacture: async (id: string, statut: StatutFacture) => {
      const facture = await apiRequest<Facture>(apiEndpoints.factureStatut(id), {
        method: "PATCH",
        body: { statut },
      });
      await refresh();
      return facture;
    },
    ajouterVersement: async (id: string, montant: number, datePaiement: string) => {
      await apiRequest<Facture>(apiEndpoints.factureVersements(id), {
        method: "POST",
        body: { montant, datePaiement },
      });
      await refresh();
    },
    supprimerVersement: async (id: string, versementId: string) => {
      await apiRequest<Facture>(apiEndpoints.factureVersement(id, versementId), {
        method: "DELETE",
      });
      await refresh();
    },
    /** Remplace les échéances à venir ; une liste vide les retire. */
    definirEcheancier: async (id: string, echeances: EcheanceFactureDto[]) => {
      await apiRequest<Facture>(apiEndpoints.factureEcheancier(id), {
        method: "PUT",
        body: { echeances },
      });
      await refresh();
    },
    /** `null` retire l'échéance. L'API n'accepte que les factures émises. */
    changerEcheanceFacture: async (id: string, dateEcheance: string | null) => {
      const facture = await apiRequest<Facture>(apiEndpoints.factureEcheance(id), {
        method: "PATCH",
        body: { dateEcheance },
      });
      await refresh();
      return facture;
    },
  };
}
