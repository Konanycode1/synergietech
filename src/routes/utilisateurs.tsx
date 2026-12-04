import { useMemo, useState } from "react";
import {
  Copy,
  KeyRound,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { NAVIGATION_BY_SECTION, type AppSection } from "@/config/navigation";
import { useEquipeActions, useUsers } from "@/features/equipe/api/use-equipe";
import { RoleSTS } from "@/features/interface/enum";
import type { User } from "@/features/interface/user.type";
import { getApiErrorMessage } from "@/lib/api/client";
import { copyPassword, generatePassword } from "@/lib/password";
import {
  type Editing,
  ROLE_LABEL,
  ROLE_STYLE,
  initials,
  isEquipeRole,
} from "@/features/equipe/roles";
import { MembreDialog } from "@/routes/equipe";

const ALL_LABEL: Record<RoleSTS, string> = {
  ...ROLE_LABEL,
  [RoleSTS.SUPERADMIN]: "Super administrateur",
  [RoleSTS.USER]: "Utilisateur",
};

/** Matrice des rôles : les modules viennent du menu réel, elle reste donc à jour toute seule. */
const ROLE_MATRIX: { role: RoleSTS; section: AppSection; description: string }[] = [
  {
    role: RoleSTS.SUPERADMIN,
    section: "admin",
    description:
      "Accès complet à toutes les consoles (admin, secrétariat, commercial, technicien).",
  },
  {
    role: RoleSTS.ADMIN,
    section: "admin",
    description: "Pilote l'activité : commercial, opérations, équipe et comptes utilisateurs.",
  },
  {
    role: RoleSTS.SECRETAIRE,
    section: "secretaire",
    description: "Suit les prospects, prépare les devis, gère les clients et le stock.",
  },
  {
    role: RoleSTS.COMMERCIAL,
    section: "commercial",
    description: "Suit ses prospects, établit les devis et consulte le stock disponible.",
  },
  {
    role: RoleSTS.TECHNICIEN,
    section: "technicien",
    description: "Consulte ses interventions sur le terrain et rédige ses rapports.",
  },
];

function roleStyle(role: RoleSTS) {
  if (isEquipeRole(role)) return ROLE_STYLE[role];
  return "bg-foreground/10 text-foreground border-foreground/20";
}

function formatLastLogin(value?: string | null) {
  if (value === undefined) return null; // l'API ne renvoie pas encore ce champ
  if (!value) return "Jamais connecté";
  return new Date(value).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function UtilisateursPage() {
  const { users, isLoading } = useUsers();
  const { updateMembre } = useEquipeActions();
  const [editing, setEditing] = useState<Editing>(null);
  const [resetting, setResetting] = useState<User | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const stats = useMemo(
    () => ({
      total: users.length,
      actifs: users.filter((u) => u.isActive).length,
      suspendus: users.filter((u) => !u.isActive).length,
      admins: users.filter((u) => u.role === RoleSTS.ADMIN || u.role === RoleSTS.SUPERADMIN).length,
    }),
    [users],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fr-FR");
    if (!query) return users;
    return users.filter((u) =>
      [u.name ?? "", u.email, u.phone ?? "", ALL_LABEL[u.role] ?? ""].some((value) =>
        value.toLocaleLowerCase("fr-FR").includes(query),
      ),
    );
  }, [search, users]);

  const countByRole = (role: RoleSTS) => users.filter((u) => u.role === role).length;

  const toggleActive = async (user: User, isActive: boolean) => {
    setPendingId(user.id);
    try {
      await updateMembre(user.id, { isActive });
      toast.success(`${user.name ?? user.email} ${isActive ? "réactivé" : "suspendu"}`);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "La mise à jour du compte a échoué."));
    } finally {
      setPendingId(null);
    }
  };

  return (
    <div className="p-6 lg:p-8">
      <PageHeader
        title="Utilisateurs & Rôles"
        subtitle="Comptes d'accès à la console, statut de connexion et droits de chaque rôle"
        actions={
          <Button onClick={() => setEditing({ mode: "create", role: RoleSTS.COMMERCIAL })}>
            <Plus className="mr-1.5 h-4 w-4" /> Nouvel utilisateur
          </Button>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={Users} label="Comptes" value={stats.total} />
        <StatTile icon={UserCheck} label="Actifs" value={stats.actifs} />
        <StatTile
          icon={UserX}
          label="Suspendus"
          value={stats.suspendus}
          alert={stats.suspendus > 0}
        />
        <StatTile icon={ShieldCheck} label="Administrateurs" value={stats.admins} />
      </div>

      <Card className="mb-6">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <CardTitle className="text-base">Comptes</CardTitle>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Nom, e-mail, téléphone, rôle…"
              className="pl-8"
            />
          </div>
        </CardHeader>
        <CardContent className="divide-y divide-border p-0">
          {isLoading && <p className="px-6 py-4 text-sm text-muted-foreground">Chargement…</p>}
          {!isLoading && filtered.length === 0 && (
            <p className="px-6 py-4 text-sm text-muted-foreground">Aucun compte trouvé.</p>
          )}
          {filtered.map((user) => {
            const editable = isEquipeRole(user.role);
            const lastLogin = formatLastLogin(user.lastLoginAt);
            return (
              <div
                key={user.id}
                className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                    {initials(user.name ?? user.email)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{user.name ?? "Sans nom"}</span>
                      <Badge variant="outline" className={roleStyle(user.role)}>
                        {ALL_LABEL[user.role] ?? user.role}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={
                          user.isActive
                            ? "border-success/30 bg-success/10 text-success"
                            : "border-warning/30 bg-warning/15 text-warning"
                        }
                      >
                        {user.isActive ? "Actif" : "Suspendu"}
                      </Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5" /> {user.email}
                      </span>
                      {user.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5" /> {user.phone}
                        </span>
                      )}
                      {lastLogin && (
                        <span>
                          Dernière connexion :{" "}
                          <strong className="font-medium text-foreground">{lastLogin}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {editable ? (
                  <div className="flex items-center gap-2 sm:shrink-0">
                    <label className="mr-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <Switch
                        checked={user.isActive}
                        disabled={pendingId === user.id}
                        onCheckedChange={(checked) => void toggleActive(user, checked)}
                        aria-label={user.isActive ? "Suspendre le compte" : "Réactiver le compte"}
                      />
                      {user.isActive ? "Actif" : "Suspendu"}
                    </label>
                    <Button variant="outline" size="sm" onClick={() => setResetting(user)}>
                      <KeyRound className="mr-1.5 h-3.5 w-3.5" /> Mot de passe
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => setEditing({ mode: "edit", membre: user })}
                      aria-label={`Modifier ${user.name ?? user.email}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground sm:shrink-0">Compte protégé</span>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Matrice des rôles & modules autorisés</CardTitle>
          <p className="text-sm text-muted-foreground">
            Chaque rôle détermine les onglets visibles dans la console. Les droits d'écriture sont
            vérifiés par l'API.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {ROLE_MATRIX.map(({ role, section, description }) => {
            const modules = NAVIGATION_BY_SECTION[section]
              .filter((item) => role === RoleSTS.SUPERADMIN || item.path !== "utilisateurs")
              .map((item) => item.label);
            return (
              <div
                key={role}
                className="flex flex-col justify-between rounded-lg border border-border bg-muted/30 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className={roleStyle(role)}>
                      {ALL_LABEL[role]}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {countByRole(role)} compte{countByRole(role) > 1 ? "s" : ""} ·{" "}
                      {modules.length} module{modules.length > 1 ? "s" : ""}
                    </span>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-1 border-t border-border pt-3">
                  {modules.map((label) => (
                    <span
                      key={label}
                      className="rounded-md border border-border bg-background px-2 py-0.5 text-[10px] font-medium"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        {editing && <MembreDialog editing={editing} onClose={() => setEditing(null)} />}
      </Dialog>

      <Dialog open={!!resetting} onOpenChange={(open) => !open && setResetting(null)}>
        {resetting && <ResetPasswordDialog user={resetting} onClose={() => setResetting(null)} />}
      </Dialog>
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  alert = false,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  alert?: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between p-4">
        <div>
          <div className="text-xs text-muted-foreground">{label}</div>
          <div className={`mt-1 text-2xl font-semibold ${alert ? "text-warning" : ""}`}>
            {value}
          </div>
        </div>
        <Icon className="h-5 w-5 text-muted-foreground" />
      </CardContent>
    </Card>
  );
}

/** Réinitialisation : génère un mot de passe, l'affiche, le copie, puis l'enregistre. */
function ResetPasswordDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const { updateMembre } = useEquipeActions();
  const [password, setPassword] = useState(() => generatePassword());
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (password.length < 6) {
      toast.error("Le mot de passe doit contenir au moins 6 caractères.");
      return;
    }
    setSaving(true);
    try {
      await updateMembre(user.id, { password });
      await copyPassword(password);
      toast.success(`Mot de passe de ${user.name ?? user.email} réinitialisé`);
      onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "La réinitialisation a échoué."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>Réinitialiser le mot de passe</DialogTitle>
        <DialogDescription>
          Nouveau mot de passe pour {user.name ?? user.email}. Il sera copié dans le presse-papiers
          à l'enregistrement : transmettez-le à la personne concernée.
        </DialogDescription>
      </DialogHeader>
      <div className="flex gap-2">
        <Input
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="font-mono"
          aria-label="Nouveau mot de passe"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => void copyPassword(password)}
          aria-label="Copier le mot de passe"
        >
          <Copy className="h-4 w-4" />
        </Button>
      </div>
      <button
        type="button"
        className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-primary hover:underline"
        onClick={() => setPassword(generatePassword())}
      >
        <KeyRound className="h-3 w-3" /> Générer un autre
      </button>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Annuler
        </Button>
        <Button onClick={() => void save()} disabled={saving}>
          {saving ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
