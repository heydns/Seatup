// deno-lint-ignore-file no-explicit-any
/**
 * send-contact-email — Edge Function Supabase
 * ────────────────────────────────────────────────────────────────
 * Envoie 2 emails quand le formulaire /contact est soumis :
 *  1) À alexandre@seatup.co  → détail de la demande (format propre)
 *  2) Au user qui a soumis   → confirmation + récapitulatif
 *
 * Utilise Resend via l'API REST (plus fiable que Formsubmit).
 * Secret requis : RESEND_API_KEY (déjà configuré côté Supabase).
 *
 * Fix du commentaire Alex #4 :
 *  - Plus de "ça tourne dans le vide 3 min" (Resend répond en <500ms)
 *  - Mail bien formaté avec toutes les infos claires
 *  - Mail de confirmation automatique envoyé au user
 */

import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const FROM = "SeatUp <noreply@seatup.co>";
const ALEX = "alexandre@seatup.co";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

type ContactPayload = {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  company: string;
  preferredDate?: string;
  preferredTime?: string;
  subject?: string;
  message?: string;
};

function esc(s: string | undefined | null): string {
  if (!s) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderAdminHtml(p: ContactPayload): string {
  const row = (label: string, value: string | undefined) =>
    value
      ? `<tr><td style="padding:8px 12px;border:1px solid #e5e7eb;background:#f9fafb;font-weight:600;width:200px">${label}</td><td style="padding:8px 12px;border:1px solid #e5e7eb">${esc(value)}</td></tr>`
      : "";
  return `
  <div style="font-family:system-ui,-apple-system,sans-serif;max-width:640px;margin:0 auto;padding:24px;color:#111">
    <h1 style="color:#4F46E5;font-size:22px;margin:0 0 8px">Nouvelle demande SeatUp</h1>
    <p style="color:#6b7280;margin:0 0 20px">${esc(p.company)} · ${esc(p.subject || "Sans sujet")}</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px">
      ${row("Prénom", p.firstName)}
      ${row("Nom", p.lastName)}
      ${row("Email", p.email)}
      ${row("Téléphone", p.phone)}
      ${row("Entreprise", p.company)}
      ${row("Sujet", p.subject)}
      ${row("Date souhaitée", p.preferredDate)}
      ${row("Créneau souhaité", p.preferredTime)}
    </table>
    ${
      p.message
        ? `<div style="margin-top:20px"><div style="font-weight:600;margin-bottom:8px">Message :</div><div style="background:#f9fafb;padding:16px;border:1px solid #e5e7eb;border-radius:8px;white-space:pre-wrap">${esc(p.message)}</div></div>`
        : ""
    }
    <p style="color:#6b7280;font-size:12px;margin-top:24px">Envoyé via le formulaire seatup.co/contact</p>
  </div>`;
}

function renderUserHtml(p: ContactPayload): string {
  return `
  <div style="font-family:system-ui,-apple-system,sans-serif;max-width:640px;margin:0 auto;padding:24px;color:#111">
    <h1 style="color:#4F46E5;font-size:22px;margin:0 0 16px">Merci ${esc(p.firstName)} 👋</h1>
    <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 16px">
      Nous avons bien reçu votre demande et vous recontacterons sous 48h.
    </p>
    <div style="background:#f9fafb;padding:16px;border:1px solid #e5e7eb;border-radius:8px;margin:20px 0">
      <div style="font-size:12px;color:#6b7280;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.5px">Récapitulatif</div>
      <div style="font-size:14px;line-height:1.8">
        <strong>Sujet :</strong> ${esc(p.subject || "Non précisé")}<br>
        <strong>Entreprise :</strong> ${esc(p.company)}<br>
        ${p.preferredDate ? `<strong>Date souhaitée :</strong> ${esc(p.preferredDate)} ${esc(p.preferredTime || "")}<br>` : ""}
      </div>
    </div>
    <p style="font-size:15px;line-height:1.6;color:#374151;margin:16px 0 0">
      À très vite,<br>
      <strong>L'équipe SeatUp</strong>
    </p>
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0 16px">
    <p style="font-size:12px;color:#9ca3af;margin:0">
      SeatUp · La billetterie 100% sport pour les salariés<br>
      <a href="https://seatup.co" style="color:#4F46E5">seatup.co</a>
    </p>
  </div>`;
}

async function sendResend(
  to: string,
  subject: string,
  html: string,
  replyTo?: string,
): Promise<{ ok: boolean; status: number; body: any }> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${RESEND_API_KEY}`,
    },
    body: JSON.stringify({
      from: FROM,
      to: [to],
      subject,
      html,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!RESEND_API_KEY) {
      return new Response(
        JSON.stringify({ error: "RESEND_API_KEY missing" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const payload: ContactPayload = await req.json();

    // Validation minimale
    if (!payload.email || !payload.firstName || !payload.lastName || !payload.company) {
      return new Response(
        JSON.stringify({ error: "Champs requis manquants" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // 1) Mail à Alex (prioritaire — si ça fail on considère l'envoi KO)
    const toAlex = await sendResend(
      ALEX,
      `[SeatUp Contact] ${payload.company} · ${payload.subject || "Sans sujet"}`,
      renderAdminHtml(payload),
      payload.email, // reply-to direct au user
    );

    if (!toAlex.ok) {
      console.error("Resend KO (admin):", toAlex.status, toAlex.body);
      return new Response(
        JSON.stringify({ error: "Envoi impossible", details: toAlex.body }),
        {
          status: 502,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // 2) Mail de confirmation au user (non-bloquant — on log l'erreur mais on
    // dit OK au front car l'essentiel est que Alex ait reçu la demande)
    const toUser = await sendResend(
      payload.email,
      "SeatUp — Nous avons bien reçu votre demande ✉️",
      renderUserHtml(payload),
      ALEX,
    );

    if (!toUser.ok) {
      console.error("Resend KO (user confirmation):", toUser.status, toUser.body);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        adminSent: toAlex.ok,
        userConfirmationSent: toUser.ok,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (err) {
    console.error("send-contact-email error:", err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
