import { prisma } from '@/lib/db';
import { authed, notFound } from '@/lib/api-server';

export function DELETE(request: Request, ctx: RouteContext<'/api/purchases/[id]'>) {
  return authed(request, async () => {
    const { id } = await ctx.params;
    const { count } = await prisma.purchase.deleteMany({ where: { id } });
    if (count === 0) return notFound();
    return new Response(null, { status: 204 });
  });
}
