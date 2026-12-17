-- ═══════════════════════════════════════════════════════════════════════════
-- SEATUP — Fix migration V1.1 (bugs Alex)
-- ═══════════════════════════════════════════════════════════════════════════
-- À appliquer dans Supabase SQL Editor pour fixer les bugs listés par Alex
-- dans ses commentaires du 19 novembre 2026.
--
-- - Fix wizard onboarding bloqué étape 4 : colonnes manquantes sur organizers
-- - Enrichissement fiche bénéficiaire (date naissance, enfants, adresse…)
-- - Import CSV : nouveau champ "tag"
-- - Permissions cse_admin high pour recharger / distribuer / ajouter bénéf
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── 1. FIX TABLE organizers ═══════════════════════════════════════════════

-- Colonnes manquantes utilisées par le wizard (name, sport, city, logo_url)
ALTER TABLE public.organizers ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.organizers ADD COLUMN IF NOT EXISTS sport TEXT;
ALTER TABLE public.organizers ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE public.organizers ADD COLUMN IF NOT EXISTS logo_url TEXT;

-- Rendre user_id et organization_name nullables (on crée des organizers sans user)
ALTER TABLE public.organizers ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.organizers ALTER COLUMN organization_name DROP NOT NULL;

-- Synchro name <-> organization_name (safety pour les data legacy)
UPDATE public.organizers SET name = organization_name WHERE name IS NULL AND organization_name IS NOT NULL;
UPDATE public.organizers SET organization_name = name WHERE organization_name IS NULL AND name IS NOT NULL;


-- ─── 2. ENRICHIR TABLE profiles (fiche bénéficiaire détaillée) ═════════════

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS date_of_birth  DATE NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS civil_status   TEXT NULL;  -- 'single', 'married', 'pacsed', 'divorced', 'widowed'
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS children_count INTEGER DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS children_age_range TEXT NULL; -- 'none', '0-3', '4-10', '11-17', '18+'
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS address_line1  TEXT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS address_city   TEXT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS address_postal TEXT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone_number   TEXT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS identifier     TEXT NULL;  -- Trigramme + matricule entreprise (champ CSE)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS gender         TEXT NULL;  -- 'M', 'F', 'other'
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS personal_email TEXT NULL;  -- Email perso en plus de l'email pro
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS preferred_email TEXT NULL; -- 'pro' ou 'personal'
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS tag            TEXT NULL;  -- Tag libre (demandé par Alex dans import)


-- ─── 3. RLS POLICIES pour cse_admin high (fix "0 user", ajout bénéf etc.) ══

-- CSE admins doivent pouvoir INSERT des profiles bénéficiaires dans leur CSE
DROP POLICY IF EXISTS "CSE admins can insert beneficiaries in their org" ON public.profiles;
CREATE POLICY "CSE admins can insert beneficiaries in their org"
  ON public.profiles FOR INSERT
  WITH CHECK (
    -- L'user doit être cse_admin high ou low pour le cse_company_id visé
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role_type = 'cse_admin'
        AND ur.org_id = profiles.cse_company_id
        AND ur.cse_role IN ('high', 'low')
        AND ur.deleted_at IS NULL
    )
  );

-- CSE admins doivent pouvoir SELECT les bénéficiaires de leur CSE
DROP POLICY IF EXISTS "CSE admins can read beneficiaries of their org" ON public.profiles;
CREATE POLICY "CSE admins can read beneficiaries of their org"
  ON public.profiles FOR SELECT
  USING (
    -- Soit c'est le profile du user lui-même
    auth.uid() = id
    OR
    -- Soit l'user est cse_admin et profiles.cse_company_id = son org
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role_type = 'cse_admin'
        AND ur.org_id = profiles.cse_company_id
        AND ur.deleted_at IS NULL
    )
  );

-- CSE admins doivent pouvoir UPDATE les bénéficiaires de leur CSE
DROP POLICY IF EXISTS "CSE admins can update beneficiaries of their org" ON public.profiles;
CREATE POLICY "CSE admins can update beneficiaries of their org"
  ON public.profiles FOR UPDATE
  USING (
    auth.uid() = id
    OR
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role_type = 'cse_admin'
        AND ur.org_id = profiles.cse_company_id
        AND ur.cse_role IN ('high', 'low')
        AND ur.deleted_at IS NULL
    )
  );


-- ─── 4. RLS POLICIES pour cagnotte_transactions (fix recharger/distribuer) ═

-- cse_admin high doit pouvoir créer des transactions sur cagnotte de son CSE
DROP POLICY IF EXISTS "CSE high admins can insert cagnotte transactions" ON public.cagnotte_transactions;
CREATE POLICY "CSE high admins can insert cagnotte transactions"
  ON public.cagnotte_transactions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role_type = 'cse_admin'
        AND ur.org_id = cagnotte_transactions.cse_company_id
        AND ur.cse_role = 'high'
        AND ur.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "CSE admins can read cagnotte transactions of their org" ON public.cagnotte_transactions;
CREATE POLICY "CSE admins can read cagnotte transactions of their org"
  ON public.cagnotte_transactions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role_type = 'cse_admin'
        AND ur.org_id = cagnotte_transactions.cse_company_id
        AND ur.deleted_at IS NULL
    )
  );


-- ─── 5. ORGANIZERS : RLS pour seatup_admin (back-office) ═══════════════════

DROP POLICY IF EXISTS "SeatUp admins have full access to organizers" ON public.organizers;
CREATE POLICY "SeatUp admins have full access to organizers"
  ON public.organizers FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role_type = 'seatup_admin'
        AND ur.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "SeatUp admins have full access to cse_companies" ON public.cse_companies;
CREATE POLICY "SeatUp admins have full access to cse_companies"
  ON public.cse_companies FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role_type = 'seatup_admin'
        AND ur.deleted_at IS NULL
    )
  );


-- ═══════════════════════════════════════════════════════════════════════════
-- FIN DE MIGRATION FIX V1.1
--
-- Vérifications post-migration :
--   SELECT column_name FROM information_schema.columns
--     WHERE table_schema='public' AND table_name='organizers';
--   SELECT column_name FROM information_schema.columns
--     WHERE table_schema='public' AND table_name='profiles'
--     AND column_name IN ('date_of_birth','civil_status','address_city','identifier','tag');
-- ═══════════════════════════════════════════════════════════════════════════
