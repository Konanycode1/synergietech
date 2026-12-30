import type { InterventionStatut, InterventionType } from "@/types";

export const TYPE_LABEL: Record<InterventionType, string> = {
  INSTALLATION: "Installation",
  MAINTENANCE_PREVENTIVE: "Maintenance préventive",
  DEPANNAGE: "Dépannage",
  CONTROLE_PERIODIQUE: "Contrôle périodique",
};

export const STATUT_STYLE: Record<InterventionStatut, string> = {
  PLANIFIEE: "bg-chart-1/15 text-chart-1 border-chart-1/30",
  EN_COURS: "bg-warning/15 text-warning border-warning/30",
  TERMINEE: "bg-success/15 text-success border-success/30",
  ANNULEE: "bg-muted text-muted-foreground",
};

export const STATUT_LABEL: Record<InterventionStatut, string> = {
  PLANIFIEE: "Planifiée",
  EN_COURS: "En cours",
  TERMINEE: "Terminée",
  ANNULEE: "Annulée",
};
