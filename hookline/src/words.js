// The same four kinds of phrase in German, French, Spanish, Portuguese and Dutch.
// They live here so that rules.js stays easy to read.
export const WORDS = {
  login: [
    /(bestätigen|aktualisieren|verifizieren) sie (?:\p{L}+ ){0,3}(konto|daten|identität|passwort|zahlungs\p{L}*)/iu,
    /(konto|daten|identität|zahlungsdaten) (?:\p{L}+ ){0,2}(bestätigen|verifizieren|aktualisieren)/iu,
    /(confirme[rz]|vérifie[rz]|mett(?:re|ez) à jour|actualise[rz]) (?:\p{L}+ ){0,3}(compte|identité|informations|coordonnées|paiement|mot de passe)/iu,
    /(confirm[ae]r?|verifi(?:que|car)|actuali(?:ce|zar)|atuali(?:ze|zar)|valid(?:e|ar)|regulari(?:ce|ze|zar)) (?:\p{L}+ ){0,3}(cuenta|datos|identidad|contraseña|conta|dados|identidade|senha|cadastro|cpf|pago|pagamento)/iu,
    /(bevestig|controleer|verifieer|werk) (?:uw|je) (?:\p{L}+ ){0,2}(account|gegevens|identiteit|rekening|betaalmethode|betaalgegevens)/iu,
  ],
  threat: [
    /(konto|zugang|karte) (?:\p{L}+ ){0,4}(gesperrt|eingeschränkt|deaktiviert|gelöscht)/iu,
    /(letzte (?:mahnung|warnung|erinnerung)|innerhalb von \d+ (?:stunden|tagen)|ungewöhnliche (?:aktivität|anmeldung))/iu,
    /(compte|accès|carte) (?:\p{L}+ ){0,4}(suspendu|bloqué|limité|désactivé|supprimé)/iu,
    /(dernier (?:rappel|avertissement)|sous \d+ (?:heures|h)|activités? (?:de connexion )?(?:inhabituelles?|suspectes?))/iu,
    /(cuenta|acceso|tarjeta|conta|acesso|cartão|cpf) (?:\p{L}+ ){0,4}(suspendid[ao]|bloquead[ao]|limitad[ao]|desactivad[ao]|desativad[ao]|suspens[ao]|cancelad[ao])/iu,
    /(bloqueio|suspensão) (?:d[aoe] |do seu |da sua )?(?:\p{L}+ )?(cpf|conta|cartão|acesso)/iu,
    /(último aviso|última notificação|em até \d+ horas|en las próximas \d+ horas|ação necessária|acción requerida)/iu,
    /(account|toegang|rekening|pas) (?:\p{L}+ ){0,4}(geblokkeerd|opgeschort|beperkt|verwijderd)/iu,
    /(laatste (?:herinnering|waarschuwing)|binnen \d+ uur)/iu,
  ],
  prize: [
    /(sie haben|du hast|sie wurden|du wurdest) (?:\p{L}+ ){0,4}(gewonnen|ausgewählt)/iu,
    /(\d+ (?:gratis )?freispiele|willkommensbonus|gutschein im wert|\d+ ?€[- ]\p{L}*-?gutschein|geschenkset (?:erhalten|sichern))/iu,
    /(vous avez (?:été )?(?:gagné|choisi|sélectionné)|gagner une récompense|(?:tours|spins) gratuits|bonus de bienvenue|réclamer votre)/iu,
    /(has sido seleccionado|ha ganado|has ganado|reclam[ae]r? (?:su|tu) (?:premio|recompensa)|giros gratis)/iu,
    /(você (?:foi (?:selecionado|sorteado)|ganhou)|\d+ mil(?: \p{L}+)? (?:pontos|reais)|pontos (?:\p{L}+ ){0,3}(?:acumulados|expira\p{L}*|vencer)|rodadas grátis|resgat(?:e|ar) (?:seus?|suas?|os) (?:pontos|prêmio))/iu,
    /(u bent (?:geselecteerd|uitgekozen)|gratis spins|welkomstbonus|je hebt gewonnen|u heeft gewonnen)/iu,
  ],
  parcel: [
    /(zollgebühren|zollkosten|(?:ihr )?paket (?:\p{L}+ ){0,5}(?:nicht zugestellt|wartet|zurückgehalten|angehalten))/iu,
    /(frais de douane|colis (?:\p{L}+ ){0,5}(?:en attente|bloqué|retenu|non livré))/iu,
    /((?:paquete|envío) (?:\p{L}+ ){0,5}(?:retenido|pendiente|no entregado)|gastos de aduana)/iu,
    /(encomenda (?:\p{L}+ ){0,5}(?:retida|pendente|fiscalização|aguardando|bloqueada|taxada)|libera(?:ção|r) (?:d[ae] )?(?:sua )?encomenda|taxa (?:de )?(?:alfandeg\p{L}+|importação))/iu,
    /((?:pakket|zending) (?:\p{L}+ ){0,5}(?:vastgehouden|wacht|niet bezorgd)|(?:douane|invoer)(?:kosten|rechten))/iu,
  ],
};
