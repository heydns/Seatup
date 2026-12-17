// ═══════════════════════════════════════════════════════════════════════════
// Supabase Edge Function : send-ticket-email
// ═══════════════════════════════════════════════════════════════════════════
// Génère un e-billet PDF (pour un reservation_id donné) et l'envoie par email
// au bénéficiaire via Resend avec le PDF en attachment.
//
// Body attendu (POST JSON) :
//   { reservation_id: string (UUID) }
//
// Variables d'env requises (Supabase Secrets) :
//   - RESEND_API_KEY
//   - SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//
// Dépendances externes (via esm.sh, pas d'install locale) :
//   - pdf-lib (pure TS, compatible Deno)
//
// Deploy :
//   npx supabase functions deploy send-ticket-email --no-verify-jwt
// ═══════════════════════════════════════════════════════════════════════════

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { PDFDocument, rgb, StandardFonts } from 'https://esm.sh/pdf-lib@1.17.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const FROM_EMAIL = 'SeatUp <noreply@seatup.co>';
const BRAND_BLUE = { r: 0.227, g: 0.482, b: 1 };      // #3A7BFF
const BRAND_MAGENTA = { r: 0.784, g: 0.114, b: 0.522 }; // #C81D85
const NAVY = { r: 0.059, g: 0.122, b: 0.235 };          // #0F1F3C

interface RequestBody {
  reservation_id: string;
}

// ─── Génère le PDF e-billet ─────────────────────────────────────────────
async function generateTicketPdf(data: {
  reservationRef: string;
  eventTitle: string;
  eventDate: string;
  venue: string;
  buyerName: string;
  quantity: number;
  totalAmount: number;
  organizerName: string;
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]); // A4

  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Header coloré (gradient simulé avec 2 rectangles)
  page.drawRectangle({
    x: 0, y: 742, width: 595, height: 100,
    color: rgb(BRAND_BLUE.r, BRAND_BLUE.g, BRAND_BLUE.b),
  });
  page.drawRectangle({
    x: 297, y: 742, width: 298, height: 100,
    color: rgb(BRAND_MAGENTA.r, BRAND_MAGENTA.g, BRAND_MAGENTA.b),
    opacity: 0.7,
  });
  page.drawText('SEATUP', {
    x: 40, y: 790, size: 32, font: helveticaBold, color: rgb(1, 1, 1),
  });
  page.drawText('Votre e-billet', {
    x: 40, y: 760, size: 14, font: helvetica, color: rgb(1, 1, 1),
  });
  page.drawText('E-BILLET OFFICIEL', {
    x: 420, y: 795, size: 10, font: helveticaBold, color: rgb(1, 1, 1),
  });

  // Titre event
  page.drawText(data.eventTitle.length > 50 ? data.eventTitle.slice(0, 50) + '...' : data.eventTitle, {
    x: 40, y: 680, size: 22, font: helveticaBold, color: rgb(NAVY.r, NAVY.g, NAVY.b),
  });
  page.drawText(`Organisé par ${data.organizerName}`, {
    x: 40, y: 655, size: 11, font: helvetica, color: rgb(0.4, 0.4, 0.4),
  });

  // Ligne de séparation
  page.drawRectangle({ x: 40, y: 635, width: 515, height: 1, color: rgb(0.85, 0.85, 0.85) });

  // Infos clés (2 colonnes)
  const infoY = 580;
  const labelColor = rgb(0.5, 0.5, 0.5);
  const valueColor = rgb(NAVY.r, NAVY.g, NAVY.b);

  page.drawText('DATE & HORAIRE', { x: 40, y: infoY, size: 9, font: helveticaBold, color: labelColor });
  page.drawText(data.eventDate, { x: 40, y: infoY - 20, size: 13, font: helveticaBold, color: valueColor });

  page.drawText('LIEU', { x: 320, y: infoY, size: 9, font: helveticaBold, color: labelColor });
  page.drawText(data.venue.slice(0, 32), { x: 320, y: infoY - 20, size: 13, font: helveticaBold, color: valueColor });

  const infoY2 = 510;
  page.drawText('TITULAIRE', { x: 40, y: infoY2, size: 9, font: helveticaBold, color: labelColor });
  page.drawText(data.buyerName, { x: 40, y: infoY2 - 20, size: 13, font: helveticaBold, color: valueColor });

  page.drawText('QUANTITÉ', { x: 320, y: infoY2, size: 9, font: helveticaBold, color: labelColor });
  page.drawText(`${data.quantity} billet${data.quantity > 1 ? 's' : ''}`, { x: 320, y: infoY2 - 20, size: 13, font: helveticaBold, color: valueColor });

  // Référence + montant
  page.drawRectangle({ x: 40, y: 400, width: 515, height: 60, color: rgb(0.96, 0.97, 0.98) });
  page.drawText('RÉFÉRENCE SEATUP', { x: 60, y: 435, size: 9, font: helveticaBold, color: labelColor });
  page.drawText(data.reservationRef, { x: 60, y: 415, size: 15, font: helveticaBold, color: rgb(BRAND_BLUE.r, BRAND_BLUE.g, BRAND_BLUE.b) });
  page.drawText('TOTAL PAYÉ', { x: 400, y: 435, size: 9, font: helveticaBold, color: labelColor });
  page.drawText(`${Math.round(data.totalAmount)} €`, { x: 400, y: 415, size: 15, font: helveticaBold, color: valueColor });

  // Pseudo QR code (carré décoratif en attendant une vraie génération QR en V1.2)
  const qrSize = 120;
  const qrX = 237;
  const qrY = 220;
  page.drawRectangle({ x: qrX, y: qrY, width: qrSize, height: qrSize, borderColor: rgb(0, 0, 0), borderWidth: 2, color: rgb(1, 1, 1) });
  // Motif damier simple pour simuler un QR
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 12; j++) {
      // Pseudo-hash sur reservationRef pour avoir un motif unique par ticket
      const seed = (i * 31 + j * 17 + data.reservationRef.charCodeAt((i + j) % data.reservationRef.length)) % 2;
      if (seed === 0) {
        page.drawRectangle({
          x: qrX + i * 10, y: qrY + j * 10,
          width: 10, height: 10,
          color: rgb(0, 0, 0),
        });
      }
    }
  }
  page.drawText('Présentez ce code à l\'entrée', {
    x: 215, y: 200, size: 9, font: helvetica, color: labelColor,
  });

  // Footer
  page.drawRectangle({ x: 0, y: 0, width: 595, height: 80, color: rgb(0.96, 0.97, 0.98) });
  page.drawText('Besoin d\'aide ? contact@seatup.co · +33 7 87 03 66 43', {
    x: 40, y: 50, size: 9, font: helvetica, color: labelColor,
  });
  page.drawText('© 2026 SeatUp — La billetterie sport pour les salariés · https://seatup.co', {
    x: 40, y: 30, size: 8, font: helvetica, color: labelColor,
  });

  return await pdfDoc.save();
}

// ─── Encode un ArrayBuffer en base64 (pour attachement Resend) ─────────
function bufferToBase64(buffer: Uint8Array): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!RESEND_API_KEY || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return new Response(JSON.stringify({ error: 'Server configuration error' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const body: RequestBody = await req.json();

    if (!body.reservation_id) {
      return new Response(JSON.stringify({ error: 'reservation_id is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Fetch réservation + event + user
    const { data: resv, error: resvErr } = await supabase
      .from('reservations')
      .select('id, quantity, total_amount, event_id, user_id, created_at')
      .eq('id', body.reservation_id)
      .single();

    if (resvErr || !resv) {
      return new Response(JSON.stringify({ error: 'Reservation not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const { data: event } = await supabase
      .from('events')
      .select('title, event_date, location_name, location_address, organizer:organizers(name)')
      .eq('id', resv.event_id)
      .single();

    const { data: profile } = await supabase
      .from('profiles')
      .select('first_name, last_name, email, personal_email, preferred_email')
      .eq('id', resv.user_id)
      .single();

    if (!event || !profile?.email) {
      return new Response(JSON.stringify({ error: 'Event or buyer data missing' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const reservationRef = `SU-${resv.id.slice(0, 8).toUpperCase()}`;
    const eventDateFormatted = new Date(event.event_date).toLocaleDateString('fr-FR', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });

    const pdfBytes = await generateTicketPdf({
      reservationRef,
      eventTitle: event.title,
      eventDate: eventDateFormatted,
      venue: event.location_name || 'Lieu à préciser',
      buyerName: `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim(),
      quantity: resv.quantity,
      totalAmount: resv.total_amount ?? 0,
      organizerName: (event.organizer as any)?.name ?? 'Organisateur',
    });

    const pdfBase64 = bufferToBase64(pdfBytes);
    const recipientEmail = profile.preferred_email === 'personal' && profile.personal_email
      ? profile.personal_email
      : profile.email;

    const emailHtml = `
<!DOCTYPE html>
<html lang="fr"><body style="margin:0;padding:0;font-family:sans-serif;background:#f5f7fa;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f7fa;padding:40px 20px;">
    <tr><td align="center">
      <table width="540" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;">
        <tr><td style="background:linear-gradient(135deg,#3A7BFF 0%,#C81D85 100%);padding:40px;text-align:center;">
          <h1 style="color:#fff;margin:0;font-size:28px;">SeatUp</h1>
          <p style="color:#fff;opacity:0.9;margin:8px 0 0;font-size:13px;">Votre e-billet est prêt 🎉</p>
        </td></tr>
        <tr><td style="padding:40px;">
          <h2 style="color:#0F1F3C;margin:0 0 20px;">${event.title}</h2>
          <p style="color:#555;line-height:1.6;">Bonjour <strong>${profile.first_name}</strong>,</p>
          <p style="color:#555;line-height:1.6;">Votre réservation est confirmée ! Vous trouverez votre e-billet en pièce jointe de cet email.</p>
          <div style="background:#f5f7fa;border-radius:12px;padding:20px;margin:24px 0;">
            <p style="margin:0 0 8px;font-size:12px;color:#888;text-transform:uppercase;">Référence</p>
            <p style="margin:0;font-size:18px;font-weight:bold;color:#3A7BFF;letter-spacing:1px;">${reservationRef}</p>
          </div>
          <p style="color:#555;line-height:1.6;"><strong>Date :</strong> ${eventDateFormatted}<br>
             <strong>Lieu :</strong> ${event.location_name}<br>
             <strong>Quantité :</strong> ${resv.quantity} billet${resv.quantity > 1 ? 's' : ''}</p>
          <p style="color:#666;font-size:13px;margin-top:30px;">Présentez votre e-billet (en PDF joint) à l'entrée de l'événement. Bonne séance !</p>
        </td></tr>
        <tr><td style="background:#f9fafb;padding:24px;text-align:center;">
          <p style="margin:0;color:#999;font-size:12px;">© 2026 SeatUp · <a href="https://seatup.co" style="color:#3A7BFF;text-decoration:none;">seatup.co</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`.trim();

    // Envoi via Resend avec attachment
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [recipientEmail],
        subject: `Votre e-billet SeatUp — ${event.title}`,
        html: emailHtml,
        attachments: [{
          filename: `seatup-ebillet-${reservationRef}.pdf`,
          content: pdfBase64,
        }],
      }),
    });

    if (!resendRes.ok) {
      const errorText = await resendRes.text();
      console.error('[send-ticket-email] Resend error:', errorText);
      return new Response(JSON.stringify({ error: 'Failed to send email', details: errorText }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const result = await resendRes.json();
    console.log('[send-ticket-email] Ticket sent:', { reservation_id: body.reservation_id, resendId: result.id });

    return new Response(JSON.stringify({ success: true, resendId: result.id, reservationRef }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (err) {
    console.error('[send-ticket-email] Unexpected error:', err);
    return new Response(JSON.stringify({ error: 'Internal server error', details: String(err) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
