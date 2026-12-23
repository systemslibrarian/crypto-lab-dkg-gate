import './styles.css'
import { mountCeremony } from './ui/ceremony.ts'
import { mountThreshold } from './ui/threshold.ts'
import { mountBias } from './ui/bias.ts'
import { trackExhibitStrip } from './ui/strip.ts'

const need = (id: string): HTMLElement => {
  const node = document.getElementById(id)
  if (!node) throw new Error(`missing mount point #${id}`)
  return node
}

const threshold = mountThreshold(need('exhibit-threshold'))
mountCeremony(need('exhibit-ceremony'), (t) => threshold.setTranscript(t))
mountBias(need('exhibit-bias'))

trackExhibitStrip()

const challenge = need('challenge')
const challengeCallout = document.querySelector<HTMLAnchorElement>('.challenge-callout a')
if (!challengeCallout) throw new Error('missing Challenge callout')
let challengeMount: Promise<void> | undefined

function mountChallenge(): Promise<void> {
  if (challengeMount) return challengeMount
  challengeMount = import('./student-challenge.ts').then(({ mountDkgGateChallenge }) => {
    challenge.replaceChildren()
    mountDkgGateChallenge(challenge)
  })
  return challengeMount
}

function routeChallenge(): void {
  if (location.hash === '#student-adversary' || location.hash === '#attack-challenge') {
    history.replaceState(null, '', '#challenge')
  }
  // The Further reading section's old address, kept for shared links.
  if (location.hash === '#lecture-reading') history.replaceState(null, '', '#further-reading')
  // Mount first: the Challenge sits just above and would push the section away.
  if (location.hash === '#further-reading') {
    void mountChallenge().then(() => need('further-reading').scrollIntoView({ block: 'start' }))
  }
  if (location.hash === '#challenge' || location.hash.startsWith('#share=')) {
    void mountChallenge().then(() => challenge.scrollIntoView({ block: 'start' }))
  }
}

challengeCallout.addEventListener('click', () => void mountChallenge())
window.addEventListener('hashchange', routeChallenge)
routeChallenge()
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      observer.disconnect()
      void mountChallenge()
    }
  })
  observer.observe(challenge)
}
document.documentElement.dataset.appReady = 'true'
