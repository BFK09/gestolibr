// Impression sur une mini imprimante thermique Bluetooth (58 mm ou 80 mm, commandes ESC/POS).
// Un site web ne peut pas parler directement à ces imprimantes : on passe par l'appli Android
// gratuite RawBT, qui reçoit le ticket et l'envoie à l'imprimante appairée.

export type Largeur = 32 | 48 // caractères par ligne : 32 en 58 mm, 48 en 80 mm

export interface LigneImprimee {
  texte: string
  gras?: boolean
  grand?: boolean // double hauteur et double largeur (le nom de la librairie, le total)
  centre?: boolean
}

// Les mini imprimantes n'ont pas toutes les accents : on écrit en lettres simples, majuscules gardées.
export function ascii(s: string) {
  return s
    .replace(/[  ]/g, ' ')
    .replace(/n°\s?/g, 'No ').replace(/°/g, 'o').replace(/×/g, 'x').replace(/[«»]/g, '"').replace(/[’‘]/g, "'").replace(/[–—]/g, '-').replace(/€/g, 'EUR').replace(/œ/g, 'oe').replace(/Œ/g, 'OE')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7e]/g, '?')
}

// Coupe un texte trop long en plusieurs lignes, sans couper les mots quand c'est possible.
export function couper(texte: string, largeur: number): string[] {
  const mots = texte.split(' ')
  const lignes: string[] = []
  let l = ''
  for (let m of mots) {
    while (m.length > largeur) { if (l) { lignes.push(l); l = '' } lignes.push(m.slice(0, largeur)); m = m.slice(largeur) }
    if (!l) l = m
    else if (l.length + 1 + m.length <= largeur) l += ' ' + m
    else { lignes.push(l); l = m }
  }
  if (l) lignes.push(l)
  return lignes.length ? lignes : ['']
}

// Un libellé à gauche et un montant à droite sur la même ligne.
export function gaucheDroite(gauche: string, droite: string, largeur: number): string[] {
  const place = largeur - droite.length - 1
  if (gauche.length <= place) return [gauche + ' '.repeat(largeur - gauche.length - droite.length) + droite]
  const l = couper(gauche, largeur)
  const der = l[l.length - 1]
  if (der.length <= place) return [...l.slice(0, -1), der + ' '.repeat(largeur - der.length - droite.length) + droite]
  return [...l, ' '.repeat(largeur - droite.length) + droite]
}

export const separateur = (largeur: number): LigneImprimee => ({ texte: '-'.repeat(largeur) })

// Les octets ESC/POS du ticket.
export function escPos(lignes: LigneImprimee[], largeur: Largeur): Uint8Array {
  const o: number[] = [0x1b, 0x40] // initialisation
  for (const l of lignes) {
    o.push(0x1b, 0x61, l.centre ? 1 : 0) // alignement
    o.push(0x1b, 0x45, l.gras ? 1 : 0) // gras
    o.push(0x1d, 0x21, l.grand ? 0x11 : 0) // taille
    for (const c of ascii(l.texte)) o.push(c.charCodeAt(0))
    o.push(0x0a)
  }
  o.push(0x1b, 0x61, 0, 0x1b, 0x45, 0, 0x1d, 0x21, 0)
  o.push(0x1b, 0x64, 4) // avance le papier pour pouvoir le déchirer
  if (largeur === 48) o.push(0x1d, 0x56, 0x42, 0) // coupe le papier (imprimantes 80 mm avec massicot)
  return new Uint8Array(o)
}

function base64(octets: Uint8Array) {
  let s = ''
  for (const b of octets) s += String.fromCharCode(b)
  return btoa(s)
}

// Lien qui ouvre RawBT avec le ticket. Si RawBT n'est pas installé, Android ouvre sa page sur le Play Store.
export function lienRawBT(lignes: LigneImprimee[], largeur: Largeur) {
  const store = encodeURIComponent('https://play.google.com/store/apps/details?id=ru.a402d.rawbtprinter')
  return `intent:base64,${base64(escPos(lignes, largeur))}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;S.browser_fallback_url=${store};end;`
}

export function imprimerRawBT(lignes: LigneImprimee[], largeur: Largeur) {
  const a = document.createElement('a')
  a.href = lienRawBT(lignes, largeur)
  a.click()
}

// Le texte tel qu'il sortira (pour l'aperçu à l'écran) : les lignes « grandes » prennent deux fois plus de place.
export function apercu(lignes: LigneImprimee[], largeur: Largeur): string {
  return lignes.flatMap((l) => {
    const t = ascii(l.texte)
    const larg = l.grand ? Math.floor(largeur / 2) : largeur
    return (t.length <= larg ? [t] : couper(t, larg)).map((x) => {
      const y = l.grand ? x.split('').join(' ') : x
      return l.centre ? ' '.repeat(Math.max(0, Math.floor((largeur - y.length) / 2))) + y : y
    })
  }).join('\n')
}
