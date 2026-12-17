/**
 * CseDetailPage — Vue détaillée d'un CSE (back-office SeatUp, V1.1)
 * ─────────────────────────────────────────────────────────────────────────
 * Route : /admin/seatup/cse/:id
 * Protection : seatup_admin only
 *
 * Remplace le modal du dashboard pour avoir une vraie page avec plus de
 * contexte (retour Alex #11 : "quand il y aura plusieurs CSE").
 */

import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  ArrowLeft,
  Building2,
  Users,
  Euro,
  Wallet,
  Mail,
  Loader2,
  ShieldAlert,
  Calendar,
  Eye,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/components/AuthProvider';
import { useUserRoles } from '@/contexts/UserRolesContext';
import { Header } from '@/components/Header';

interface CseData {
  id: string;
  name: string;
  total_budget: number;
  consumed_budget: number;
  created_at: string;
}

interface Beneficiary {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  allocated_budget: number | null;
  consumed_budget: number | null;
  is_activated: boolean;
  last_activity: string | null;
  created_at: string;
}

const CseDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const { hasRole, isLoading: rolesLoading } = useUserRoles();
  const navigate = useNavigate();

  const [cse, setCse] = useState<CseData | null>(null);
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [loading, setLoading] = useState(true);

  const isSeatupAdmin = hasRole('seatup_admin');

  useEffect(() => {
    if (authLoading || rolesLoading) return;
    if (!user) {
      navigate(`/auth?returnTo=/admin/seatup/cse/${id}`);
      return;
    }
    if (!isSeatupAdmin) {
      setLoading(false);
      return;
    }
    if (!id) {
      setLoading(false);
      return;
    }
    (async () => {
      setLoading(true);
      const { data: cseData } = await supabase
        .from('cse_companies')
        .select('id, name, total_budget, consumed_budget, created_at')
        .eq('id', id)
        .maybeSingle();
      setCse(cseData as CseData | null);

      const { data: bens } = await supabase
        .from('profiles')
        .select('id, email, first_name, last_name, allocated_budget, consumed_budget, is_activated, last_activity, created_at')
        .eq('cse_company_id', id)
        .eq('role', 'beneficiary')
        .is('deleted_at', null)
        .order('created_at', { ascending: false });
      setBeneficiaries((bens ?? []) as Beneficiary[]);

      setLoading(false);
    })();
  }, [id, user, isSeatupAdmin, authLoading, rolesLoading, navigate]);

  if (authLoading || rolesLoading || loading) {
    return (
      <>
        <Header />
        <div className="min-h-screen pt-24 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </>
    );
  }

  if (!isSeatupAdmin) {
    return (
      <>
        <Header />
        <div className="min-h-screen pt-24 flex items-center justify-center p-4">
          <Card className="max-w-md">
            <CardHeader className="text-center">
              <div className="mx-auto w-14 h-14 rounded-full bg-destructive/10 flex items-center justify-center mb-2">
                <ShieldAlert className="h-7 w-7 text-destructive" />
              </div>
              <CardTitle>Accès refusé</CardTitle>
              <CardDescription>Seuls les super admins SeatUp peuvent accéder à cette page.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="hero" className="w-full" onClick={() => navigate('/')}>Retour à l'accueil</Button>
            </CardContent>
          </Card>
        </div>
      </>
    );
  }

  if (!cse) {
    return (
      <>
        <Header />
        <div className="min-h-screen pt-24 flex items-center justify-center p-4">
          <Card className="max-w-md">
            <CardHeader>
              <CardTitle>CSE introuvable</CardTitle>
              <CardDescription>Ce CSE n'existe pas ou a été supprimé.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="hero" className="w-full" onClick={() => navigate('/admin/seatup')}>
                Retour au back-office
              </Button>
            </CardContent>
          </Card>
        </div>
      </>
    );
  }

  const activeCount = beneficiaries.filter((b) => b.is_activated).length;
  const totalAllocated = beneficiaries.reduce((sum, b) => sum + (b.allocated_budget ?? 0), 0);
  const totalConsumed = beneficiaries.reduce((sum, b) => sum + (b.consumed_budget ?? 0), 0);

  return (
    <>
      <Header />
      <div className="min-h-screen pt-24 pb-12 bg-gray-50">
        <div className="container mx-auto px-4 space-y-6">
          <Button variant="ghost" size="sm" onClick={() => navigate('/admin/seatup')} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Retour au back-office
          </Button>

          <div className="flex items-start justify-between flex-wrap gap-3">
            <div>
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 bg-gradient-primary rounded-full flex items-center justify-center text-white">
                  <Building2 className="h-7 w-7" />
                </div>
                <div>
                  <h1 className="text-3xl font-monument text-brand">{cse.name}</h1>
                  <p className="text-sm text-muted-foreground">
                    Créé le {new Date(cse.created_at).toLocaleDateString('fr-FR')}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* ─── KPIs ────────────────────────────────── */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-primary mb-2"><Users className="h-5 w-5" /></div>
                <div className="text-2xl font-monument font-bold">{beneficiaries.length}</div>
                <div className="text-xs text-muted-foreground mt-1">Bénéficiaires</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-green-600 mb-2"><Users className="h-5 w-5" /></div>
                <div className="text-2xl font-monument font-bold">{activeCount}</div>
                <div className="text-xs text-muted-foreground mt-1">Actifs</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-primary mb-2"><Wallet className="h-5 w-5" /></div>
                <div className="text-2xl font-monument font-bold">{Math.round(cse.total_budget)}€</div>
                <div className="text-xs text-muted-foreground mt-1">Budget alloué</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-orange-600 mb-2"><Euro className="h-5 w-5" /></div>
                <div className="text-2xl font-monument font-bold">{Math.round(cse.consumed_budget)}€</div>
                <div className="text-xs text-muted-foreground mt-1">Consommé</div>
              </CardContent>
            </Card>
          </div>

          {/* ─── Liste bénéficiaires ───────────────── */}
          <Card>
            <CardHeader>
              <CardTitle className="font-monument">Bénéficiaires du CSE ({beneficiaries.length})</CardTitle>
              <CardDescription>
                Vue détaillée des salariés rattachés à ce CSE. Total alloué : {Math.round(totalAllocated)}€ · Total consommé : {Math.round(totalConsumed)}€
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nom</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead className="text-right">Budget</TableHead>
                    <TableHead className="text-right">Consommé</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead className="text-right">Ajout</TableHead>
                    <TableHead className="text-right">Dernière activité</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {beneficiaries.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                        Aucun bénéficiaire rattaché à ce CSE
                      </TableCell>
                    </TableRow>
                  )}
                  {beneficiaries.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-medium">
                        {b.first_name} {b.last_name}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{b.email}</TableCell>
                      <TableCell className="text-right">{Math.round(b.allocated_budget ?? 0)}€</TableCell>
                      <TableCell className="text-right">{Math.round(b.consumed_budget ?? 0)}€</TableCell>
                      <TableCell>
                        {b.is_activated ? (
                          <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Actif</Badge>
                        ) : (
                          <Badge variant="outline">Inactif</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">
                        {new Date(b.created_at).toLocaleDateString('fr-FR')}
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">
                        {b.last_activity ? new Date(b.last_activity).toLocaleDateString('fr-FR') : 'Jamais'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
};

export default CseDetailPage;
