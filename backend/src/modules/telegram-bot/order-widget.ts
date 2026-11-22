import { OrderLifecycleStatus } from '../../common/enums';
import { liveOrderItems } from '../../common/utils/order-items.util';
import type { Order } from '../../entities/order.entity';
import { customerStages } from '../customer-app/customer-app-view';
import { L } from './telegram-locale';
import {
  customerFacingStatus,
  customerTotals,
  formatBusinessDate,
  formatSom,
} from './telegram-order-format';

/**
 * Buyurtma holati kartasi — Telegram widget (Bot API 10.4), 0-bosqich SINOVI.
 *
 * Maqsad: widget oddiy botda productionda ishlaydimi, eski ilova nima
 * ko'rsatadi va karta ochilganda o'zi yangi holatni so'ray oladimi —
 * shuni bilish. Buyruq yashirin (`/widget_sinov`, menyuda yo'q) va faqat
 * shu chatga ulangan mijozning O'Z buyurtmasini ko'rsatadi. Sinov tugagach
 * qaror qilinadi: yo haqiqiy karta, yo olib tashlanadi.
 *
 * Kod yuborilgach o'zgarmaydi, shuning uchun shablon faqat ma'lumot bilan
 * ishlaydi (`chatData` va so'rov javobi — bir xil JSON). Matnlar ma'lumotda
 * keladi (mijoz tilida), shablonda til yo'q.
 */

export const ORDER_WIDGET_COMMAND = '/widget_sinov';

/** Widget → bot so'rovi: `s:<buyurtma raqami>:<auto|tap>`. */
export const ORDER_WIDGET_QUERY_RE = /^s:(\d{1,9}):(auto|tap)$/;

export type OrderWidgetData = {
  v: 1;
  /** Sarlavha: «№ 151 · 3 ta buyum». */
  h: string;
  /** Holat nomi. */
  s: string;
  /** Bosqichlar: d — o'tgan, c — hozirgi, t — oldinda. */
  g: string;
  /** Hozirgi bosqich qatori (vaqti bilan). */
  l: string;
  /** Summa yorlig'i va qiymati; qarz yo'q bo'lsa bo'sh. */
  al: string;
  a: string;
  /** «Yangilash» tugmasi. */
  r: string;
};

export function orderWidgetData(order: Order): OrderWidgetData {
  const stages = customerStages(order);
  const current = stages.find((s) => s.state === 'current') ?? stages[stages.length - 1];
  const items = liveOrderItems(order.items ?? []).length;
  const totals = customerTotals(order);
  const closed = order.status === OrderLifecycleStatus.COMPLETED;
  const status = customerFacingStatus(order.status, order.fulfillmentMode).title;
  const when = current?.at ? ` — ${formatBusinessDate(current.at)}` : '';
  return {
    v: 1,
    h: `№ ${order.orderNumber}${items ? ` · ${L(`${items} ta buyum`, `${items} шт.`, `${items} items`)}` : ''}`,
    s: status,
    g: stages.map((s) => (s.state === 'done' ? 'd' : s.state === 'current' ? 'c' : 't')).join(''),
    l: current ? `${current.title}${when}` : status,
    al:
      totals.remaining > 0.5
        ? closed
          ? L('Qarz', 'Долг', 'Debt')
          : L('To‘lash kerak', 'К оплате', 'To pay')
        : '',
    a: totals.remaining > 0.5 ? formatSom(totals.remaining) : '',
    r: L('Yangilash', 'Обновить', 'Refresh'),
  };
}

/** Widget'ni qo'llamaydigan ilova shu matnni ko'rsatadi — o'zi tushunarli bo'lsin. */
export function orderWidgetCaption(d: OrderWidgetData): string {
  return [d.h, d.l, d.a ? `${d.al}: ${d.a}` : ''].filter(Boolean).join('\n');
}

/**
 * Shablon. Internet yo'q (QuickJS), faqat `TelegramWidget`. Ochilganda
 * `chatData` dan chiziladi, keyin O'ZI so'rov yuboradi (`auto`) — javob
 * kelsa yangi holat; «Yangilash» — qo'lda (`tap`). Pastdagi kulrang qator
 * qaysi yo'l ishlaganini ko'rsatadi (sinov uchun).
 */
export const ORDER_WIDGET_HTML = `<style>
*{box-sizing:border-box;margin:0}
body{font:var(--tg-text-font-size,15px)/1.35 system-ui,sans-serif;color:var(--tg-theme-text-color);padding:12px}
.h{font-weight:600}.m{color:var(--tg-theme-hint-color);font-size:13px}
.g{display:flex;gap:3px;margin:12px 0 6px}.g i{flex:1;height:4px;border-radius:2px;background:var(--tg-theme-hint-color);opacity:.3}
.g i.d{background:#1f9d55;opacity:1}.g i.c{background:#1f9d55;opacity:.55}
.a{display:flex;justify-content:space-between;margin-top:10px}
button{width:100%;margin-top:12px;border:0;border-radius:10px;padding:10px;font:inherit;font-weight:600;background:var(--tg-theme-secondary-bg-color);color:var(--tg-theme-text-color)}
.x{margin-top:8px;font-size:11px}
</style>
<div class="h" id="h"></div><div class="m" id="s"></div>
<div class="g" id="g"></div><div class="m" id="l"></div>
<div class="a" id="ab"><span class="m" id="al"></span><b id="a"></b></div>
<button id="r"></button><div class="m x" id="x"></div>
<script>
var W=window.TelegramWidget,D=null,k=0;
function $(i){return document.getElementById(i)}
function j(t){try{return JSON.parse(t)}catch(e){return null}}
function draw(d,src){if(!d)return;D=d;
$('h').textContent=d.h;$('s').textContent=d.s;$('l').textContent=d.l;
$('g').innerHTML=d.g.split('').map(function(c){return '<i class="'+c+'"></i>'}).join('');
$('ab').style.display=d.a?'flex':'none';$('al').textContent=d.al;$('a').textContent=d.a;
$('r').textContent=d.r;$('x').textContent=src+' · '+new Date().toLocaleTimeString()}
function num(){var m=D&&/\\d+/.exec(D.h);return m?m[0]:''}
function ask(t){if(!num())return;W.request('s:'+num()+':'+t).then(function(a){draw(j(a.result),t+' #'+(++k))},function(e){$('x').textContent=t+': '+(e&&e.code)})}
draw(j(W.chatData),'chatData');
W.onEvent('chatDataChanged',function(){draw(j(W.chatData),'edit')});
W.onEvent('activated',function(){ask('auto')});
$('r').onclick=function(){ask('tap')};
ask('auto');if(W.ready)W.ready();
</script>`;
