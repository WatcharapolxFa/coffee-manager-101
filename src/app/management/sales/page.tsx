'use client';

import { useState } from 'react';
import { ChannelBadge, ChannelLogo, Empty, LoadState } from '@/components/ui';
import { api, useLoad } from '@/lib/api';
import { getUnitPrice } from '@/lib/calculator';
import { MENU_CATEGORIES } from '@/lib/config';
import type { Channel, Menu } from '@/lib/types';
import { thb, todayStr } from '@/lib/utils';

// POS-style order entry: tap a drink to add it, tap บันทึก to save — two taps for a usual order.
// The "เปิด-ปิดเมนู" mode switches drinks on/off the customer menu and in/out of Best seller
// (Menu.visible / Menu.featured), which /menu reads on every visit.

const CHANNELS: Channel[] = ['instore', 'delivery1', 'delivery2'];
const BEST = 'best';
const ALL = 'all';
const FILTERS = [
  { id: BEST, label: 'Best seller' },
  ...MENU_CATEGORIES.map(c => ({ id: c.name, label: c.title })),
  { id: ALL, label: 'ทั้งหมด' },
];

type Mode = 'sell' | 'manage';

export default function SalesPage() {
  const [date, setDate] = useState(todayStr);
  const [channel, setChannel] = useState<Channel>('instore');
  const [mode, setMode] = useState<Mode>('sell');
  const [filter, setFilter] = useState(BEST);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [toggleError, setToggleError] = useState('');

  const menus = useLoad('menus', api.menus.list);
  const sales = useLoad(date, () => api.sales.byDate(date));
  const manage = mode === 'manage';

  const priceOf = (m: Menu) => Math.ceil(getUnitPrice(m, channel));

  function add(m: Menu) {
    setSaved(false);
    setCart(c => ({ ...c, [m.id]: (c[m.id] ?? 0) + 1 }));
  }

  function minus(id: string) {
    setCart(c => {
      const next = { ...c };
      if ((next[id] ?? 0) <= 1) delete next[id];
      else next[id] -= 1;
      return next;
    });
  }

  async function save() {
    const items = Object.entries(cart).flatMap(([menuId, qty]) => {
      const m = menuById.get(menuId);
      return m ? [{ menuId, qty, unitPrice: priceOf(m) }] : [];
    });
    if (!items.length || saving) return;
    setSaving(true);
    try {
      await api.sales.createOrder({ date, channel, items });
      setCart({});
      setSaved(true);
      sales.reload();
    } catch (err) {
      alert('บันทึกไม่สำเร็จ: ' + (err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Optimistic: flip it on screen first, put it back if the server says no.
  async function setFlag(m: Menu, flags: { visible?: boolean; featured?: boolean }) {
    if (!menus.data) return;
    const before = menus.data;
    setToggleError('');
    menus.setData(before.map(x => (x.id === m.id ? { ...x, ...flags } : x)));
    try {
      await api.menus.setFlags(m.id, flags);
    } catch (err) {
      menus.setData(before);
      setToggleError(`เปลี่ยน ${m.name} ไม่สำเร็จ: ${(err as Error).message}`);
    }
  }

  async function removeSale(id: string) {
    if (!confirm('ลบรายการนี้?')) return;
    await api.sales.remove(id);
    sales.reload();
  }

  const all = menus.data ?? [];
  const menuById = new Map(all.map(m => [m.id, m]));
  const shown = all
    .filter(m => filter === ALL || (filter === BEST ? m.featured : m.category === filter))
    .filter(m => manage || m.visible);
  const cartEntries = Object.entries(cart).filter(([id]) => menuById.has(id));
  const cups = cartEntries.reduce((a, [, q]) => a + q, 0);
  const total = cartEntries.reduce((a, [id, q]) => a + priceOf(menuById.get(id)!) * q, 0);
  const dayTotal = (sales.data ?? []).reduce((a, s) => a + s.revenue, 0);

  return (
    <>
      {/* date + channel */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="sale-date">วันที่</label>
        <input
          id="sale-date"
          type="date"
          className="input w-auto"
          value={date}
          onChange={e => setDate(e.target.value || todayStr())}
        />
        <div role="group" aria-label="ช่องทาง" className="flex min-w-[260px] flex-1 gap-1 rounded-2xl bg-surface p-1 shadow-soft whitespace-nowrap">
          {CHANNELS.map(ch => (
            <button
              key={ch}
              type="button"
              aria-pressed={channel === ch}
              onClick={() => setChannel(ch)}
              className={`min-h-10 flex-1 rounded-xl px-2 text-sm cursor-pointer ${channel === ch ? 'bg-accent-soft ring-1 ring-accent' : ''}`}
            >
              <ChannelLogo channel={ch} className="h-5" />
            </button>
          ))}
        </div>
      </div>

      {/* mode */}
      <div role="group" aria-label="โหมด" className="mb-3 grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1 shadow-soft">
        {([['sell', 'ขาย'], ['manage', 'เปิด-ปิดเมนู']] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
            className={`min-h-10 rounded-xl text-sm font-semibold cursor-pointer ${mode === id ? 'bg-ink text-white' : 'text-ink-soft'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* category filter */}
      <nav aria-label="หมวด" className="-mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {FILTERS.map(f => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`min-h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium cursor-pointer ${
              filter === f.id ? 'border-accent bg-accent-soft text-accent-700' : 'border-line bg-surface text-ink'
            }`}
          >
            {f.label}
          </button>
        ))}
      </nav>

      {manage && (
        <p className="mb-3 rounded-xl bg-success-soft px-3 py-2 text-[13px] text-success">
          แตะการ์ด = เปิด/ปิดขาย (หายจากหน้าเมนูลูกค้าทันที) · แตะดาว = ใส่/เอาออกจาก Best seller
        </p>
      )}
      {toggleError && <p className="mb-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{toggleError}</p>}

      {/* menu grid */}
      {!menus.data ? <LoadState error={menus.error} /> : shown.length === 0 ? (
        <Empty>{filter === BEST ? 'ยังไม่มีเมนูใน Best seller · ไปที่ เปิด-ปิดเมนู แล้วแตะดาว' : 'ไม่มีเมนูในหมวดนี้'}</Empty>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {shown.map(m => {
            const qty = cart[m.id] ?? 0;
            const picked = !manage && qty > 0;
            const off = manage && !m.visible;
            return (
              <div key={m.id} className="relative">
                <button
                  type="button"
                  onClick={() => (manage ? setFlag(m, { visible: !m.visible }) : add(m))}
                  aria-label={manage ? `${m.visible ? 'ปิดขาย' : 'เปิดขาย'} ${m.name}` : `เพิ่ม ${m.name}`}
                  className={`flex min-h-[84px] w-full select-none flex-col items-center justify-center gap-1 rounded-2xl border-[1.5px] px-1.5 pt-3 pb-2 text-center shadow-soft transition active:scale-95 cursor-pointer ${
                    picked ? 'border-accent bg-accent-soft' : off ? 'border-line bg-surface-3 opacity-60' : 'border-line-soft bg-surface'
                  }`}
                >
                  <span className="text-[13px] font-semibold leading-tight">{m.name}</span>
                  {manage
                    ? <span className={`text-xs font-semibold ${m.visible ? 'text-success' : 'text-danger'}`}>{m.visible ? 'เปิดขาย' : 'ปิดขาย'}</span>
                    : <span className="num text-[13px] text-accent">{priceOf(m)}.-</span>}
                </button>
                {picked && (
                  <span aria-hidden="true" className="absolute -top-1.5 -right-1 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-accent px-1.5 text-xs font-bold text-white">
                    {qty}
                  </span>
                )}
                {manage && (
                  <button
                    type="button"
                    onClick={() => setFlag(m, { featured: !m.featured })}
                    aria-label={m.featured ? `เอา ${m.name} ออกจาก Best seller` : `ใส่ ${m.name} ใน Best seller`}
                    aria-pressed={m.featured}
                    className="absolute top-0.5 left-0.5 grid size-9 place-items-center rounded-xl cursor-pointer"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        d="M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.9 6.4 20l1.3-6.2L3 9.5l6.3-.7z"
                        fill={m.featured ? '#F2C94C' : 'transparent'}
                        stroke="#C9A05A"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* today's sales */}
      <div className="card mt-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="font-semibold">บันทึกวันนี้</span>
          <span className="num font-semibold text-accent">{thb(dayTotal)}</span>
        </div>
        {!sales.data ? <LoadState error={sales.error} /> : sales.data.length === 0 ? (
          <Empty>ยังไม่มีการบันทึกวันนี้</Empty>
        ) : (
          <div className="divide-y divide-line-soft">
            {sales.data.map(s => (
              <div key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate font-medium">{s.menuName} × {s.qty}</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-soft">
                    <ChannelBadge channel={s.channel} /> <span className="num">{thb(s.unitPrice)}</span>/แก้ว
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="num font-semibold">{thb(s.revenue)}</span>
                  <button className="btn-danger btn-sm" onClick={() => removeSale(s.id)}>ลบ</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* order bar, above the tab bar */}
      {!manage && (
        <>
          <div aria-hidden="true" className="h-36" />
          <section
            aria-label="ออเดอร์"
            className="fixed inset-x-3 bottom-[calc(max(18px,env(safe-area-inset-bottom))+76px)] z-[90] mx-auto max-w-xl rounded-[22px] bg-ink px-3 py-2.5 text-bg shadow-[0_12px_30px_rgba(42,24,16,.28)]"
          >
            {cartEntries.length > 0 && (
              <div className="mb-2 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {cartEntries.map(([id, q]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => minus(id)}
                    aria-label={`ลด ${menuById.get(id)!.name} หนึ่งแก้ว`}
                    className="min-h-8 shrink-0 rounded-full bg-white/12 px-3 text-[13px] cursor-pointer"
                  >
                    {menuById.get(id)!.name} ×{q} <span className="opacity-60">−</span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs text-bg/65">
                  {saved ? 'บันทึกแล้ว · แตะเมนูเพื่อเริ่มออเดอร์ใหม่' : cups ? `${cups} แก้ว` : 'แตะเมนูเพื่อเพิ่ม'}
                </div>
                <div className="num text-2xl font-semibold text-white">{thb(total)}</div>
              </div>
              <button
                type="button"
                onClick={save}
                disabled={!cups || saving}
                className={`min-h-[52px] rounded-2xl px-6 text-base font-bold text-white cursor-pointer disabled:cursor-default ${
                  saved && !cups ? 'bg-success' : cups ? 'bg-accent' : 'bg-ink-mute'
                }`}
              >
                {saving ? 'กำลังบันทึก…' : saved && !cups ? 'บันทึกแล้ว ✓' : 'บันทึก'}
              </button>
            </div>
          </section>
        </>
      )}
    </>
  );
}
