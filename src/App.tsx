import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/components/AuthProvider";
import { UserRolesProvider } from "@/contexts/UserRolesContext";
import { ReservationsProvider } from "@/contexts/ReservationsContext";
import { AuthDebug } from "@/components/AuthDebug";
import { EventsPage } from "@/components/EventsPage";
import Auth from "@/pages/Auth";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";
import MerchantInvoices from "@/pages/MerchantInvoices";
import MerchantStats from "@/pages/MerchantStats";
import MerchantCommunication from "@/pages/MerchantCommunication";
import MerchantBuyers from "@/pages/MerchantBuyers";
import SeatupAdminDashboard from "@/pages/admin/SeatupAdminDashboard";
import ClubOnboarding from "@/pages/admin/ClubOnboarding";
import CseDetailPage from "@/pages/admin/CseDetailPage";
import OrganizerDetailPage from "@/pages/admin/OrganizerDetailPage";
import MyProfile from "@/pages/MyProfile";
import CseAdminsManagement from "@/pages/CseAdminsManagement";
import Dashboard from "@/pages/Dashboard";
import BeneficiaryHome from "@/pages/BeneficiaryHome";
import { EventDetail } from "@/pages/EventDetail";
import { OrganizerDetail } from "@/pages/OrganizerDetail";
import { OrganizersPage } from "@/pages/OrganizersPage";
import { StadiumsPage } from "@/pages/StadiumsPage";
import { StadiumDetail } from "@/pages/StadiumDetail";
import { TeamDetail } from "@/pages/TeamDetail";
import TeamPage from "@/pages/TeamPage";
import GroupsPage from "@/pages/GroupsPage";
import Index from "./pages/Index";
import Contact from "./pages/Contact";
import NotFound from "./pages/NotFound";
import { DemoSwitcher } from "@/components/DemoSwitcher";

const queryClient = new QueryClient();

/**
 * Détecte si on est sur l'env DÉMO (seatup.fr) vs PROD (seatup.co).
 * Le DemoSwitcher et les fake data ne s'affichent qu'en mode démo.
 * Localhost = démo par défaut pour faciliter le dev.
 */
const isDemoMode = (): boolean => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    host.endsWith('.fr') ||
    host === 'seatup.fr' ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.vercel.app') // preview deployments Vercel
  );
};

const DEMO_MODE = isDemoMode();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <UserRolesProvider>
      <ReservationsProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/organizers" element={<OrganizersPage />} />
            <Route path="/stadiums" element={<StadiumsPage />} />
            <Route path="/event/:id" element={<EventDetail />} />
            <Route path="/organizer/:name" element={<OrganizerDetail />} />
            <Route path="/stadium/:id" element={<StadiumDetail />} />
            <Route path="/team/:id" element={<TeamDetail />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/admin/marchand/factures" element={<MerchantInvoices />} />
            <Route path="/admin/marchand/stats" element={<MerchantStats />} />
            <Route path="/admin/marchand/communication" element={<MerchantCommunication />} />
            <Route path="/admin/marchand/acheteurs" element={<MerchantBuyers />} />
            <Route path="/admin/seatup" element={<SeatupAdminDashboard />} />
            <Route path="/admin/seatup/onboard-club" element={<ClubOnboarding />} />
            <Route path="/admin/seatup/cse/:id" element={<CseDetailPage />} />
            <Route path="/admin/seatup/organizer/:id" element={<OrganizerDetailPage />} />
            <Route path="/mon-profil" element={<MyProfile />} />
            <Route path="/dashboard/cse/admins" element={<CseAdminsManagement />} />
            <Route path="/home" element={<BeneficiaryHome />} />
            <Route path="/team" element={<TeamPage />} />
            <Route path="/groups" element={<GroupsPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          {/* <AuthDebug /> */}
          {/* DemoSwitcher : visible uniquement sur seatup.fr (démo pitch
              prospects) et localhost. Caché sur seatup.co (prod). */}
          {DEMO_MODE && <DemoSwitcher />}
        </BrowserRouter>
      </TooltipProvider>
      </ReservationsProvider>
      </UserRolesProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;