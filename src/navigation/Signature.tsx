import { MessageCircle } from 'lucide-react'

// Le symbole BFK-TECH (4 cases, une orange), tel que défini dans _COMMUN\Logo\symbole.svg :
// ne pas changer ses couleurs ni ses proportions.
function SymboleBfk({ taille = 40 }: { taille?: number }) {
  return (
    <svg viewBox="0 0 120 120" width={taille} height={taille} aria-hidden="true" className="signature-symbole">
      <rect width="120" height="120" rx="26" fill="#0f2a4a" />
      <rect x="26" y="26" width="31" height="31" rx="7" fill="#ffffff" />
      <rect x="63" y="26" width="31" height="31" rx="7" fill="#ffffff" />
      <rect x="26" y="63" width="31" height="31" rx="7" fill="#ffffff" />
      <rect x="63" y="63" width="31" height="31" rx="7" fill="#f59e0b" />
    </svg>
  )
}

const WHATSAPP_BFK = '2250758269975' // +225 07 58 26 99 75

// L'insigne « Conçu et développé par BFK-TECH », en bas des écrans d'accueil et de réglages.
// Avec « contact », il propose aussi d'écrire à BFK-TECH sur WhatsApp (aide, mise à jour).
export default function Signature({ contact = false }: { contact?: boolean }) {
  return (
    <footer className="signature sans-impression" aria-label="Éditeur de l'application">
      <span className="signature-titre">Conçu et développé par</span>
      <span className="signature-marque">
        <SymboleBfk />
        <span className="signature-texte">
          <strong>BFK<i>-</i>TECH</strong>
          <span>Logiciels de gestion &amp; sites web</span>
        </span>
      </span>
      {contact && (
        <a className="signature-contact" href={`https://wa.me/${WHATSAPP_BFK}`} target="_blank" rel="noreferrer">
          <MessageCircle size={16} /> Aide ou mise à jour : +225 07 58 26 99 75
        </a>
      )}
      <small>© {new Date().getFullYear()} BFK-TECH · Tous droits réservés</small>
    </footer>
  )
}
