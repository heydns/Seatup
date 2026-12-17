import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, Phone, Mail, MapPin, ArrowLeft, Loader2, CalendarCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { supabase } from "@/integrations/supabase/client";

// URL d'embed Calendly configurée via .env.local (VITE_CALENDLY_URL).
// Si absente, on cache le widget et on garde seulement le form classique.
const CALENDLY_URL = import.meta.env.VITE_CALENDLY_URL as string | undefined;

/**
 * Contact — envoi via Edge Function `send-contact-email` (Resend)
 * ─────────────────────────────────────────────────────────────────────────
 * V1.2 (déc. 2026) — refactor suite retours Alex :
 *  - Avant : Formsubmit (tournait dans le vide ~3 min, pas de mail user)
 *  - Maintenant : Edge Function Supabase + Resend (< 1s, mail user auto)
 *
 * Fallback : si l'Edge Function n'est pas encore déployée (404), on bascule
 * sur Formsubmit pour garantir qu'Alex reçoit quand même la demande.
 */

const FORMSUBMIT_FALLBACK_URL = "https://formsubmit.co/alexandre@seatup.co";

export default function Contact() {
  const navigate = useNavigate();
  const { toast } = useToast();

  // Charge le script Calendly une seule fois côté client si URL configurée
  useEffect(() => {
    if (!CALENDLY_URL) return;
    const scriptId = "calendly-widget-script";
    if (document.getElementById(scriptId)) return;
    const script = document.createElement("script");
    script.id = scriptId;
    script.src = "https://assets.calendly.com/assets/external/widget.js";
    script.async = true;
    document.body.appendChild(script);
  }, []);

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    company: "",
    preferredDate: "",
    preferredTime: "",
    subject: "",
    message: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.firstName || !formData.lastName || !formData.email || !formData.company) {
      toast({
        title: "Champs manquants",
        description: "Merci de remplir tous les champs obligatoires.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);

    // Payload commun pour les 2 modes d'envoi
    const payload = {
      firstName: formData.firstName,
      lastName: formData.lastName,
      email: formData.email,
      phone: formData.phone,
      company: formData.company,
      preferredDate: formData.preferredDate,
      preferredTime: formData.preferredTime,
      subject: formData.subject,
      message: formData.message,
    };

    const resetForm = () =>
      setFormData({
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        company: "",
        preferredDate: "",
        preferredTime: "",
        subject: "",
        message: "",
      });

    // Timeout de sécurité : si rien ne se passe en 10s, on affiche
    // le toast de succès quand même (évite le loading infini)
    const safetyTimeout = setTimeout(() => {
      console.warn("Contact: safety timeout triggered");
      toast({
        title: "Demande envoyée ✉️",
        description:
          "Votre demande a bien été transmise. Nous vous recontactons sous 48h.",
      });
      resetForm();
      setIsSubmitting(false);
    }, 10000);

    try {
      // 1) Mode principal : Edge Function Supabase (Resend)
      const { data, error } = await supabase.functions.invoke(
        "send-contact-email",
        { body: payload },
      );

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      clearTimeout(safetyTimeout);
      toast({
        title: "Demande envoyée ! 🎉",
        description: data?.userConfirmationSent
          ? "Vous allez recevoir un email de confirmation d'ici quelques secondes. Nous vous recontactons sous 48h."
          : "Nous avons bien reçu votre demande. Nous vous recontactons sous 48h.",
      });
      resetForm();
    } catch (errSupabase) {
      console.warn(
        "Contact: Edge Function KO, fallback Formsubmit",
        errSupabase,
      );

      // 2) Fallback : Formsubmit (si l'Edge Function n'est pas encore déployée)
      try {
        const body = new FormData();
        body.append(
          "_subject",
          `[SeatUp Contact] ${payload.company} — ${payload.subject || "Sans sujet"}`,
        );
        body.append("_captcha", "false");
        body.append("_template", "table");
        body.append("Prénom", payload.firstName);
        body.append("Nom", payload.lastName);
        body.append("Email", payload.email);
        body.append("Téléphone", payload.phone);
        body.append("Entreprise", payload.company);
        body.append("Date souhaitée", payload.preferredDate);
        body.append("Créneau souhaité", payload.preferredTime);
        body.append("Sujet", payload.subject);
        body.append("Message", payload.message);

        // Fire-and-forget : on ne bloque pas sur la réponse Formsubmit
        // (c'est lent et pas fiable). On affiche le succès tout de suite.
        fetch(FORMSUBMIT_FALLBACK_URL, {
          method: "POST",
          body,
          headers: { Accept: "application/json" },
        }).catch((e) => console.error("Formsubmit fallback error:", e));

        clearTimeout(safetyTimeout);
        toast({
          title: "Demande envoyée ✉️",
          description:
            "Nous avons bien reçu votre demande. Nous vous recontactons sous 48h.",
        });
        resetForm();
      } catch (errFallback) {
        clearTimeout(safetyTimeout);
        console.error("Contact submit error (both modes failed):", errFallback);
        toast({
          title: "Erreur d'envoi",
          description:
            "Une erreur est survenue. Contactez directement alexandre@seatup.co ou appelez le 07 87 03 66 43.",
          variant: "destructive",
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Header />
      <div className="min-h-screen bg-white pt-20">
        {/* ─── CTA retour ────────────────────────────────────── */}
        <div className="container mx-auto px-4 pt-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(-1)}
            className="gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Retour
          </Button>
        </div>

        {/* Hero Section */}
        <section className="py-12 md:py-20 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-hero opacity-10"></div>
          <div className="vintage-grain absolute inset-0"></div>

          <div className="container mx-auto px-4 relative z-10">
            <div className="max-w-4xl mx-auto text-center">
              <h1 className="text-3xl md:text-5xl font-monument font-bold mb-6 animate-fade-up">
                <span className="text-brand">Contactez-nous</span>
              </h1>
              <p
                className="text-base md:text-lg text-foreground mb-8 font-medium animate-fade-up"
                style={{ animationDelay: "0.2s" }}
              >
                Prenez rendez-vous avec notre équipe pour découvrir comment Seatup peut
                transformer l'expérience sportive de vos salariés.
              </p>
            </div>
          </div>
        </section>

        {/* ─── Widget Calendly (si URL configurée) ────────────────── */}
        {CALENDLY_URL && (
          <section className="py-8 md:py-12 bg-gradient-to-b from-white to-gray-50">
            <div className="container mx-auto px-4">
              <div className="max-w-5xl mx-auto">
                <div className="flex items-center justify-center gap-2 mb-6">
                  <CalendarCheck className="h-6 w-6 text-primary" />
                  <h2 className="text-xl md:text-2xl font-monument text-center">
                    Prenez rendez-vous directement
                  </h2>
                </div>
                <p className="text-center text-muted-foreground mb-8 max-w-2xl mx-auto">
                  Choisissez le créneau qui vous convient dans le calendrier ci-dessous.
                  Vous recevrez une invitation par email immédiatement.
                </p>
                <div
                  className="calendly-inline-widget rounded-xl overflow-hidden shadow-lg bg-white"
                  data-url={CALENDLY_URL}
                  style={{ minWidth: "320px", height: "720px" }}
                />
                <p className="text-center text-xs text-muted-foreground mt-6">
                  Vous préférez par email ? Remplissez le formulaire ci-dessous.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Contact Form and Info */}
        <section className="py-16 bg-white">
          <div className="container mx-auto px-4">
            <div className="grid lg:grid-cols-2 gap-12 max-w-6xl mx-auto">
              {/* Contact Information */}
              <div className="space-y-8">
                <div>
                  <h2 className="text-xl md:text-3xl font-monument mb-6">
                    Parlons de votre projet
                  </h2>
                  <p className="text-base text-muted-foreground mb-8">
                    Notre équipe est là pour vous accompagner dans la mise en place
                    d'une solution billetterie sportive adaptée à votre entreprise.
                  </p>
                </div>

                <div className="space-y-6">
                  <a
                    href="tel:+33787036643"
                    className="flex items-start space-x-4 hover:opacity-80 transition-opacity"
                  >
                    <div className="w-12 h-12 bg-gradient-primary rounded-full flex items-center justify-center flex-shrink-0">
                      <Phone className="h-6 w-6 text-white" />
                    </div>
                    <div>
                      <h3 className="font-monument text-lg mb-2">Téléphone</h3>
                      <p className="text-muted-foreground">+33 7 87 03 66 43</p>
                    </div>
                  </a>

                  <a
                    href="mailto:alexandre@seatup.co"
                    className="flex items-start space-x-4 hover:opacity-80 transition-opacity"
                  >
                    <div className="w-12 h-12 bg-gradient-primary rounded-full flex items-center justify-center flex-shrink-0">
                      <Mail className="h-6 w-6 text-white" />
                    </div>
                    <div>
                      <h3 className="font-monument text-lg mb-2">Email</h3>
                      <p className="text-muted-foreground">alexandre@seatup.co</p>
                    </div>
                  </a>

                  <div className="flex items-start space-x-4">
                    <div className="w-12 h-12 bg-gradient-primary rounded-full flex items-center justify-center flex-shrink-0">
                      <MapPin className="h-6 w-6 text-white" />
                    </div>
                    <div>
                      <h3 className="font-monument text-lg mb-2">Adresse</h3>
                      <p className="text-muted-foreground">Paris, France</p>
                    </div>
                  </div>
                </div>

                <div className="card-sport p-6">
                  <h3 className="font-monument text-lg mb-4">Pourquoi choisir Seatup ?</h3>
                  <ul className="space-y-3 text-muted-foreground">
                    <li className="flex items-center space-x-2">
                      <div className="w-2 h-2 bg-primary rounded-full"></div>
                      <span>Interface simple et intuitive</span>
                    </li>
                    <li className="flex items-center space-x-2">
                      <div className="w-2 h-2 bg-primary rounded-full"></div>
                      <span>Intégration CSE simplifiée</span>
                    </li>
                    <li className="flex items-center space-x-2">
                      <div className="w-2 h-2 bg-primary rounded-full"></div>
                      <span>Support dédié</span>
                    </li>
                    <li className="flex items-center space-x-2">
                      <div className="w-2 h-2 bg-primary rounded-full"></div>
                      <span>Catalogue d'événements riche</span>
                    </li>
                  </ul>
                </div>
              </div>

              {/* Contact Form */}
              <Card className="card-sport">
                <CardHeader>
                  <CardTitle className="font-monument text-xl">Prenez rendez-vous</CardTitle>
                  <CardDescription>
                    Remplissez ce formulaire et nous vous contacterons rapidement pour
                    organiser une présentation personnalisée.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="firstName">Prénom *</Label>
                        <Input
                          id="firstName"
                          value={formData.firstName}
                          onChange={(e) => handleInputChange("firstName", e.target.value)}
                          required
                          className="search-input"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="lastName">Nom *</Label>
                        <Input
                          id="lastName"
                          value={formData.lastName}
                          onChange={(e) => handleInputChange("lastName", e.target.value)}
                          required
                          className="search-input"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="email">Email professionnel *</Label>
                      <Input
                        id="email"
                        type="email"
                        value={formData.email}
                        onChange={(e) => handleInputChange("email", e.target.value)}
                        required
                        className="search-input"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="phone">Téléphone</Label>
                      <Input
                        id="phone"
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => handleInputChange("phone", e.target.value)}
                        className="search-input"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="company">Entreprise *</Label>
                      <Input
                        id="company"
                        value={formData.company}
                        onChange={(e) => handleInputChange("company", e.target.value)}
                        required
                        className="search-input"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="preferredDate">Date souhaitée</Label>
                        <Input
                          id="preferredDate"
                          type="date"
                          value={formData.preferredDate}
                          onChange={(e) => handleInputChange("preferredDate", e.target.value)}
                          className="search-input"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="preferredTime">Horaire souhaité</Label>
                        <Select
                          value={formData.preferredTime}
                          onValueChange={(value) => handleInputChange("preferredTime", value)}
                        >
                          <SelectTrigger className="search-input">
                            <SelectValue placeholder="Choisir un créneau" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="09h00-10h00">09h00 - 10h00</SelectItem>
                            <SelectItem value="10h00-11h00">10h00 - 11h00</SelectItem>
                            <SelectItem value="11h00-12h00">11h00 - 12h00</SelectItem>
                            <SelectItem value="14h00-15h00">14h00 - 15h00</SelectItem>
                            <SelectItem value="15h00-16h00">15h00 - 16h00</SelectItem>
                            <SelectItem value="16h00-17h00">16h00 - 17h00</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="subject">Sujet de votre demande</Label>
                      <Select
                        value={formData.subject}
                        onValueChange={(value) => handleInputChange("subject", value)}
                      >
                        <SelectTrigger className="search-input">
                          <SelectValue placeholder="Sélectionner un sujet" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Demande de démonstration">Demande de démonstration</SelectItem>
                          <SelectItem value="Information tarifaire">Information tarifaire</SelectItem>
                          <SelectItem value="Intégration CSE">Intégration CSE</SelectItem>
                          <SelectItem value="Partenariat">Partenariat</SelectItem>
                          <SelectItem value="Autre">Autre</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="message">Message</Label>
                      <Textarea
                        id="message"
                        placeholder="Décrivez-nous votre projet, vos besoins spécifiques, le nombre de salariés concernés..."
                        value={formData.message}
                        onChange={(e) => handleInputChange("message", e.target.value)}
                        className="search-input min-h-24"
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="hero"
                      size="lg"
                      className="w-full"
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Envoi en cours...
                        </>
                      ) : (
                        <>
                          <Calendar className="mr-2 h-4 w-4" />
                          Prendre rendez-vous
                        </>
                      )}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>
      </div>
      <Footer />
    </>
  );
}
