-- Corriger l'URL de l'image du Parc des Princes pour utiliser le format complet qui fonctionne
UPDATE stadiums 
SET image_url = 'https://id-preview--5affb644-50cf-4eab-bd5a-214a9bf11afd.lovable.app/lovable-uploads/514c38e8-a7cc-4d83-9c9f-a470dddc2883.png'
WHERE id = '94b75378-8d39-452a-b212-5cf5bf190003';