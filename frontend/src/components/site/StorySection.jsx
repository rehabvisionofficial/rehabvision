// StorySection.jsx — why the team built RehabVision, and the hackathon award.
//
// To add a photo: put two webp copies in public/site (800 and 1600 pixels wide, named like
// the ones below), add a line to PHOTOS and describe it in story.photos of every language
// file. The first photo stands with the award; the others go under the text, two in a row.

import { useSite } from '../../i18n/site'

const PHOTOS = [
  { name: 'hackathon', width: 1600, height: 1067 },
]

export default function StorySection() {
  const s = useSite().story
  const [first, ...more] = PHOTOS
  return (
    <section id="about" className="site-section bg-white">
      <div className="site-wrap grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div>
          <h2 className="site-h2">{s.title}</h2>
          <figure className="mt-8">
            {/* only ceiling is cropped away: everyone stays in the picture */}
            <Photo photo={first} alt={s.photos[first.name]} sizes="(min-width: 1024px) 620px, 100vw" className="aspect-[5/3] object-bottom shadow-soft" />
            <figcaption className="mt-6 border-s-4 border-amber ps-5">
              <span className="block text-2xl font-semibold">{s.award}</span>
              <span className="text-muted">{s.awardText}</span>
            </figcaption>
          </figure>
        </div>
        <div className="flex max-w-[60ch] flex-col gap-5 text-lg">
          {s.paras.map((p, i) => <p key={i} className={i === 0 ? 'text-2xl font-medium leading-snug' : 'text-muted'}>{p}</p>)}
          {more.length > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-4">
              {more.map((x) => <Photo key={x.name} photo={x} alt={s.photos[x.name]} sizes="(min-width: 1024px) 270px, 50vw" className="aspect-[4/3]" />)}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function Photo({ photo: { name, width, height }, alt, sizes, className }) {
  return (
    <img src={`/site/${name}-1600.webp`} srcSet={`/site/${name}-800.webp 800w, /site/${name}-1600.webp 1600w`} sizes={sizes}
      width={width} height={height} alt={alt} loading="lazy" decoding="async" className={`w-full rounded-2xl bg-paper object-cover ${className}`} />
  )
}
