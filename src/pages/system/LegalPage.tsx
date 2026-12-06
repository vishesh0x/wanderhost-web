import { Seo } from '@/seo/Seo'

/** Terms and privacy for the demo. WanderHost is a portfolio project. */
export default function LegalPage({ kind }: { kind: 'terms' | 'privacy' }) {
  const terms = kind === 'terms'
  return (
    <article className="mx-auto max-w-2xl px-4 py-14 sm:px-8">
      <Seo title={terms ? 'Terms' : 'Privacy'} path={terms ? '/terms' : '/privacy'} description={terms ? 'Terms for the WanderHost project demo.' : 'Privacy notes for the WanderHost project demo.'} />
      <h1 className="text-title-1">{terms ? 'Terms' : 'Privacy'}</h1>
      <div className="mt-6 flex flex-col gap-4 text-[16px] leading-relaxed text-ink-2">
        <p><strong className="text-ink">WanderHost is a portfolio project, not a real booking service.</strong> No real stays, bookings or payments exist on this site.</p>
        {terms ? (
          <>
            <p>You can use this demo to see how the app works. Do not enter real card numbers. Use the demo card 4242 4242 4242 4242.</p>
            <p>The stays, hosts, reviews and prices are sample data. They are not real offers.</p>
          </>
        ) : (
          <>
            <p>While the demo uses its mock API, all data stays in your browser (localStorage). We do not send it to a server.</p>
            <p>When a backend is connected, it keeps only the data the app needs: your name, email and demo trips. To delete it, use Delete account on the Account page.</p>
          </>
        )}
        <p>Questions: see the code at <a className="font-semibold text-ink underline underline-offset-4" href="https://github.com/vishesh0x/wanderhost-web">github.com/vishesh0x/wanderhost-web</a>.</p>
      </div>
    </article>
  )
}
