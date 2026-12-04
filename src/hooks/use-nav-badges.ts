import useSWR from "swr";

import {
  ApplyStatus,
  StatutContrat,
  StatutIntervention,
  StatutProspect,
} from "@/features/interface/enum";
import type { Applicant } from "@/features/interface/applicant.type";
import type { Contrat } from "@/features/interface/contrats.type";
import type { APIintervention } from "@/features/interface/intervention.type";
import type { Prospect as ApiProspect } from "@/features/interface/prospect.type";
import type { Article } from "@/features/interface/stock.type";
import type { User } from "@/features/interface/user.type";
import { apiRequest } from "@/lib/api/client";
import { apiEndpoints } from "@/lib/api/endpoints";
import { extractList, type ListResponse } from "@/lib/api/list-response";

export interface NavBadge {
  /** Nombre affiché à droite de l'onglet. */
  count: number;
  /** true : le nombre est en rouge, une action est attendue. */
  alert: boolean;
}

/**
 * Compteurs des onglets du menu, calculés uniquement pour les onglets visibles
 * (un rôle n'appelle jamais une route d'API qui ne lui est pas destinée).
 * Les clés SWR sont les mêmes que celles des pages : les données sont partagées en cache.
 */
export function useNavBadges(
  visiblePaths: readonly string[],
): Record<string, NavBadge | undefined> {
  const has = (path: string) => visiblePaths.includes(path);

  const { data: prospects } = useSWR<ListResponse<ApiProspect>>(
    has("prospects") ? apiEndpoints.prospects : null,
    apiRequest,
  );
  const { data: contrats } = useSWR<ListResponse<Contrat>>(
    has("contracts") ? apiEndpoints.contrats : null,
    apiRequest,
  );
  const { data: clients } = useSWR<ListResponse<unknown>>(
    has("clients") ? apiEndpoints.client : null,
    apiRequest,
  );
  const { data: interventions } = useSWR<ListResponse<APIintervention>>(
    has("interventions") ? apiEndpoints.interventions : null,
    apiRequest,
  );
  const { data: alertes } = useSWR<ListResponse<Article>>(
    has("stock") ? apiEndpoints.stockAlertes : null,
    apiRequest,
  );
  const { data: users } = useSWR<ListResponse<User>>(
    has("equipes") ? apiEndpoints.allUser : null,
    apiRequest,
  );
  const { data: applicants } = useSWR<ListResponse<Applicant>>(
    has("applicants") ? apiEndpoints.applicants : null,
    apiRequest,
  );

  const today = new Date().toDateString();
  const badges: Record<string, NavBadge | undefined> = {};

  if (prospects) {
    // Nouveaux prospects : personne ne les a encore contactés.
    const count = extractList(prospects).filter((p) => p.statut === StatutProspect.NOUVEAU).length;
    badges.prospects = { count, alert: count > 0 };
  }
  if (contrats) {
    // Devis à finaliser (brouillons) ou à renouveler.
    const count = extractList(contrats).filter(
      (c) => c.statut === StatutContrat.BROUILLON || c.statut === StatutContrat.RENOUVELLEMENT,
    ).length;
    badges.contracts = { count, alert: count > 0 };
  }
  if (clients) {
    badges.clients = { count: extractList(clients).length, alert: false };
  }
  if (interventions) {
    // Interventions prévues aujourd'hui et pas encore terminées.
    const count = extractList(interventions).filter(
      (i) =>
        (i.statut === StatutIntervention.PLANIFIEE || i.statut === StatutIntervention.EN_COURS) &&
        new Date(i.dateHeurePrevue).toDateString() === today,
    ).length;
    badges.interventions = { count, alert: count > 0 };
  }
  if (alertes) {
    const count = extractList(alertes).length;
    badges.stock = { count, alert: count > 0 };
  }
  if (users) {
    badges.equipes = { count: extractList(users).filter((u) => u.isActive).length, alert: false };
  }
  if (applicants) {
    const count = extractList(applicants).filter((a) => a.statut === ApplyStatus.PENDING).length;
    badges.applicants = { count, alert: count > 0 };
  }

  return badges;
}
