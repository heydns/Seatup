import React, { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { useUserRoles } from '@/contexts/UserRolesContext';
import { Navigate } from 'react-router-dom';
import CSEAdminDashboard from '@/components/dashboards/CSEAdminDashboard';
import OrganizerAdminDashboard from '@/components/dashboards/OrganizerAdminDashboard';
import { Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';

/**
 * Dashboard — router par rôle actif
 * ─────────────────────────────────────────────────────────────────────────
 * V1 : utilise `activeRole` du UserRolesContext (nouveau système multi-rôles)
 * et PAS `userProfile.role` (ancien système mono-rôle).
 *
 * Fallback : si pas de activeRole (user sans user_roles mais avec profile.role
 * défini), on utilise l'ancien `userProfile.role` pour ne pas casser les users
 * historiques du MVP.
 */
const Dashboard = () => {
  const { user, userProfile, loading: authLoading } = useAuth();
  const { activeRole, isLoading: rolesLoading } = useUserRoles();

  // Timeout : si le profile n'est pas chargé après 5s on affiche une erreur
  // claire avec actions au lieu de bloquer indéfiniment
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (user && !userProfile && !authLoading) {
      const t = setTimeout(() => setTimedOut(true), 5000);
      return () => clearTimeout(t);
    }
    setTimedOut(false);
  }, [user, userProfile, authLoading]);

  if (authLoading || rolesLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (!userProfile) {
    // Avant 5s : simple loader
    if (!timedOut) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-8">
          <div className="text-center max-w-md">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
            <p className="text-muted-foreground mb-4">
              Chargement de votre profil…
            </p>
          </div>
        </div>
      );
    }
    // Après 5s : erreur claire + actions (reload / logout)
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-8">
        <div className="text-center max-w-md space-y-4">
          <AlertCircle className="h-12 w-12 text-amber-500 mx-auto" />
          <h1 className="text-xl font-semibold">Profil introuvable</h1>
          <p className="text-sm text-muted-foreground">
            Votre session est bien active ({user.email}) mais aucun profil n'est
            lié à ce compte. Cela peut arriver si votre profil a été supprimé
            ou si une migration a échoué.
          </p>
          <div className="flex gap-2 justify-center pt-2">
            <Button variant="outline" onClick={() => window.location.reload()}>
              Recharger
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                await supabase.auth.signOut();
                window.location.href = '/auth';
              }}
            >
              Me déconnecter
            </Button>
          </div>
          <p className="text-xs text-muted-foreground pt-4">
            Si le problème persiste, contacte Kenzo avec un screenshot de la
            console (F12 → Console).
          </p>
        </div>
      </div>
    );
  }

  // Priorité V1 : activeRole (nouveau système multi-rôles)
  // Fallback : userProfile.role (ancien système, pour compat MVP)
  const roleType = activeRole?.role_type ?? userProfile.role;

  switch (roleType) {
    case 'beneficiary':
      return <Navigate to="/home" replace />;
    case 'cse_admin':
      return <CSEAdminDashboard />;
    case 'organizer_admin':
      return <OrganizerAdminDashboard />;
    case 'seatup_admin':
      return <Navigate to="/admin/seatup" replace />;
    default:
      return <Navigate to="/auth" replace />;
  }
};

export default Dashboard;
