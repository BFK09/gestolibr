import { useEffect, useRef, useState } from 'react'
import { Delete } from 'lucide-react'

interface Props {
  onValider: (pin: string) => void // appelé dès que les 4 chiffres sont tapés
  desactive?: boolean
}

// Un clavier à chiffres pour taper un PIN de 4 chiffres (marche aussi avec le clavier de l'ordinateur).
export default function ChampPin({ onValider, desactive }: Props) {
  const [pin, setPin] = useState('')
  const zone = useRef<HTMLDivElement>(null)
  // Prêt à recevoir les chiffres du clavier de l'ordinateur dès l'affichage.
  useEffect(() => { zone.current?.focus() }, [])

  function taper(c: string) {
    if (desactive) return
    const p = (pin + c).slice(0, 4)
    setPin(p)
    if (p.length === 4) { setPin(''); onValider(p) }
  }

  return (
    <div
      className="champ-pin"
      ref={zone}
      tabIndex={0}
      onKeyDown={(e) => {
        if (/^\d$/.test(e.key)) taper(e.key)
        else if (e.key === 'Backspace') setPin(pin.slice(0, -1))
      }}
      aria-label="Tape ton code PIN"
    >
      <div className="points" aria-hidden>
        {[0, 1, 2, 3].map((i) => <span key={i} className={i < pin.length ? 'plein' : ''} />)}
      </div>
      <div className="pave">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((c) => (
          <button key={c} type="button" onClick={() => taper(c)} disabled={desactive}>{c}</button>
        ))}
        <span />
        <button type="button" onClick={() => taper('0')} disabled={desactive}>0</button>
        <button type="button" onClick={() => setPin(pin.slice(0, -1))} aria-label="Effacer" disabled={desactive}><Delete size={22} /></button>
      </div>
    </div>
  )
}
