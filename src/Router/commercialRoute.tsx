import { AppLayout } from "@/components/AppLayout";
import { Dashboard } from "@/routes";
import { ContratsPage } from "@/routes/contrats";
import { FacturesPage } from "@/routes/factures";
import { CataloguePage } from "@/routes/catalogue";
import { ClientsPage } from "@/routes/clients";
import { ProspectsPage } from "@/routes/prospects";
import { StockPage } from "@/routes/stock";
import { ParametresPage } from "@/routes/parametres";
import { Navigate, Route, Routes } from "react-router-dom";

const CommercialRoutes = () => {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="home" replace />} />
        <Route path="home" element={<Dashboard />} />
        <Route path="contracts" element={<ContratsPage />} />
        <Route path="factures" element={<FacturesPage />} />
        <Route path="catalogue" element={<CataloguePage />} />
        <Route path="clients" element={<ClientsPage />} />
        <Route path="prospects" element={<ProspectsPage />} />
        <Route path="stock" element={<StockPage />} />
        <Route path="parametres" element={<ParametresPage />} />
      </Route>
    </Routes>
  );
};
export default CommercialRoutes;
