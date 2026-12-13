- [x] Liste des bons de commande : tableau quadrillé, un BC par ligne (HT, taxes, TTC, enlevé, reste) + synthèse par produit.
- [x] Saisie détaillée TSUPP / RCS / STS / TVA par ligne de pro-forma (nouvelles colonnes) puis BC individuel au format dépôt.
- [x] Corriger le retour à l’accueil après une connexion explicite (splash une seule fois par onglet).
- [x] Refonte des droits : 315 droits / 65 domaines, choix par écran et action, profils personnalisables, contrôles serveur et accès atomiques ; 13 tests réussis, profil temporaire créé / enregistré / relu / supprimé depuis le compte connecté, aucune affectation existante modifiée.
- [x] Ajouter un choix Français / English visible à côté du profil, conservé par utilisateur et initialisé selon la langue du client.
- [x] Traduire les parcours visibles : connexion, choix de pays, navigation, tableau de bord, saisie et administration.
- [x] Vérifier le changement de langue et sa conservation dans l'application.
- [x] Créer Fuel Cards prépayées/postpayées : comptes, cartes, véhicules, conducteurs, transactions, blocage, remplacement, expiration et facturation ; isolation par client.
- [ ] Appliquer allocations et plafonds, restrictions configurables, journal des modifications de plafond, validation serveur et alertes d'anomalies ; vérifier les flux bout en bout. Les règles et écrans sont livrés ; une transaction réelle attend un compte et une carte du client (aucun compte existant au 1er octobre 2026).
- [x] Créer le CRM Clients B2B : conditions historisées, crédit consolidé, seuils et dérogations contrôlés côté serveur, consommations B2B, factures, échéances et paiements ; rattacher les cartes et factures Fuel Cards existantes.
- [x] Vérifier le parcours B2B complet avec un client, une consommation et un paiement authentifiés sans modifier les données réelles ; dépend d'un jeu d'essai autorisé.
- [x] Jeu d'essai B2B (client, carte, consommation, facture, paiement) et vérification crédit/seuils.
- [x] Transactions Fuel Cards dans la réconciliation et le Fraud Center (comparées aux encaissements/ventes).
- [x] Onglet B2B du Command Center : impayés, factures encaissées, échéances, volume B2B par station.
- [x] Alertes Fraud Center Fuel Cards : hors plafond, hors horaires, hors restrictions.
- [x] Prévisions BI : ventes/consommation, stock projeté, rupture probable et besoin ; confiance, sources et comparaison au réalisé.
- [x] Vérifier les calculs et le parcours connecté des prévisions (horizons 7/14 jours, historiques 30/90 jours, données YATT sans écriture).
- [x] Suite Pro (6 axes) : états réglementaires, écritures SYSCOHADA, e-CMR QR, coulage thermique, relevés B2B, jaugeages hors-ligne.
- [x] Signatures e-CMR numériques + validation destinataire + accusé de réception.
- [x] Suite Pro : accès direct des clients B2B, application installable hors-ligne, rapports par email (voir ci-dessous).
- [x] Corriger les séparateurs de milliers dans tous les rapports PDF.
- [x] Validation N+1 d'un index → création automatique de la clôture dans « Ventes & Clôtures ».
- [x] Pré-remplir cartes / bons de la saisie index depuis les transactions Fuel Cards et B2B réelles.
- [x] Fusionner l'ancien écran « Dépotages » avec la réception Logistique (une seule source).
- [x] Rejet / contestation d'une saisie par le N+1 et dialogue de validation enrichi (écarts, versement, dépotages).
- [ ] Tester en réel : validation N+1, enregistrement d'un dépotage, signature e-CMR.
- [ ] Pré-remplir Mobile Money : aucune source de transactions MoMo connectée.
- [x] Remettre en attente de validation N+1 les saisies FIDJROSSÈ 16/11 et 18/11 (17/11 : aucune saisie réelle).
- [x] Logo et favicon client (création/modification SaaS) : glisser-déposer ou choix d'un fichier local si aucun lien.
- [x] Supprimer les 3 640 lignes d'index vides importées de l'ancien fichier Excel (10 lignes chiffrées conservées).
- [x] Traduction anglaise complète des écrans métier (dictionnaire de ~2 400 libellés appliqué automatiquement).
- [x] Espace en ligne pour les clients B2B (portail client).
- [x] Envoi à la demande des rapports périodiques par email (bouton « Recevoir par e-mail »).
- [ ] Envois partent seulement après revalidation du domaine d'expédition — bloqué : l'utilisateur doit refaire la configuration du domaine e-mail.
- [ ] Abonnements programmés aux rapports par email — non faisable avec les e-mails de l'application (envois groupés programmés interdits) ; attend un choix de l'utilisateur.
- [x] Application installable et utilisable sans internet : écrans déjà consultés, saisie des index et réception logistique gardées sur l'appareil puis envoyées au retour du réseau.
- [x] Récap PDF : prix de vente = structure de prix en vigueur à la date
- [x] États de synthèse & Contrôle — étape 1 : menu (pôle 4) + Compte des gérants (station, plage de dates, tolérance libre, bilan matières/financier, livraisons commandé/enlevé/réceptionné, index, détail journalier, export Excel).
- [x] États de synthèse — étape 2/3 : arrêté des comptes (passation de gérance, changement de prix).
- [x] États de synthèse — étape 4 : récaps ECAP hebdo/mensuel et fiches d'inventaire (Excel + PDF).

## Priorité 1 — assainissement (21/11/2026)
- [x] Réconciliation : écart volume = écart journalier des bilans de cuve (plus le cumul du registre).
- [x] Retrait du dépotage annulé de 3 010 L (FIDJROSSÈ 19/11, Gasoil 2).
- [x] Historique : colonne Bons corrigée + détail Autoconso/Bons/Tickets/Cartes/MoMo/Net à verser/BV/Écart.
- [x] Fenêtres Crayon et Bouclier : tous les pistolets configurés, sans plafond (S1…Sn, G1…Gn).
- [x] Papier à en-tête sur tous les PDF (logo, société, descriptif ; pied : IFU, banque, téléphone ; éditeur à droite) + champs IFU/banque dans l'identité société.
- [x] Calage du stock FIDJROSSÈ au 15/11 (ventes manquantes passées + ajustement d'ouverture) ; registre = bilans de cuve.
- [x] Dépotage au volume BL (chargé) + écart camion séparé (saisie, validation N+1, Dépotages, Compte des gérants).
- [x] Cascade automatique annulation réception → ligne d'index en attente (refus si la journée est déjà validée N+1).

## Priorité 2 — États de synthèse
- [x] Arrêté des comptes : fiche station + bilan réseau, Excel/PDF, arrêtés archivés, validés et verrouillés (le suivant reprend date et gérant).
- [x] Récaps ECAP hebdo/mensuel (station ou toutes stations) et fiches d'inventaire (pompes, cuves au volume BL, caisse comptée), Excel/PDF.

## Priorité 3 — Logistique
- [x] Exporter les documents camions/chauffeurs en Excel/PDF avec états vert >30 j, orange 16–30 j, rouge ≤15 j et expirés (exports réels téléchargés, 12 tests).
- [ ] Activer les rappels automatiques d'échéance aux responsables et directeurs — bloqué : domaine d'envoi non vérifié et envois groupés programmés non pris en charge par le service actuel ; nécessite un service adapté choisi par l'utilisateur.
- [x] Rectification par compartiment / justification des écarts de livraison (outil livré ; TRP-20261010-B04F5F reste à traiter par l'utilisateur avec les quantités réelles).
- [x] Phase 1 : pro-formas dépôt, bons de commande, statut de règlement (onglet 1).
- [x] Phase 2 : bons d'enlèvement (solde BC, camions/chauffeurs disponibles, documents obligatoires, signature, annulation motivée, PDF).
- [x] Phase 3 : suivi des chargements (7 statuts, filtres, historique).
- [x] Phase 4 : bons de livraison numériques par site + 3 signatures (portail client à relier ensuite).
- [x] Phase 5 : dépotages par compartiment et par cuve (+ correctif module BL).
- [x] Phase 6 : répartition BE/BL (concordance enlevé / affecté / livré).
- [x] Phase 7 : mise à disposition stations valorisée au prix pompe du pays à la date de livraison (lecture + Excel).
- [x] Phase 8 : fiches de stock & tableau de bord logistique
- [x] Camion-citerne visuel : compartiments colorés et remplissage dynamique dans les BE/plans, départ animé après enregistrement, consultation dans le suivi et les BL.
- [ ] Saisir les documents des 2 camions et créer les chauffeurs (aucun chauffeur enregistré) — à faire par l'utilisateur.

## SaaS
- [x] Consolidation YATT & CO ENERGY : 1 société, 4 pays (Bénin, Togo, Burkina, Côte d'Ivoire), anciennes sociétés vides supprimées, structures de prix uniques par société + pays.
- [x] Tous les utilisateurs YATT ont accès aux 4 pays (réglage ensuite dans la gestion des utilisateurs).
- [x] Création de compte : choisir le ou les pays d'intervention.
- [x] Droits et modules : module + droits « États de synthèse », libellés manquants dans la matrice, liste complète des modules YATT.
- [x] Identité légale par pays (raison sociale, adresse, IFU, banque, téléphone) utilisée sur les rapports PDF selon le pays actif.
- [x] Rapports PDF/Excel : prix de la structure du pays de travail (plus de repli sur les prix du Bénin pour les autres pays) + publication pour l'import des structures.
- [x] Écrans (tableau de bord, Historique, Command Center, BI, tendance 30 j) : prix du pays de travail, plus de 695/720 en dur.
- [x] Données démo HSE & maintenance
- [x] Liens vers le manuel de formation depuis chaque écran clé
- [x] Volet d'aide manuel de formation (HelpDrawer + boutons)
- [x] Guide adapté aux petits écrans
- [x] Documents : chauffeur attitré pré-rempli au choix du camion.
- [x] Dépotages : approvisionnements attendus (BE/BL, camion, chauffeur, ETA) + choix du BE/BL à réceptionner ; suivi par station signale l'appro en cours.
- [ ] Retirer/masquer « Demandes d'appro » et « Chargements & transports » — attend la décision de l'utilisateur.
- [ ] Ensuite : bilan des 3 stocks, fiches de stock & tableau de bord.

## Initialisation automatique des stocks
- [x] Camion visuel : inverser les compartiments, améliorer la silhouette et réduire légèrement la longueur ; vérifier les clics.
- [x] Créer le stock d'ouverture à la première jauge validée de chaque cuve, dans tous les pays, si aucun initial n'existe.
- [x] Régulariser les stocks initiaux et ventes validées absents du registre, sans doublon.
- [x] Recalculer les écarts d'inventaire à la date du comptage et aligner les réconciliations sur la même ouverture.
- [x] Tester les formules et vérifier les niveaux après régularisation.
- [x] Adapter le lettrage officiel LUMATEK et le logo contextuel de l’accueil ; espaces YATT/LUMATEK et accueil neutre vérifiés sur téléphone et ordinateur, thèmes clair/sombre, 9 tests réussis, lecture publique limitée au nom/logo.

- [x] Conserver le logo du dernier espace après déconnexion et au retour sur l’accueil : déconnexion réelle client vérifiée, logos client/LUMATEK testés sur Chromium, Firefox et WebKit en format mobile ; 14 tests réussis. Internet Explorer non pris en charge par l’application.

## Bordereau péréquation — présentation
- [x] Tableau selon la maquette : 15 colonnes, données BE/BL/localité/chargement, différentiel signé et coloré, PDF et Excel cohérents ; vérifiés en session connectée sur données réelles sans écriture (8 tests).

## Dépotages — remontée complète
- [x] Afficher les réceptions par compartiment avec les anciennes réceptions, sans doublons et avec actualisation automatique toutes les 30 secondes ; procédure d'annulation inchangée (ancienne réception uniquement). Vérification connectée : dépotages du 03/12 visibles ; 5 tests réussis.

## Péréquation & sites B2B (04/12/2026)
- [x] Dossier officiel de réclamation (PDF/Excel) par réclamation : synthèse, zones, détail, historique, visas.
- [x] Réception des livraisons sites/chantiers B2B dans l'écran Dépotages (confirmation par compartiment).

## Dépotages — séparation et nettoyage (04/12/2026)
- [x] Retirer le registre de test et supprimer uniquement ses deux anciennes lignes, sans toucher au stock officiel (registre vide vérifié).
- [x] Séparer les dépotages stations et B2B avec deux boutons en haut du menu ; parcours connecté vérifié sur téléphone et ordinateur, 8 tests réussis.

## Visualisation N-1 (04/12/2026)
- [x] Réconciliation, Command Center et BI : dates et raccourcis N-1, KPI journalier cohérent, 19 tests réussis, vérification connectée ordinateur/petit écran et export BI.
- [x] Seuil anomalie volume à 0,3 % enregistré et relu pour YATT Bénin ; autres seuils conservés, 5 contrôles serveur réussis.

- [x] Tout dépassement de 3 pour 1 000 (0,3 %) déclenche une anomalie ; résultats historiques non recalculés automatiquement.

## Livraisons B2B & facturation (04/12/2026)
- [x] Ajouter le filtre Toutes / Stations / Clients B2B aux bons de livraison ; 4 BL clients sur 76 vérifiés connecté.
- [x] Relier les réceptions B2B validées à la facturation sans doublon, avec prix et crédit contrôlés côté serveur ; les réceptions sans conditions de crédit restent visibles en attente.
- [x] Vérifier le parcours connecté (SGTM : 15 000 L, prix officiel 765 FCFA/L, champ remise) et les règles : 21 tests ; essai serveur intégralement annulé, facture 11 325 000 FCFA avec remise 10 FCFA/L, doublon refusé, aucune écriture d'essai restante.
- [x] Prix B2B site = structure officielle à la date de livraison ; remise configurable par produit en FCFA/L, contrôlée côté serveur.
- [ ] Configurer les conditions de crédit et remises des trois clients livrés pour valoriser/facturer leurs réceptions historiques — attend les limites, références contractuelles et remises du client ; aucune condition réelle inventée.

## Péréquation Togo (04/12/2026)
- [ ] Finaliser le module togolais basé sur les 14 colonnes MKTRS, ses formules et ses exports, sans importer les livraisons historiques.
- [x] Créer les 18 stations et 9 sites B2B, avec localités et 8 zones du fichier, sans inventer cuves, pompes ni stocks.
- [x] GPS de CMTP AWANDJELO confirmé et enregistré : 9,46196 ; 1,21641.

## Urgence BE (06/12/2026)
- [x] Modifier les compartiments des BE signés : contrôle serveur, volumes par produit inchangés, réceptions figées, documents rectificatifs et tests ; 35 tests ciblés réussis, parcours serveur correction → réception → camion libéré vérifié puis intégralement annulé, bouton et fenêtre vérifiés connecté sur ordinateur/téléphone.
- [x] Péréquation Togo : reprise le 06/12/2026.

## Mention de propriété intellectuelle
- [x] Intégrer le texte officiel dans une fenêtre commune accessible depuis les pieds de page de connexion et du tableau de bord, sans modifier l’identité client ni les exports.

## Stock puis bons de commande clients (13/12/2026)
- [x] Synchroniser les achats autorisés et les BE signés avec le registre dépôt, reprendre l'historique sans doublon, tester les corrections et annulations.
- [x] Actualiser les écrans stock et clarifier les validations N+1 sans créer un second chemin de validation.
- [x] Remplacer le menu Commandes par les BC clients ; lier les chargements B2B, réserver les volumes, décompter les réceptions et conserver la traçabilité.
- [x] Vérifier les parcours connectés et les tests, puis enregistrer les changements. Essais serveur annulés ; formulaires et stock vérifiés connecté sur ordinateur/téléphone.
- [x] Regroupements de menus validés et traités dans le chantier Menus et proformas clients.

- [x] Écrans stock/BC publiés le 13/12/2026 à 12:35 UTC.

## Menus et proformas clients (13/12/2026)
- [x] Unifier Dépotages : réception et historique, périmètre station et B2B inchangés.
- [x] Regrouper Clients & B2B et retirer les accès obsolètes avec redirections.
- [x] Enregistrer les proformas clients, conserver les PDF privés et proposer la conversion en BC avec référence réelle.
- [x] Vérifier permissions, parcours connecté ordinateur/téléphone et PDF (simulation réseau sans écriture), régression serveur annulée, 335 tests réussis.

- [ ] Publier les nouveaux menus et proformas — attend l’action du propriétaire.
