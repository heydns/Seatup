/**
 * CseAdminsManagement — Gestion des admins CSE (V1.1)
 * ─────────────────────────────────────────────────────────────────────────
 * Suite au retour Alex #4 : "qui peut modifier le niveau ?"
 *
 * Permet à un cse_admin HIGH de :
 *   - Voir la liste des admins actuels de son CSE (avec leur niveau)
 *   - Ajouter un nouvel admin (créer compte + user_role)
 *   - Changer le niveau d'un admin existant (high / low / lecteur)
 *   - Retirer les droits d'admin
 *
 * Route : /dashboard/cse/admins — accessible uniquement si rôle cse_admin high
 */

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  ArrowLeft,
  UserPlus,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  Crown,
  Eye,
  Settings,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/components/AuthProvider';
import { useUserRoles } from '@/contexts/UserRolesContext';
import { useHasPermission } from '@/hooks/useHasPermission';
import { Header } from '@/components/Header';
import { toast } from 'sonner';

interface AdminRow {
  user_role_id: string;
  user_id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  cse_role: 'high' | 'low' | 'lecteur';
  created_at: string;
}

type CseLevel = 'high' | 'low' | 'lecteur';

const levelLabel = (lvl: CseLevel): string => {
  switch (lvl) {
    case 'high': return 'Admin complet';
    case 'low': return 'Gestionnaire';
    case 'lecteur': return 'Lecteur';
  }
};

const levelIcon = (lvl: CseLevel) => {
  switch (lvl) {
    case 'high': return <Crown className="h-3 w-3" />;
    case 'low': return <Settings className="h-3 w-3" />;
    case 'lecteur': return <Eye className="h-3 w-3" />;
  }
};

const levelColor = (lvl: CseLevel): string => {
  switch (lvl) {
    case 'high': return 'bg-purple-100 text-purple-800 hover:bg-purple-100';
    case 'low': return 'bg-blue-100 text-blue-800 hover:bg-blue-100';
    case 'lecteur': return 'bg-gray-100 text-gray-700 hover:bg-gray-100';
  }
};

const CseAdminsManagement = () => {
  const { user, loading: authLoading } = useAuth();
  const { activeRole, isLoading: rolesLoading } = useUserRoles();
  const canManageAdmins = useHasPermission('cse:manage_admins');
  const navigate = useNavigate();

  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);

  // Form new admin
  const [newEmail, setNewEmail] = useState('');
  const [newFirstName, setNewFirstName] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [newLevel, setNewLevel] = useState<CseLevel>('low');
  const [adding, setAdding] = useState(false);

  const cseId = activeRole?.role_type === 'cse_admin' ? activeRole.org_id : null;

  useEffect(() => {
    if (authLoading || rolesLoading) return;
    if (!user) {
      navigate('/auth?returnTo=/dashboard/cse/admins');
      return;
    }
    if (!canManageAdmins || !cseId) {
      setLoading(false);
      return;
    }
    loadAdmins();
  }, [user, authLoading, rolesLoading, canManageAdmins, cseId, navigate]);

  const loadAdmins = async () => {
    if (!cseId) return;
    setLoading(true);
    try {
      // Fetch tous les user_roles cse_admin pour ce CSE
      const { data: userRoles } = await supabase
        .from('user_roles')
        .select('id, user_id, cse_role, created_at')
        .eq('role_type', 'cse_admin')
        .eq('org_id', cseId)
        .is('deleted_at', null);

      if (!userRoles || userRoles.length === 0) {
        setAdmins([]);
        setLoading(false);
        return;
      }

      // Enrichir avec email / nom depuis profiles
      const userIds = userRoles.map((r: any) => r.user_id);
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, email, first_name, last_name')
        .in('id', userIds);

      const profileById = new Map<string, any>();
      (profiles ?? []).forEach((p: any) => profileById.set(p.id, p));

      const rows: AdminRow[] = userRoles.map((ur: any) => ({
        user_role_id: ur.id,
        user_id: ur.user_id,
        email: profileById.get(ur.user_id)?.email ?? '(email inconnu)',
        first_name: profileById.get(ur.user_id)?.first_name ?? null,
        last_name: profileById.get(ur.user_id)?.last_name ?? null,
        cse_role: ur.cse_role ?? 'lecteur',
        created_at: ur.created_at,
      }));

      setAdmins(rows);
    } catch (err: any) {
      console.error('[CseAdminsManagement] Load error:', err);
      toast.error('Erreur au chargement des admins');
    } finally {
      setLoading(false);
    }
  };

  // ─── Changer le niveau d'un admin ───────────────────────────────────
  const handleChangeLevel = async (userRoleId: string, newLvl: CseLevel) => {
    const { error } = await supabase
      .from('user_roles')
      .update({ cse_role: newLvl })
      .eq('id', userRoleId);
    if (error) {
      toast.error(`Erreur : ${error.message}`);
    } else {
      toast.success('Niveau mis à jour');
      loadAdmins();
    }
  };

  // ─── Retirer les droits d'admin ────────────────────────────────────
  const handleRemove = async (admin: AdminRow) => {
    if (admin.user_id === user?.id) {
      toast.error("Vous ne pouvez pas retirer vos propres droits.");
      return;
    }
    if (!confirm(`Retirer les droits d'admin à ${admin.email} ?`)) return;

    const { error } = await supabase
      .from('user_roles')
      .delete()
      .eq('id', admin.user_role_id);

    if (error) {
      toast.error(`Erreur : ${error.message}`);
    } else {
      toast.success('Admin retiré');
      loadAdmins();
    }
  };

  // ─── Ajouter un nouvel admin ───────────────────────────────────────
  const handleAdd = async () => {
    if (!cseId) return;
    if (!newEmail.trim() || !newFirstName.trim() || !newLastName.trim()) {
      toast.error('Prénom, nom et email requis');
      return;
    }

    setAdding(true);
    try {
      // Essaie de trouver un user existant avec cet email
      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', newEmail.trim().toLowerCase())
        .maybeSingle();

      let targetUserId: string | null = existingProfile?.id ?? null;

      if (!targetUserId) {
        // Créer le user via signUp
        const tempPwd = Math.random().toString(36).slice(-10) + 'A1!';
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: newEmail.trim().toLowerCase(),
          password: tempPwd,
          options: {
            data: {
              first_name: newFirstName.trim(),
              last_name: newLastName.trim(),
              role: 'cse_admin',
            },
          },
        });
        if (signUpError) {
          toast.error(`Erreur création compte : ${signUpError.message}`);
          return;
        }
        targetUserId = signUpData.user?.id ?? null;
      }

      if (!targetUserId) {
        toast.error('Impossible de créer ou trouver le compte');
        return;
      }

      // Ajouter le rôle cse_admin dans user_roles
      const { error: insertError } = await supabase.from('user_roles').insert({
        user_id: targetUserId,
        role_type: 'cse_admin',
        org_id: cseId,
        cse_role: newLevel,
      });

      if (insertError) {
        if (insertError.message?.includes('duplicate') || insertError.code === '23505') {
          toast.error("Cet utilisateur est déjà admin de ce CSE.");
        } else {
          toast.error(`Erreur : ${insertError.message}`);
        }
        return;
      }

      toast.success(`${newFirstName} ${newLastName} ajouté comme ${levelLabel(newLevel)}`, {
        description: `Il/elle peut se connecter sur seatup.co/auth avec ${newEmail}`,
      });
      setAddOpen(false);
      setNewEmail(''); setNewFirstName(''); setNewLastName(''); setNewLevel('low');
      loadAdmins();
    } catch (err: any) {
      console.error('[CseAdminsManagement] Add error:', err);
      toast.error(`Erreur technique : ${err.message ?? String(err)}`);
    } finally {
      setAdding(false);
    }
  };

  // ─── Guards ────────────────────────────────────────────────────────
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

  if (!canManageAdmins) {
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
              <CardDescription>
                Seuls les admins CSE de niveau "High" peuvent gérer les autres admins.
                Demandez à votre admin High de vous attribuer ce niveau.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="hero" className="w-full" onClick={() => navigate('/dashboard')}>
                Retour au dashboard
              </Button>
            </CardContent>
          </Card>
        </div>
      </>
    );
  }

  return (
    <>
      <Header />
      <div className="min-h-screen pt-24 pb-12 bg-gray-50">
        <div className="container mx-auto px-4 max-w-4xl space-y-6">
          <Button variant="ghost" size="sm" onClick={() => navigate('/dashboard')} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Retour au dashboard
          </Button>

          <div className="flex items-start justify-between flex-wrap gap-3">
            <div>
              <h1 className="text-3xl font-monument text-brand">Gestion des admins CSE</h1>
              <p className="text-muted-foreground mt-1">
                Ajouter, modifier ou retirer les administrateurs de votre CSE.
              </p>
            </div>
            <Button variant="hero" onClick={() => setAddOpen(true)} className="gap-2">
              <UserPlus className="h-4 w-4" />
              Ajouter un admin
            </Button>
          </div>

          {/* ─── Tableau des admins ────────────────────────── */}
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nom</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Niveau</TableHead>
                    <TableHead className="text-right">Ajouté le</TableHead>
                    <TableHead className="w-24"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {admins.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                        Aucun admin pour le moment
                      </TableCell>
                    </TableRow>
                  )}
                  {admins.map((admin) => (
                    <TableRow key={admin.user_role_id}>
                      <TableCell className="font-medium">
                        {admin.first_name || admin.last_name
                          ? `${admin.first_name ?? ''} ${admin.last_name ?? ''}`.trim()
                          : '—'}
                        {admin.user_id === user?.id && (
                          <span className="ml-2 text-xs text-muted-foreground">(vous)</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{admin.email}</TableCell>
                      <TableCell>
                        <Select
                          value={admin.cse_role}
                          onValueChange={(v) => handleChangeLevel(admin.user_role_id, v as CseLevel)}
                          disabled={admin.user_id === user?.id}
                        >
                          <SelectTrigger className="w-40">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent position="popper" sideOffset={4} className="z-50 bg-white">
                            <SelectItem value="high">
                              <span className="flex items-center gap-1">
                                <Crown className="h-3 w-3" /> Admin complet
                              </span>
                            </SelectItem>
                            <SelectItem value="low">
                              <span className="flex items-center gap-1">
                                <Settings className="h-3 w-3" /> Gestionnaire
                              </span>
                            </SelectItem>
                            <SelectItem value="lecteur">
                              <span className="flex items-center gap-1">
                                <Eye className="h-3 w-3" /> Lecteur
                              </span>
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">
                        {new Date(admin.created_at).toLocaleDateString('fr-FR')}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemove(admin)}
                          disabled={admin.user_id === user?.id}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* ─── Info niveaux ───────────────────────────────── */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-monument">Les 3 niveaux d'admin CSE</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <Badge className={levelColor('high')}>
                  <Crown className="h-3 w-3 mr-1" /> Admin complet
                </Badge>
                <div>
                  <p className="font-medium">Accès complet</p>
                  <p className="text-xs text-muted-foreground">
                    Peut tout faire : gérer les bénéficiaires, recharger/distribuer la cagnotte,
                    communiquer, gérer les autres admins.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Badge className={levelColor('low')}>
                  <Settings className="h-3 w-3 mr-1" /> Gestionnaire
                </Badge>
                <div>
                  <p className="font-medium">Gestion bénéficiaires + communication</p>
                  <p className="text-xs text-muted-foreground">
                    Peut gérer les bénéficiaires (ajout/suppression/import), consulter les BDC
                    et factures, envoyer des communications. Pas de recharge ni distribution.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Badge className={levelColor('lecteur')}>
                  <Eye className="h-3 w-3 mr-1" /> Lecteur
                </Badge>
                <div>
                  <p className="font-medium">Lecture seule</p>
                  <p className="text-xs text-muted-foreground">
                    Peut consulter les données et exporter. Aucune action de modification.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ─── Modal ajout admin ───────────────────────────────── */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-monument">Ajouter un admin</DialogTitle>
            <DialogDescription>
              Créer un nouveau compte admin pour votre CSE. L'utilisateur recevra un code
              par email pour se connecter.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Prénom</Label>
                <Input value={newFirstName} onChange={(e) => setNewFirstName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Nom</Label>
                <Input value={newLastName} onChange={(e) => setNewLastName(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="admin@entreprise.fr" />
            </div>
            <div className="space-y-2">
              <Label>Niveau d'accès</Label>
              <Select value={newLevel} onValueChange={(v) => setNewLevel(v as CseLevel)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent position="popper" sideOffset={4} className="z-50 bg-white">
                  <SelectItem value="high">Admin complet</SelectItem>
                  <SelectItem value="low">Gestionnaire</SelectItem>
                  <SelectItem value="lecteur">Lecteur</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)} disabled={adding}>
              Annuler
            </Button>
            <Button variant="hero" onClick={handleAdd} disabled={adding}>
              {adding ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Création...
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4 mr-2" />
                  Créer l'admin
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default CseAdminsManagement;
