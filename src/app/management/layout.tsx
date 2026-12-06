import { redirect } from 'next/navigation';
import { AppHeader, TabBar } from '@/components/AppNav';
import { LOGIN_PATH } from '@/lib/config';
import { getSession } from '@/lib/session';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // The proxy only checks the cookie's signature; this confirms the session still exists.
  if (!(await getSession())) redirect(LOGIN_PATH);
  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 pt-4 pb-32">{children}</main>
      <TabBar />
    </>
  );
}
