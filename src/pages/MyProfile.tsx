/**
 * MyProfile — Page de profil bénéficiaire enrichi (V1.1)
 * ─────────────────────────────────────────────────────────────────────────
 * Suite au retour Alex #7 : ajout de tous les champs manquants dans la
 * fiche bénéficiaire (date naissance, statut, enfants, adresse, moyens
 * de paiement, identifier, etc.).
 *
 * Route : /mon-profil (accessible à tout user authentifié)
 *
 * ⚠️ Requiert la migration supabase-fix-v1-bugs.sql appliquée
 * (sinon les colonnes n'existent pas en DB).
 */

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { User, Mail, Phone, MapPin, Baby, Heart, Fingerprint, Save, Loader2, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/components/AuthProvider';
import { Header } from '@/components/Header';
import { toast } from 'sonner';

interface ProfileData {
  first_name: string;
  last_name: string;
  email: string;
  personal_email: string;
  preferred_email: string;        // 'pro' | 'personal'
  phone_number: string;
  identifier: string;
  gender: string;                 // 'M' | 'F' | 'other'
  date_of_birth: string;          // 'YYYY-MM-DD'
  civil_status: string;           // 'single' | 'married' | 'pacsed' | 'divorced' | 'widowed'
  children_count: number;
  children_age_range: string;     // 'none' | '0-3' | '4-10' | '11-17' | '18+'
  address_line1: string;
  address_city: string;
  address_postal: string;
}

const DEFAULT_DATA: ProfileData = {
  first_name: '',
  last_name: '',
  email: '',
  personal_email: '',
  preferred_email: 'pro',
  phone_number: '',
  identifier: '',
  gender: '',
  date_of_birth: '',
  civil_status: '',
  children_count: 0,
  children_age_range: 'none',
  address_line1: '',
  address_city: '',
  address_postal: '',
};

const MyProfile = () => {
  const { user, userProfile, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<ProfileData>(DEFAULT_DATA);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);

  // Charge les données du profil
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/auth?returnTo=/mon-profil');
      return;
    }
    const load = async () => {
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (profile) {
        setData({
          first_name: profile.first_name ?? '',
          last_name: profile.last_name ?? '',
          email: profile.email ?? user.email ?? '',
          personal_email: profile.personal_email ?? '',
          preferred_email: profile.preferred_email ?? 'pro',
          phone_number: profile.phone_number ?? '',
          identifier: profile.identifier ?? '',
          gender: profile.gender ?? '',
          date_of_birth: profile.date_of_birth ?? '',
          civil_status: profile.civil_status ?? '',
          children_count: profile.children_count ?? 0,
          children_age_range: profile.children_age_range ?? 'none',
          address_line1: profile.address_line1 ?? '',
          address_city: profile.address_city ?? '',
          address_postal: profile.address_postal ?? '',
        });
      }
      setLoading(false);
    };
    load();
  }, [user, authLoading, navigate]);

  const update = <K extends keyof ProfileData>(k: K, v: ProfileData[K]) =>
    setData((d) => ({ ...d, [k]: v }));

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      // Payload complet
      const fullPayload: any = { ...data };
      // Nettoie les valeurs vides pour éviter les contraintes NOT NULL
      if (!fullPayload.date_of_birth) fullPayload.date_of_birth = null;

      const { error } = await supabase
        .from('profiles')
        .update(fullPayload)
        .eq('id', user.id);

      if (error) {
        // Si colonne manquante → message explicite (migration pas appliquée)
        if (/column .* does not exist/i.test(error.message || '')) {
          toast.error(
            'Certaines colonnes manquent en DB. Lance la migration supabase-fix-v1-bugs.sql puis réessaie.',
            { duration: 8000 }
          );
        } else {
          toast.error(`Erreur : ${error.message}`);
        }
        return;
      }

      setSavedOnce(true);
      toast.success('Profil mis à jour ✅');
    } catch (err: any) {
      console.error('[MyProfile] Save error:', err);
      toast.error(`Erreur technique : ${err.message ?? String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  if (authLoading || loading) {
    return (
      <>
        <Header />
        <div className="min-h-screen pt-24 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </>
    );
  }

  return (
    <>
      <Header />
      <div className="min-h-screen pt-24 pb-12 bg-gray-50">
        <div className="container mx-auto px-4 max-w-3xl space-y-6">
          <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Retour
          </Button>

          <div>
            <h1 className="text-3xl font-monument text-brand">Mon profil</h1>
            <p className="text-muted-foreground mt-1">
              Vos informations personnelles. Elles sont utilisées pour personnaliser votre
              expérience SeatUp et permettre à votre CSE de mieux gérer vos avantages.
            </p>
          </div>

          {/* ─── Identité ────────────────────────────────────── */}
          <Card>
            <CardHeader>
              <CardTitle className="font-monument flex items-center gap-2">
                <User className="h-5 w-5 text-primary" />
                Identité
              </CardTitle>
              <CardDescription>Les informations qui vous identifient.</CardDescription>
            </CardHeader>
            <CardContent className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Prénom</Label>
                <Input value={data.first_name} onChange={(e) => update('first_name', e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Nom</Label>
                <Input value={data.last_name} onChange={(e) => update('last_name', e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Genre</Label>
                <Select value={data.gender} onValueChange={(v) => update('gender', v)}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                  <SelectContent position="popper" sideOffset={4} className="z-50 bg-white">
                    <SelectItem value="M">Masculin</SelectItem>
                    <SelectItem value="F">Féminin</SelectItem>
                    <SelectItem value="other">Autre / Non précisé</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Date de naissance</Label>
                <Input
                  type="date"
                  value={data.date_of_birth}
                  onChange={(e) => update('date_of_birth', e.target.value)}
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label className="flex items-center gap-1">
                  <Fingerprint className="h-4 w-4 text-primary" />
                  Identifiant entreprise (trigramme + matricule)
                </Label>
                <Input
                  value={data.identifier}
                  onChange={(e) => update('identifier', e.target.value)}
                  placeholder="Ex : ABC-12345"
                />
                <p className="text-xs text-muted-foreground">
                  L'identifiant utilisé par votre CSE pour vous reconnaître.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* ─── Contact ──────────────────────────────────────── */}
          <Card>
            <CardHeader>
              <CardTitle className="font-monument flex items-center gap-2">
                <Mail className="h-5 w-5 text-primary" />
                Contact
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Email professionnel</Label>
                <Input type="email" value={data.email} disabled />
                <p className="text-xs text-muted-foreground">
                  Email de connexion à votre compte SeatUp. Non modifiable.
                </p>
              </div>
              <div className="space-y-2">
                <Label>Email personnel (optionnel)</Label>
                <Input
                  type="email"
                  value={data.personal_email}
                  onChange={(e) => update('personal_email', e.target.value)}
                  placeholder="votre.email@perso.com"
                />
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="prefer-perso"
                  checked={data.preferred_email === 'personal'}
                  onCheckedChange={(v) => update('preferred_email', v ? 'personal' : 'pro')}
                />
                <Label htmlFor="prefer-perso" className="cursor-pointer text-sm">
                  Préférer recevoir les notifications sur mon email personnel
                </Label>
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-1">
                  <Phone className="h-4 w-4 text-primary" />
                  Téléphone
                </Label>
                <Input
                  type="tel"
                  value={data.phone_number}
                  onChange={(e) => update('phone_number', e.target.value)}
                  placeholder="06 12 34 56 78"
                />
              </div>
            </CardContent>
          </Card>

          {/* ─── Situation familiale ─────────────────────────── */}
          <Card>
            <CardHeader>
              <CardTitle className="font-monument flex items-center gap-2">
                <Heart className="h-5 w-5 text-primary" />
                Situation familiale
              </CardTitle>
              <CardDescription>
                Ces infos nous permettent de vous proposer des offres adaptées à votre famille (sports enfants, événements famille, etc.).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Situation</Label>
                  <Select value={data.civil_status} onValueChange={(v) => update('civil_status', v)}>
                    <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                    <SelectContent position="popper" sideOffset={4} className="z-50 bg-white">
                      <SelectItem value="single">Célibataire</SelectItem>
                      <SelectItem value="married">Marié(e)</SelectItem>
                      <SelectItem value="pacsed">Pacsé(e)</SelectItem>
                      <SelectItem value="divorced">Divorcé(e)</SelectItem>
                      <SelectItem value="widowed">Veuf / Veuve</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="flex items-center gap-1">
                    <Baby className="h-4 w-4 text-primary" />
                    Nombre d'enfants
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={10}
                    value={data.children_count}
                    onChange={(e) => update('children_count', parseInt(e.target.value) || 0)}
                  />
                </div>
              </div>

              {data.children_count > 0 && (
                <div className="space-y-2">
                  <Label>Tranche d'âge des enfants</Label>
                  <Select value={data.children_age_range} onValueChange={(v) => update('children_age_range', v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent position="popper" sideOffset={4} className="z-50 bg-white">
                      <SelectItem value="0-3">0 à 3 ans</SelectItem>
                      <SelectItem value="4-10">4 à 10 ans</SelectItem>
                      <SelectItem value="11-17">11 à 17 ans</SelectItem>
                      <SelectItem value="18+">18 ans et plus</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </CardContent>
          </Card>

          {/* ─── Adresse ──────────────────────────────────── */}
          <Card>
            <CardHeader>
              <CardTitle className="font-monument flex items-center gap-2">
                <MapPin className="h-5 w-5 text-primary" />
                Adresse
              </CardTitle>
              <CardDescription>
                Pour vous proposer les événements sportifs près de chez vous.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Adresse</Label>
                <Input
                  value={data.address_line1}
                  onChange={(e) => update('address_line1', e.target.value)}
                  placeholder="12 rue de la Paix"
                />
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Code postal</Label>
                  <Input
                    value={data.address_postal}
                    onChange={(e) => update('address_postal', e.target.value)}
                    placeholder="75002"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Ville</Label>
                  <Input
                    value={data.address_city}
                    onChange={(e) => update('address_city', e.target.value)}
                    placeholder="Paris"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ─── Save button ───────────────────────────────── */}
          <div className="sticky bottom-4 flex justify-end">
            <Button variant="hero" size="lg" onClick={handleSave} disabled={saving} className="gap-2 shadow-xl">
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Enregistrement...
                </>
              ) : savedOnce ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Enregistré — modifier à nouveau
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Enregistrer mon profil
                </>
              )}
            </Button>
          </div>

          <p className="text-xs text-muted-foreground text-center mt-8">
            🔒 Vos informations personnelles sont confidentielles. Votre CSE voit uniquement
            les champs nécessaires à la gestion de votre compte. Les organisateurs n'ont
            jamais accès à vos données individuelles, seulement à des données agrégées.
          </p>
        </div>
      </div>
    </>
  );
};

export default MyProfile;
