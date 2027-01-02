import { apiRequest } from "@/lib/api/client";
import { apiEndpoints } from "@/lib/api/endpoints";

/**
 * Cachet signé de la direction. Il vient de l'API, réservé aux utilisateurs connectés :
 * ne pas l'ajouter aux fichiers de l'application, qui sont publics.
 */
export const chargerCachet = async () =>
  (await apiRequest<{ image: string }>(apiEndpoints.cachet)).image;
