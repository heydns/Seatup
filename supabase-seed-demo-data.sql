-- ═══════════════════════════════════════════════════════════════════════════
-- SEATUP — Seed de données démo pour prospection (V1.1)
-- ═══════════════════════════════════════════════════════════════════════════
-- Crée un jeu de données réaliste pour que la plateforme ne fasse pas "vide"
-- lors des démos à des prospects CSE ou clubs.
--
-- ⚠️ À lancer APRÈS supabase-fix-v1-bugs.sql (qui ajoute les bonnes colonnes)
--
-- Contenu créé :
--   - 4 CSE fictifs (Orus déjà présent + 3 nouveaux)
--   - 6 clubs/organisateurs (PSG déjà présent + 5 nouveaux)
--   - ~25 événements futurs répartis sur 2 mois
--   - Données enrichies : description, sport, ville, images
--
-- Idempotent : utilise ON CONFLICT ou WHERE NOT EXISTS pour pouvoir
-- relancer sans doublons.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── 1. CSE DÉMO ═══════════════════════════════════════════════════════════

INSERT INTO public.cse_companies (name, total_budget, consumed_budget)
SELECT * FROM (VALUES
  ('BlaBlaCar CSE',            12000, 3450),
  ('Doctolib CSE',               8500, 1200),
  ('Back Market CSE',            6800,  980),
  ('Alan CSE',                   4200,  540)
) AS v(name, total_budget, consumed_budget)
WHERE NOT EXISTS (
  SELECT 1 FROM public.cse_companies c WHERE c.name = v.name
);


-- ─── 2. CLUBS / ORGANISATEURS DÉMO ═════════════════════════════════════════

INSERT INTO public.organizers (name, organization_name, sport, description, city, logo_url)
SELECT * FROM (VALUES
  ('Paris FC',             'Paris FC',              'Football',   'Club pro de football évoluant en Ligue 2, Stade Charléty.',           'Paris',       NULL),
  ('Racing 92',            'Racing 92',             'Rugby',      'Club de rugby du Top 14, basé à Nanterre (Paris La Défense Arena).',  'Nanterre',    NULL),
  ('Nanterre 92',          'Nanterre 92',           'Basketball', 'Club historique de basket, Betclic Élite, Palais des Sports.',         'Nanterre',    NULL),
  ('Paris Basketball',     'Paris Basketball',      'Basketball', 'Nouveau club ambitieux en Betclic Élite, salle Adidas Arena.',         'Paris',       NULL),
  ('Stade Français Paris', 'Stade Français Paris',  'Rugby',      'Club de rugby du Top 14, Stade Jean Bouin.',                           'Paris',       NULL)
) AS v(name, organization_name, sport, description, city, logo_url)
WHERE NOT EXISTS (
  SELECT 1 FROM public.organizers o WHERE o.name = v.name
);


-- ─── 3. ÉVÉNEMENTS DÉMO ══════════════════════════════════════════════════

-- On crée 3 events par organizer (PSG + 5 nouveaux = 18 events)
DO $$
DECLARE
  org_record RECORD;
  base_date DATE := CURRENT_DATE + INTERVAL '10 days';
  event_idx INTEGER := 0;
  event_count INTEGER;
BEGIN
  FOR org_record IN
    SELECT id, name, sport FROM public.organizers
    WHERE name IN (
      'Paris Saint-Germain', 'Paris FC', 'Racing 92',
      'Nanterre 92', 'Paris Basketball', 'Stade Français Paris'
    )
  LOOP
    -- Pour chaque club, créer 3 events futurs
    FOR i IN 1..3 LOOP
      event_idx := event_idx + 1;

      -- Skip si event déjà créé (idempotent sur title + date)
      SELECT COUNT(*) INTO event_count
      FROM public.events
      WHERE title = 'Match ' || org_record.name || ' - Journée ' || i
        AND organizer_id = org_record.id;

      IF event_count = 0 THEN
        INSERT INTO public.events (
          organizer_id, title, description, sport, competition,
          event_date, location_name, location_address, location_city,
          original_price, our_price, total_tickets, sold_tickets,
          image_url, is_published, is_public_visible, mode_distribution, external_source
        ) VALUES (
          org_record.id,
          'Match ' || org_record.name || ' - Journée ' || i,
          'Rencontre à domicile de ' || org_record.name || '. Ambiance au top garantie, venez supporter votre équipe !',
          org_record.sport,
          CASE org_record.sport
            WHEN 'Football' THEN 'Ligue 1'
            WHEN 'Rugby' THEN 'Top 14'
            WHEN 'Basketball' THEN 'Betclic Élite'
            ELSE org_record.sport
          END,
          (base_date + (event_idx * INTERVAL '5 days'))::timestamp + TIME '20:00:00',
          CASE org_record.name
            WHEN 'Paris Saint-Germain' THEN 'Parc des Princes'
            WHEN 'Paris FC' THEN 'Stade Charléty'
            WHEN 'Racing 92' THEN 'Paris La Défense Arena'
            WHEN 'Nanterre 92' THEN 'Palais des Sports de Nanterre'
            WHEN 'Paris Basketball' THEN 'Adidas Arena'
            WHEN 'Stade Français Paris' THEN 'Stade Jean Bouin'
            ELSE 'Stade'
          END,
          '24 rue du Commandant Guilbaud, 75016 Paris',
          CASE org_record.name
            WHEN 'Nanterre 92' THEN 'Nanterre'
            WHEN 'Racing 92' THEN 'Nanterre'
            ELSE 'Paris'
          END,
          -- Prix public (original) selon sport
          CASE org_record.sport
            WHEN 'Football' THEN 45 + (i * 10)
            WHEN 'Rugby' THEN 35 + (i * 8)
            WHEN 'Basketball' THEN 40 + (i * 7)
            ELSE 30
          END,
          -- Prix SeatUp CSE (environ -20%)
          CASE org_record.sport
            WHEN 'Football' THEN 36 + (i * 8)
            WHEN 'Rugby' THEN 28 + (i * 6)
            WHEN 'Basketball' THEN 32 + (i * 5)
            ELSE 24
          END,
          -- Stock
          CASE org_record.sport
            WHEN 'Football' THEN 150
            ELSE 80
          END,
          -- Vendus (simulation d'activité)
          CASE WHEN i = 1 THEN 42 ELSE CASE WHEN i = 2 THEN 18 ELSE 7 END END,
          NULL,
          TRUE,
          TRUE,
          'checkout_seatup',
          'seatup'
        );
      END IF;
    END LOOP;
  END LOOP;

  RAISE NOTICE 'Events créés / vérifiés pour les 6 organizers démo';
END$$;


-- ─── 4. BUDGET ALLOUÉ aux CSE existants (pour affichage dashboard orga) ════

-- Les CSE sans budget initial seront moins intéressants pour les démos.
-- On update budget si à 0.
UPDATE public.cse_companies
SET total_budget = 10000, consumed_budget = 1500
WHERE total_budget = 0 OR total_budget IS NULL;


-- ─── 5. VÉRIFICATION ══════════════════════════════════════════════════════

SELECT 'CSE' AS type, COUNT(*) AS nb FROM public.cse_companies
UNION ALL
SELECT 'Organizers', COUNT(*) FROM public.organizers
UNION ALL
SELECT 'Events', COUNT(*) FROM public.events WHERE is_published = TRUE
UNION ALL
SELECT 'Events futurs', COUNT(*) FROM public.events WHERE event_date > NOW() AND is_published = TRUE;

-- ═══════════════════════════════════════════════════════════════════════════
-- FIN SEED DÉMO
--
-- Après ce script, la vitrine publique https://seatup.co/events devrait
-- afficher ~20 events futurs sur 6 clubs → bien plus convaincant qu'une
-- liste vide pour les démos à des prospects CSE.
-- ═══════════════════════════════════════════════════════════════════════════
