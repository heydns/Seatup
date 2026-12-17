/**
 * OrganizerDetailPage — Vue détaillée d'un Organisateur (back-office, V1.1)
 * ─────────────────────────────────────────────────────────────────────────
 * Route : /admin/seatup/organizer/:id
 * Protection : seatup_admin only
 */

import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Ticket,
  Euro,
  TrendingUp,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/components/AuthProvider';
import { useUserRoles } from '@/contexts/UserRolesContext';
import { Header } from '@/components/Header';

interface OrganizerData {
  id: string;
  name: string;
  sport: string | null;
  city: string | null;
  description: string | null;
  logo_url: string | null;
}

interface EventRow {
  id: string;
  title: string;
  event_date: string;
  sport: string;
  our_price: number;
  original_price: number;
  total_tickets: number;
  sold_tickets: number;
  is_published: boolean;
  mode_distribution: string;
}

const OrganizerDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const { hasRole, isLoading: rolesLoading } = useUserRoles();
  const navigate = useNavigate();

  const [organizer, setOrganizer] = useState<OrganizerData | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);

  const isSeatupAdmin = hasRole('seatup_admin');

  useEffect(() => {
    if (authLoading || rolesLoading) return;
    if (!user) {
      navigate(`/auth?returnTo=/admin/seatup/organizer/${id}`);
      return;
    }
    if (!isSeatupAdmin || !id) {
      setLoading(false);
      return;
    }
    (async () => {
      setLoading(true);
      const { data: orgData } = await supabase
        .from('organizers')
        .select('id, name, organization_name, sport, city, description, logo_url')
        .eq('id', id)
        .maybeSingle();

      if (orgData) {
        setOrganizer({
          id: orgData.id,
          name: orgData.name ?? orgData.organization_name ?? 'Club inconnu',
          sport: orgData.sport ?? null,
          city: orgData.city ?? null,
          description: orgData.description ?? null,
          logo_url: orgData.logo_url ?? null,
        });
      }

      const { data: eventsData } = await supabase
        .from('events')
        .select('id, title, event_date, sport, our_price, original_price, total_tickets, sold_tickets, is_published, mode_distribution')
        .eq('organizer_id', id)
        .order('event_date', { ascending: false });
      setEvents((eventsData ?? []) as EventRow[]);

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

  if (!organizer) {
    return (
      <>
        <Header />
        <div className="min-h-screen pt-24 flex items-center justify-center p-4">
          <Card className="max-w-md">
            <CardHeader>
              <CardTitle>Organisateur introuvable</CardTitle>
              <CardDescription>Ce club n'existe pas ou a été supprimé.</CardDescription>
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

  const ticketsSold = events.reduce((sum, e) => sum + (e.sold_tickets ?? 0), 0);
  const revenue = events.reduce((sum, e) => sum + (e.sold_tickets ?? 0) * (e.our_price ?? 0), 0);
  const publishedCount = events.filter((e) => e.is_published).length;

  return (
    <>
      <Header />
      <div className="min-h-screen pt-24 pb-12 bg-gray-50">
        <div className="container mx-auto px-4 space-y-6">
          <Button variant="ghost" size="sm" onClick={() => navigate('/admin/seatup')} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Retour au back-office
          </Button>

          <div className="flex items-start gap-4">
            {organizer.logo_url ? (
              <img src={organizer.logo_url} alt={organizer.name} className="w-20 h-20 rounded-xl object-cover bg-white border" />
            ) : (
              <div className="w-20 h-20 bg-gradient-primary rounded-xl flex items-center justify-center text-white">
                <Building2 className="h-10 w-10" />
              </div>
            )}
            <div className="flex-1">
              <h1 className="text-3xl font-monument text-brand">{organizer.name}</h1>
              <div className="flex items-center gap-2 mt-2 text-sm text-muted-foreground">
                {organizer.sport && <Badge variant="outline">{organizer.sport}</Badge>}
                {organizer.city && <span>• {organizer.city}</span>}
              </div>
              {organizer.description && (
                <p className="text-sm text-muted-foreground mt-2 max-w-2xl">{organizer.description}</p>
              )}
            </div>
          </div>

          {/* ─── KPIs ───────────────────────────────── */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-primary mb-2"><Calendar className="h-5 w-5" /></div>
                <div className="text-2xl font-monument font-bold">{events.length}</div>
                <div className="text-xs text-muted-foreground mt-1">Événements</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-green-600 mb-2"><Calendar className="h-5 w-5" /></div>
                <div className="text-2xl font-monument font-bold">{publishedCount}</div>
                <div className="text-xs text-muted-foreground mt-1">Publiés</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-brand mb-2"><Ticket className="h-5 w-5" /></div>
                <div className="text-2xl font-monument font-bold">{ticketsSold}</div>
                <div className="text-xs text-muted-foreground mt-1">Billets vendus</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-orange-600 mb-2"><Euro className="h-5 w-5" /></div>
                <div className="text-2xl font-monument font-bold">{Math.round(revenue)}€</div>
                <div className="text-xs text-muted-foreground mt-1">CA réalisé</div>
              </CardContent>
            </Card>
          </div>

          {/* ─── Liste événements ───────────────────── */}
          <Card>
            <CardHeader>
              <CardTitle className="font-monument">Événements du club ({events.length})</CardTitle>
              <CardDescription>Tous les events organisés par ce club (passés et futurs).</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Titre</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Sport</TableHead>
                    <TableHead className="text-right">Prix</TableHead>
                    <TableHead className="text-right">Stock</TableHead>
                    <TableHead className="text-right">Vendus</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Mode</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {events.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                        Aucun événement pour ce club
                      </TableCell>
                    </TableRow>
                  )}
                  {events.map((ev) => (
                    <TableRow key={ev.id}>
                      <TableCell className="font-medium max-w-xs truncate">{ev.title}</TableCell>
                      <TableCell className="text-xs">{new Date(ev.event_date).toLocaleDateString('fr-FR')}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{ev.sport}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className="font-medium">{Math.round(ev.our_price)}€</span>
                        {ev.original_price && ev.original_price !== ev.our_price && (
                          <span className="text-xs line-through text-muted-foreground ml-1">{Math.round(ev.original_price)}€</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">{ev.total_tickets}</TableCell>
                      <TableCell className="text-right">{ev.sold_tickets}</TableCell>
                      <TableCell>
                        {ev.is_published ? (
                          <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Publié</Badge>
                        ) : (
                          <Badge variant="outline">Brouillon</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-muted-foreground">
                          {ev.mode_distribution === 'checkout_seatup' ? 'SeatUp' :
                           ev.mode_distribution === 'checkout_external' ? 'Externe' : 'Manuel'}
                        </span>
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

export default OrganizerDetailPage;
