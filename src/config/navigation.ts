export type NavigationIcon =
  | "dashboard"
  | "prospects"
  | "contracts"
  | "invoices"
  | "catalogue"
  | "clients"
  | "interventions"
  | "stock"
  | "team"
  | "applicants"
  | "users"
  | "settings";

export type AppSection = "admin" | "secretaire" | "commercial" | "technicien";

export type NavigationGroup = "Pilotage" | "Commercial" | "Opérations" | "Organisation" | "Compte";

export interface NavigationItem {
  path: string;
  label: string;
  icon: NavigationIcon;
  group: NavigationGroup;
}

export const NAVIGATION_BY_SECTION: Record<AppSection, readonly NavigationItem[]> = {
  admin: [
    { path: "home", label: "Tableau de bord", icon: "dashboard", group: "Pilotage" },
    { path: "prospects", label: "Prospects", icon: "prospects", group: "Commercial" },
    { path: "contracts", label: "Devis", icon: "contracts", group: "Commercial" },
    { path: "factures", label: "Factures", icon: "invoices", group: "Commercial" },
    { path: "catalogue", label: "Catalogue", icon: "catalogue", group: "Commercial" },
    { path: "clients", label: "Clients", icon: "clients", group: "Commercial" },
    { path: "interventions", label: "Interventions", icon: "interventions", group: "Opérations" },
    { path: "stock", label: "Stock", icon: "stock", group: "Opérations" },
    { path: "equipes", label: "Équipe", icon: "team", group: "Organisation" },
    { path: "applicants", label: "Candidatures", icon: "applicants", group: "Organisation" },
    { path: "utilisateurs", label: "Utilisateurs & Rôles", icon: "users", group: "Organisation" },
    { path: "parametres", label: "Paramètres", icon: "settings", group: "Compte" },
  ],
  secretaire: [
    { path: "home", label: "Tableau de bord", icon: "dashboard", group: "Pilotage" },
    { path: "prospects", label: "Prospects", icon: "prospects", group: "Commercial" },
    { path: "contracts", label: "Devis", icon: "contracts", group: "Commercial" },
    { path: "factures", label: "Factures", icon: "invoices", group: "Commercial" },
    { path: "catalogue", label: "Catalogue", icon: "catalogue", group: "Commercial" },
    { path: "clients", label: "Clients", icon: "clients", group: "Commercial" },
    { path: "interventions", label: "Interventions", icon: "interventions", group: "Opérations" },
    { path: "stock", label: "Stock", icon: "stock", group: "Opérations" },
    { path: "parametres", label: "Paramètres", icon: "settings", group: "Compte" },
  ],
  commercial: [
    { path: "home", label: "Tableau de bord", icon: "dashboard", group: "Pilotage" },
    { path: "prospects", label: "Prospects", icon: "prospects", group: "Commercial" },
    { path: "contracts", label: "Devis", icon: "contracts", group: "Commercial" },
    { path: "factures", label: "Factures", icon: "invoices", group: "Commercial" },
    { path: "catalogue", label: "Catalogue", icon: "catalogue", group: "Commercial" },
    { path: "clients", label: "Clients", icon: "clients", group: "Commercial" },
    { path: "stock", label: "Stock", icon: "stock", group: "Opérations" },
    { path: "parametres", label: "Paramètres", icon: "settings", group: "Compte" },
  ],
  technicien: [
    { path: "interventions", label: "Interventions", icon: "interventions", group: "Opérations" },
    { path: "parametres", label: "Paramètres", icon: "settings", group: "Compte" },
  ],
};

export function getAppSection(pathname: string): AppSection {
  if (pathname.startsWith("/secretaire")) return "secretaire";
  if (pathname.startsWith("/commercial")) return "commercial";
  if (pathname.startsWith("/technicien")) return "technicien";
  return "admin";
}
