import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useLocation } from "react-router-dom";
import { getAppSection } from "@/config/navigation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { FieldError } from "@/components/PhoneField";
import { getApiErrorMessage } from "@/lib/api/client";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Building2, Mail, MapPin, Phone, Search, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useClients, useClientActions } from "@/features/clients/api/use-client";
import { entrepriseClient } from "@/features/clients/nom";
import type { Client } from "@/features/interface/client.type";
import { DialogTrigger } from "@radix-ui/react-dialog";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const formatDate = (value?: string | null) => {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
};

const facultatif = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value) => value === "" || value.length >= 2, "Au moins 2 caractères")
    .optional();

const clientFormSchema = z.object({
  // `name` côté API : le client lui-même, particulier ou entreprise.
  name: z.string().trim().min(2, "Au moins 2 caractères").max(120),
  apporteurAffaires: facultatif(120),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email("E-mail invalide").optional().or(z.literal("")),
  address: z.string().trim().max(255).optional(),
});

type ClientFormValues = z.infer<typeof clientFormSchema>;

/** Création (sans `client`) ou modification d'un client existant. */
function ClientDialog({ client, onClose }: { client?: Client; onClose: () => void }) {
  const { addClient, updateClient } = useClientActions();
  const isEdit = !!client;
  const {
    control,
    clearErrors,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ClientFormValues>({
    resolver: zodResolver(clientFormSchema),
    defaultValues: {
      name: client?.name ?? "",
      apporteurAffaires: client?.apporteurAffaires ?? "",
      phone: client?.phone ?? "",
      email: client?.email ?? "",
      address: client?.address ?? "",
    },
  });

  const submit = async (values: ClientFormValues) => {
    clearErrors("root.server");
    try {
      if (client) {
        await updateClient(client.id, {
          name: values.name,
          apporteurAffaires: values.apporteurAffaires || null,
          phone: values.phone || null,
          email: values.email || null,
          address: values.address || null,
        });
        toast.success("Client modifié");
      } else {
        await addClient({
          name: values.name,
          apporteurAffaires: values.apporteurAffaires || undefined,
          phone: values.phone || undefined,
          email: values.email || undefined,
          address: values.address || undefined,
        });
        toast.success("Client ajouté");
      }
      onClose();
    } catch (error) {
      const message = getApiErrorMessage(
        error,
        isEdit ? "La modification du client a échoué." : "L'ajout du client a échoué.",
      );
      setError("root.server", { type: "server", message });
      toast.error(message);
    }
  };

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{isEdit ? "Modifier le client" : "Nouveau client"}</DialogTitle>
      </DialogHeader>
      <form onSubmit={handleSubmit(submit)} className="grid gap-3">
        <div>
          <Label>Nom / Entreprise *</Label>
          <Controller
            name="name"
            control={control}
            render={({ field }) => (
              <Input
                {...field}
                autoFocus
                placeholder="Particulier ou société"
                aria-invalid={!!errors.name}
              />
            )}
          />
          <FieldError message={errors.name?.message} />
        </div>
        <div>
          <Label>Apporteur d'affaires</Label>
          <Controller
            name="apporteurAffaires"
            control={control}
            render={({ field }) => (
              <Input
                {...field}
                placeholder="Personne qui a amené le client"
                aria-invalid={!!errors.apporteurAffaires}
              />
            )}
          />
          <FieldError message={errors.apporteurAffaires?.message} />
        </div>
        <div>
          <Label>Téléphone</Label>
          <Controller
            name="phone"
            control={control}
            render={({ field }) => <Input {...field} aria-invalid={!!errors.phone} />}
          />
          <FieldError message={errors.phone?.message} />
        </div>
        <div>
          <Label>Email</Label>
          <Controller
            name="email"
            control={control}
            render={({ field }) => <Input {...field} type="email" aria-invalid={!!errors.email} />}
          />
          <FieldError message={errors.email?.message} />
        </div>
        <div>
          <Label>Adresse</Label>
          <Controller
            name="address"
            control={control}
            render={({ field }) => <Input {...field} aria-invalid={!!errors.address} />}
          />
          <FieldError message={errors.address?.message} />
        </div>
        <FieldError message={errors.root?.server?.message} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? isEdit
                ? "Enregistrement..."
                : "Ajout..."
              : isEdit
                ? "Enregistrer"
                : "Ajouter"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function ClientsPage() {
  const { clients, error, mutate, isLoading } = useClients();
  const [search, setSearch] = useState("");
  const [openNew, setOpenNew] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [deleting, setDeleting] = useState<Client | null>(null);
  const [suppressionEnCours, setSuppressionEnCours] = useState(false);
  const { removeClient } = useClientActions();
  // L'API réserve la suppression à l'admin (et au super admin).
  const peutSupprimer = getAppSection(useLocation().pathname) === "admin";

  const supprimer = async () => {
    if (!deleting) return;
    setSuppressionEnCours(true);
    try {
      await removeClient(deleting.id);
      toast.success(`${deleting.name} a été supprimé`);
      setDeleting(null);
    } catch (err) {
      // 409 : le client a des devis ou des interventions, l'API explique lesquels.
      toast.error(getApiErrorMessage(err, "La suppression du client a échoué."));
    } finally {
      setSuppressionEnCours(false);
    }
  };

  const filteredClients = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fr");
    if (!query) return clients;

    return clients.filter((client) =>
      [
        client.name,
        entrepriseClient(client),
        client.apporteurAffaires,
        client.email,
        client.phone,
        client.address,
      ].some((value) => value?.toLocaleLowerCase("fr").includes(query)),
    );
  }, [clients, search]);

  return (
    <div className="p-6 lg:p-8">
      <PageHeader
        title="Clients"
        subtitle="Consultez et recherchez les clients de Synergie Tech Solutions"
        actions={
          <Dialog open={openNew} onOpenChange={setOpenNew}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-1.5" /> Nouveau client
              </Button>
            </DialogTrigger>
            {openNew && <ClientDialog onClose={() => setOpenNew(false)} />}
          </Dialog>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Nom, apporteur, téléphone, e-mail…"
            className="pl-9"
          />
        </div>
        <Badge variant="outline" className="w-fit">
          <Users className="mr-1.5 h-3.5 w-3.5" />
          {clients.length} client{clients.length > 1 ? "s" : ""}
        </Badge>
      </div>

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertTitle>Chargement impossible</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>Les clients n’ont pas pu être récupérés depuis l’API.</span>
            <Button variant="outline" size="sm" onClick={() => void mutate()}>
              Réessayer
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nom / Entreprise</TableHead>
              <TableHead>Apporteur d'affaires</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Adresse</TableHead>
              <TableHead>Origine</TableHead>
              <TableHead>Créé le</TableHead>
              <TableHead className={peutSupprimer ? "w-24" : "w-12"}>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading &&
              Array.from({ length: 5 }).map((_, index) => (
                <TableRow key={index}>
                  {Array.from({ length: 7 }).map((__, cellIndex) => (
                    <TableCell key={cellIndex}>
                      <Skeleton className="h-5 w-full max-w-40" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}

            {!isLoading &&
              filteredClients.map((client) => (
                <TableRow key={client.id}>
                  <TableCell>
                    <div className="font-medium">{client.name}</div>
                    {/* Ancienne saisie : l'entreprise était un champ à part. */}
                    {entrepriseClient(client) && entrepriseClient(client) !== client.name && (
                      <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                        <Building2 className="h-3 w-3" />
                        {entrepriseClient(client)}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {client.apporteurAffaires || <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1 text-xs">
                      {client.phone && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="h-3 w-3 text-muted-foreground" />
                          {client.phone}
                        </div>
                      )}
                      {client.email && (
                        <div className="flex items-center gap-1.5">
                          <Mail className="h-3 w-3 text-muted-foreground" />
                          {client.email}
                        </div>
                      )}
                      {!client.phone && !client.email && (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {client.address ? (
                      <div className="flex max-w-xs items-start gap-1.5 text-xs">
                        <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
                        {client.address}
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {client.prospectId ? (
                      <Badge variant="outline">Prospect converti</Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">Ajout direct</span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDate(client.createdAt)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setEditing(client)}
                      aria-label={`Modifier ${client.name}`}
                      title="Modifier"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    {peutSupprimer && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleting(client)}
                        aria-label={`Supprimer ${client.name}`}
                        title="Supprimer"
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>

        {!isLoading && !error && filteredClients.length === 0 && (
          <div className="grid min-h-48 place-items-center px-4 text-center">
            <div>
              <Users className="mx-auto h-8 w-8 text-muted-foreground/60" />
              <p className="mt-3 text-sm font-medium">
                {search ? "Aucun client ne correspond à la recherche" : "Aucun client enregistré"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {search
                  ? "Essayez avec un autre nom, numéro ou e-mail."
                  : "Les clients retournés par l’API apparaîtront ici."}
              </p>
            </div>
          </div>
        )}
      </Card>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        {editing && (
          <ClientDialog key={editing.id} client={editing} onClose={() => setEditing(null)} />
        )}
      </Dialog>

      <AlertDialog
        open={!!deleting}
        onOpenChange={(open) => !open && !suppressionEnCours && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer {deleting?.name} ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est définitive. Un client qui a des devis ou des interventions ne peut
              pas être supprimé.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={suppressionEnCours}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={suppressionEnCours}
              onClick={(event) => {
                event.preventDefault();
                void supprimer();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {suppressionEnCours ? "Suppression..." : "Supprimer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
