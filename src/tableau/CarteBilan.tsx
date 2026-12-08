import { useEffect, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { db } from '../db/base'
import { texteBilan, type TypeBilan } from '../db/bilan'
import { ouvrirWhatsApp } from '../outils/whatsapp'

// Le bilan par WhatsApp : un bouton prépare le message, WhatsApp s'ouvre, il ne reste qu'à appuyer sur Envoyer.
// Le soir (à partir de 17 h) la carte rappelle d'envoyer le bilan du jour ; le lundi, celui de la semaine.
export default function CarteBilan({ telephone }: { telephone?: string }) {
  const [numero, setNumero] = useState(telephone ?? '')
  const [apercu, setApercu] = useState<{ type: TypeBilan; texte: string } | null>(null)
  const [enregistre, setEnregistre] = useState(false)
  useEffect(() => setNumero(telephone ?? ''), [telephone])

  const maintenant = new Date()
  const soir = maintenant.getHours() >= 17
  const lundi = maintenant.getDay() === 1

  async function envoyer(type: TypeBilan) {
    ouvrirWhatsApp(await texteBilan(type), numero.trim() || undefined)
  }
  async function voir(type: TypeBilan) {
    setApercu(apercu?.type === type ? null : { type, texte: await texteBilan(type) })
  }
  async function enregistrerNumero() {
    const n = numero.trim() || undefined
    if (n === (telephone || undefined)) return
    await db.boutique.update('principale', { bilanTelephone: n })
    setEnregistre(true); setTimeout(() => setEnregistre(false), 2500)
  }

  return (
    <div className={`carte carte-bilan ${soir || lundi ? 'a-envoyer' : ''}`}>
      <strong><MessageCircle size={18} /> Bilan par WhatsApp</strong>
      {lundi && <p className="info rappel">C'est lundi : pense au bilan de la semaine passée.</p>}
      {soir && <p className="info rappel">C'est le soir : pense au bilan du jour avant de fermer.</p>}
      <p className="info">Le message est prêt : WhatsApp s'ouvre, tu n'as plus qu'à appuyer sur Envoyer.</p>
      <div className="boutons gauche">
        <button className="principal" onClick={() => envoyer('jour')}><MessageCircle size={18} /> Bilan du jour</button>
        <button onClick={() => envoyer('semaine')}><MessageCircle size={18} /> Bilan de la semaine passée</button>
      </div>
      <div className="boutons gauche">
        <button className="lien-bouton" onClick={() => voir('jour')}>{apercu?.type === 'jour' ? 'Cacher' : 'Voir'} le message du jour</button>
        <button className="lien-bouton" onClick={() => voir('semaine')}>{apercu?.type === 'semaine' ? 'Cacher' : 'Voir'} le message de la semaine</button>
      </div>
      {apercu && <pre className="apercu-bilan">{apercu.texte}</pre>}
      <label>Envoyer à (numéro WhatsApp)
        <input inputMode="tel" value={numero} placeholder="Vide : WhatsApp demandera à qui" onChange={(e) => setNumero(e.target.value)} onBlur={enregistrerNumero} />
      </label>
      {enregistre && <p className="succes">Numéro enregistré.</p>}
    </div>
  )
}
