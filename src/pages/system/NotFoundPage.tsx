import { HomeLink, SystemPage } from './SystemPage'

export default function NotFoundPage({ title = 'We cannot find this page', text }: { title?: string; text?: string }) {
  return (
    <SystemPage code="404" title={title} actions={<HomeLink />}>
      {text ?? 'The link may be old, or the page was removed. Check the address or start again from the home page.'}
    </SystemPage>
  )
}
