// Les "types" décrivent la forme de chaque élément enregistré.
// TypeScript s'en sert pour signaler une faute (champ oublié, mauvais type).
// Tous les montants sont en nombres entiers, dans la monnaie de la librairie (FCFA par défaut).

// L'identité de la librairie, saisie dans l'assistant de démarrage (un seul enregistrement).
export interface Boutique {
  id: 'principale'
  nom: string
  responsable: string
  telephone?: string
  adresse?: string
  pays?: string // code du pays (CI, SN, FR…) : indicatif téléphonique et monnaie
  monnaie?: string // texte de la monnaie, si on veut autre chose que celle du pays
  configureeLe: string // date de fin de la configuration
  derniereSauvegarde?: string // date du dernier fichier de sauvegarde téléchargé
  // Profils (patron, caissier). Désactivés tant que le patron ne les active pas dans Réglages.
  profilsActifs?: boolean
  verrouMinutes?: number // verrouillage après X minutes sans utilisation (0 = jamais)
  secoursHash?: string // code de secours du patron (empreinte, jamais le code lui-même)
  secoursSel?: string
  // La rentrée scolaire (MM-JJ), pour la comparer d'une année à l'autre. Par défaut 15 août – 15 octobre.
  rentreeDebut?: string
  rentreeFin?: string
  rentreesSaisies?: Record<string, number> // chiffre d'affaires d'une rentrée passée, saisi à la main (année → montant)
  imprimanteLargeur?: 32 | 48 // mini imprimante Bluetooth par RawBT : 32 caractères (58 mm) ou 48 (80 mm) ; vide = pas d'imprimante
  bilanTelephone?: string // numéro WhatsApp qui reçoit le bilan du jour et de la semaine (vide : WhatsApp demande à qui)
}

// Une personne qui utilise l'application. Le PIN n'est jamais enregistré : seulement son empreinte.
export interface Profil {
  id: string
  nom: string
  role: 'patron' | 'caissier'
  pinHash: string
  sel: string
  actif: boolean // un caissier parti est désactivé, pas supprimé (ses tickets le citent)
}

export interface Categorie {
  id: string
  nom: string
}

// Une catégorie de dépense (loyer, électricité…). « fixe » : revient chaque mois,
// proposée par « Reprendre les dépenses du mois passé ».
export interface CategorieDepense {
  id: string
  nom: string
  fixe: boolean
}

// Une dépense de la librairie (pas un achat de marchandise : ceux-là passent par la Réception).
export interface Depense {
  id: string
  date: string // ISO ; on enregistre midi du jour choisi, pour rester dans le bon jour
  categorieId: string
  montant: number
  modePaiementId?: string
  note?: string
}

export interface Fournisseur {
  id: string
  nom: string
  telephone?: string
}

export interface Article {
  id: string
  code: string // ex. CAH-001
  codeBarre?: string // le code imprimé sous les barres (EAN-13…), s'il y en a un
  designation: string
  categorieId: string
  fournisseurId?: string
  unite: string // pièce, paquet, service…
  prixVente: number | null // vide tant qu'il n'est pas saisi
  seuilAlerte: number | null
  coutMoyen: number | null // coût moyen pondéré, recalculé à chaque achat
  actif: boolean
}

export interface ModePaiement {
  id: string
  nom: string // Espèces, Mobile money, Crédit… (modifiable)
  // Ce que le mode représente vraiment : le calcul des dettes se base sur « credit »,
  // pas sur le nom, pour qu'on puisse renommer un mode sans rien casser.
  nature: 'especes' | 'mobile_money' | 'credit' | 'autre'
  ordre: number // ordre d'affichage dans la caisse
  actif: boolean
}

export interface Client {
  id: string
  nom: string
  type: 'particulier' | 'ecole' | 'entreprise'
  telephone?: string
  plafondCredit: number // 0 = pas de limite
  note?: string
}

// Un ticket de vente. Ses articles sont dans LigneVente.
export interface Vente {
  id: string
  numero: number
  date: string // date et heure au format ISO
  clientId?: string
  total: number
  // Une vente n'est jamais modifiée ni supprimée. Pour l'annuler, on crée un
  // contre-ticket (montants et quantités négatifs) qui pointe vers elle.
  annuleVenteId?: string // rempli seulement sur un contre-ticket (annulation complète)
  retourVenteId?: string // rempli seulement sur un ticket de retour (une partie des articles rapportés)
  vendeurId?: string // la personne connectée qui a fait le ticket (si les profils sont actifs)
  vendeurNom?: string // son nom, copié au moment du ticket
  telephone?: string // numéro tapé à la caisse : le reçu WhatsApp part vers lui, même sans nom de client
}

// Valeurs figées : prix, coût et catégorie sont copiés au moment de la vente.
export interface LigneVente {
  id: string
  venteId: string
  articleId: string
  designation: string
  categorieId: string
  quantite: number
  prixUnitaire: number
  coutUnitaire: number
}

// Argent reçu ou rendu. Un ticket peut avoir plusieurs encaissements (paiement partagé).
// - paiement : part d'un ticket (si le mode est « crédit », c'est une dette du client) ;
// - remboursement_credit : le client règle une partie de sa dette (sans ticket) ;
// - rendu : argent rendu lors de l'annulation d'un ticket.
export interface Encaissement {
  id: string
  date: string
  type: 'paiement' | 'remboursement_credit' | 'rendu'
  modePaiementId: string
  montant: number
  venteId?: string
  clientId?: string
}

export interface Achat {
  id: string
  date: string
  fournisseurId?: string
  reference?: string // numéro du bon de livraison ou de la facture
  total: number
}

export interface LigneAchat {
  id: string
  achatId: string
  articleId: string
  quantite: number
  coutUnitaire: number
}

// Le stock est un journal : chaque entrée (+) ou sortie (-) est une ligne.
// Le stock d'un article = la somme de ses quantités.
export interface MouvementStock {
  id: string
  date: string
  articleId: string
  quantite: number
  type: 'vente' | 'achat' | 'retour' | 'perte' | 'ajustement' | 'inventaire'
  documentId?: string // la vente, l'achat ou l'inventaire d'origine
  motif?: string // pour une perte : casse, vol, abîmé…
}

export interface Inventaire {
  id: string
  date: string
  note?: string
}

export interface LigneInventaire {
  id: string
  inventaireId: string
  articleId: string
  quantiteTheorique: number
  quantiteComptee: number
}

export interface ListeScolaire {
  id: string
  ecole: string
  classe: string
  annee: string // ex. 2026-2027
}

export interface LigneListeScolaire {
  id: string
  listeId: string
  articleId: string
  quantite: number
}
