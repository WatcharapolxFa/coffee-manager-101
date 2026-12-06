import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { authed, menuData, notFound, toMenu } from '@/lib/api-server';
import { parseMenuFlags, parseMenuInput } from '@/lib/validate';

export function PUT(request: Request, ctx: RouteContext<'/api/menus/[id]'>) {
  return authed(request, async () => {
    const { id } = await ctx.params;
    const input = parseMenuInput(await request.json());
    const { count } = await prisma.menu.updateMany({ where: { id }, data: menuData(input) });
    if (count === 0) return notFound();
    const row = await prisma.menu.findUniqueOrThrow({ where: { id } });
    return NextResponse.json(toMenu(row));
  });
}

// Turn a menu on/off on the customer menu, or in/out of Best seller, without resending the recipe.
export function PATCH(request: Request, ctx: RouteContext<'/api/menus/[id]'>) {
  return authed(request, async () => {
    const { id } = await ctx.params;
    const flags = parseMenuFlags(await request.json());
    const { count } = await prisma.menu.updateMany({ where: { id }, data: flags });
    if (count === 0) return notFound();
    const row = await prisma.menu.findUniqueOrThrow({ where: { id } });
    return NextResponse.json(toMenu(row));
  });
}

export function DELETE(request: Request, ctx: RouteContext<'/api/menus/[id]'>) {
  return authed(request, async () => {
    const { id } = await ctx.params;
    const { count } = await prisma.menu.deleteMany({ where: { id } });
    if (count === 0) return notFound();
    return new Response(null, { status: 204 });
  });
}
