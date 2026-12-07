import React, { useEffect, useMemo, useRef, useState } from 'react';
import { displayProviderName, displayQuoteSource, providerDisplayNames, providerTradeLinks } from './lib/provider-data.js';
import { decimalNumberFormat, effectiveTotal, feeFor, feeKnown, formatToman, movementPercentFormat, numberFormat } from './lib/formatting.js';
import { providerInfo } from './lib/provider-info.js';

const eligible = price => price.available && !price.stale && !price.unchanged;
const feeAmount = (price, side, grams) => {
  const fee = feeFor(price, side);
  return fee && !price.feeIncludedInPrice ? price[side] * grams * fee.rate + fee.fixedToman : null;
};
const effectivePerGram = (price, side, grams) => feeKnown(price, side) && price.available && price[side] > 0 ? effectiveTotal(price, side, grams) / grams : null;
const spread = (price, grams) => {
  const buy = effectivePerGram(price, 'buy', grams), sell = effectivePerGram(price, 'sell', grams);
  return buy == null || sell == null ? null : buy - sell;
};
const ageText = seconds => {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  if (value < 60) return `${numberFormat.format(value)} ثانیه پیش`;
  if (value < 3600) return `${numberFormat.format(Math.floor(value / 60))} دقیقه پیش`;
  if (value < 86400) return `${numberFormat.format(Math.floor(value / 3600))} ساعت پیش`;
  return `${numberFormat.format(Math.floor(value / 86400))} روز پیش`;
};
const durationText = seconds => {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  if (value >= 86400) return `${numberFormat.format(Math.floor(value / 86400))} روز`;
  if (value >= 3600) return `${numberFormat.format(Math.floor(value / 3600))} ساعت`;
  if (value >= 60) return `${numberFormat.format(Math.floor(value / 60))} دقیقه`;
  return `${numberFormat.format(value)} ثانیه`;
};

export function DecisionSummary({ prices, grams, movements }) {
  const winners = {};
  for (const side of ['buy', 'sell']) {
    const candidates = prices.filter(p => eligible(p) && p[side] > 0 && feeKnown(p, side));
    candidates.sort((a, b) => side === 'buy' ? effectiveTotal(a, side, grams) - effectiveTotal(b, side, grams) : effectiveTotal(b, side, grams) - effectiveTotal(a, side, grams));
    const first = candidates[0] || null;
    const amount = first ? Math.round(effectiveTotal(first, side, grams)) : null;
    winners[side] = { first, amount, tied: amount == null ? [] : candidates.filter(price => Math.round(effectiveTotal(price, side, grams)) === amount) };
  }
  const buy = winners.buy.first, sell = winners.sell.first;
  const profit = buy && sell ? effectiveTotal(sell, 'sell', grams) - effectiveTotal(buy, 'buy', grams) : null;
  const cards = [
    { side: 'buy', candidates: winners.buy.tied, label: winners.buy.tied.length > 1 ? 'بهترین قیمت مشترک' : 'کمترین هزینه خرید', provider: buy ? winners.buy.tied.slice(0,2).map(p=>displayProviderName(p.site)).join(' و ')+(winners.buy.tied.length>2?` و ${numberFormat.format(winners.buy.tied.length-2)} پلتفرم دیگر`:'') : 'در انتظار نرخ معتبر با کارمزد مشخص', amount: winners.buy.amount, detail: buy ? `برای ${decimalNumberFormat.format(grams)} گرم، با احتساب کارمزد` : 'نرخ‌های قدیمی یا کارمزدهای نامشخص رتبه‌بندی نمی‌شوند.' },
    { side: 'sell', candidates: winners.sell.tied, label: winners.sell.tied.length > 1 ? 'بهترین قیمت مشترک' : 'بیشترین دریافتی فروش', provider: sell ? winners.sell.tied.slice(0,2).map(p=>displayProviderName(p.site)).join(' و ')+(winners.sell.tied.length>2?` و ${numberFormat.format(winners.sell.tied.length-2)} پلتفرم دیگر`:'') : 'در انتظار نرخ معتبر با کارمزد مشخص', amount: winners.sell.amount, detail: sell ? `برای ${decimalNumberFormat.format(grams)} گرم، پس از کسر کارمزد` : 'نرخ‌های قدیمی یا کارمزدهای نامشخص رتبه‌بندی نمی‌شوند.' },
    { side: 'opportunity', label: profit == null ? 'اختلاف احتمالی' : profit > 0 ? 'سود احتمالی' : profit < 0 ? 'زیان احتمالی' : 'اختلاف خالص', provider: buy && sell ? `خرید از ${displayProviderName(buy.site)} · فروش به ${displayProviderName(sell.site)}` : 'در انتظار نرخ‌های معتبر', amount: profit == null ? null : Math.abs(Math.round(profit)), detail: profit == null ? 'برای محاسبه، نرخ خرید و فروش تازه با کارمزد مشخص لازم است.' : `برآورد ${decimalNumberFormat.format(grams)} گرم پس از کارمزدهای شناخته‌شده؛ بدون هزینه انتقال و محدودیت سفارش` },
  ];
  return <section className="decision-summary" role="group" aria-label="بهترین قیمت‌های فعلی و اختلاف احتمالی">{cards.map(card => <article key={card.side} className={`decision-card decision-${card.side}`}>
    <span className="summary-cursor-light" aria-hidden="true" />
    <p id={`${card.side === 'opportunity' ? 'opportunity' : `best-${card.side}`}-heading`} className="decision-label text-xs font-bold text-muted">{card.label}</p>
    <p id={`${card.side === 'opportunity' ? 'opportunity-route' : `best-${card.side}-provider`}`} className="mt-2 text-sm font-semibold">{card.candidates?.length?card.candidates.slice(0,2).map(price=><ProviderIcon key={price.site} site={price.site}/>):null}<span className="decision-provider-name">{card.provider}</span></p>
    <p id={`${card.side === 'opportunity' ? 'opportunity-amount' : `best-${card.side}-amount`}`} className={`decision-amount mt-1 text-2xl font-bold tabular-nums ${card.side === 'buy' ? 'text-buy' : card.side === 'sell' ? 'text-sell' : profit>0?'opportunity-positive':profit<0?'opportunity-negative':''}`}>{card.amount == null ? '—' : card.side==='buy'&&buy?<OdometerValue value={formatToman(card.amount)} numericValue={card.amount} animate={Date.now()-(movements?.[`${buy.site}:buy`]?.changedAt||0)<5000}/>:profit<0&&card.side==='opportunity'?<><bdi dir="ltr">− {numberFormat.format(card.amount)}</bdi> تومان</>:formatToman(card.amount)}</p>
    <p id={`${card.side === 'opportunity' ? 'opportunity-detail' : `best-${card.side}-detail`}`} className="mt-2 text-xs text-muted">{card.detail}</p>
  </article>)}</section>;
}

function OdometerValue({ value, numericValue, animate }) {
  const previous=useRef(null),visual=useRef(null),old=previous.current;
  const reducedMotion=typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const rolling=Boolean(animate&&!reducedMotion&&old&&old.value!==value&&Number.isFinite(old.numericValue));
  const numericEnd=text=>{const match=text.match(/^[\u06f0-\u06f9\u0660-\u0669\u066b\u066c,٬٫.]+/);return match?match[0].length:0;};
  const characters=Array.from(value),numberLength=numericEnd(value),number=characters.slice(0,numberLength),digits=number.filter(character=>/[\u06f0-\u06f9\u0660-\u0669]/.test(character)),oldDigits=old?Array.from(old.value).slice(0,numericEnd(old.value)).filter(character=>/[\u06f0-\u06f9\u0660-\u0669]/.test(character)):[],direction=numericValue>(old?.numericValue||numericValue)?'up':'down';
  useEffect(()=>{previous.current={value,numericValue};if(!rolling||!visual.current)return;const frame=requestAnimationFrame(()=>visual.current?.querySelectorAll('.odometer-digit').forEach(node=>node.classList.add('is-rolling')));return()=>cancelAnimationFrame(frame);},[value,numericValue,rolling]);
  if(!rolling)return <>{value}</>;
  let index=0;
  return <><span className="odometer-visual" ref={visual} aria-hidden="true"><span className="odometer-number" dir="ltr">{number.map((character,position)=>{if(!/[\u06f0-\u06f9\u0660-\u0669]/.test(character))return <React.Fragment key={position}>{character}</React.Fragment>;const place=digits.length-index-1,oldDigit=oldDigits[oldDigits.length-place-1];index++;return oldDigit===character?<React.Fragment key={position}>{character}</React.Fragment>:<span key={position} className={`odometer-digit odometer-roll-${direction}`}><span className="odometer-current">{oldDigit||'۰'}</span><span className="odometer-next">{character}</span></span>;})}</span>{characters.slice(numberLength).length>0&&<span className="odometer-unit" dir="rtl">{characters.slice(numberLength).join('')}</span>}</span><span className="sr-only">{value}</span></>;
}

function ProviderIcon({ site }) {
  const url=providerTradeLinks[site];
  const [fallback,setFallback]=useState(false),[failed,setFailed]=useState(false);
  if(!url||failed)return null;
  const domain=new URL(url).hostname;
  return <img className="decision-provider-icon" src={fallback?`https://www.google.com/s2/favicons/?domain=${domain}&sz=64`:new URL('/favicon.ico',url).href} alt="" aria-hidden="true" loading="lazy" onError={()=>fallback?setFailed(true):setFallback(true)}/>;
}

function ProviderTrend({ price, side, period }) {
  const [candles, setCandles] = useState([]);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    let active = true;
    const hourly = period === '1h';
    const params = new URLSearchParams({ site: price.site, interval: hourly ? '5m' : '1h', limit: hourly ? '12' : '24', grams: '1', from: new Date(Date.now() - (hourly ? 3600000 : 86400000)).toISOString() });
    fetch(`/api/candles?${params}`).then(response => response.ok ? response.json() : []).then(value => { if (active) setCandles(value); }).catch(() => { if (active) setCandles([]); });
    return () => { active = false; };
  }, [price.site, period]);
  const points = candles.map(candle => ({ time: new Date(candle.timestamp).getTime(), value: Number(candle[side]?.close) })).filter(point => point.value > 0);
  if (points.length < 2) return <span className="provider-trend-empty">{candles.length ? 'بدون داده' : '—'}</span>;
  const values = points.map(point => point.value), low = Math.min(...values), high = Math.max(...values), range = high - low || Math.max(Math.abs(high) * .001, 1);
  const path = values.map((value, index) => `${index ? 'L' : 'M'}${(3 + index / (values.length - 1) * 106).toFixed(1)},${(25 - (value - low) / range * 20).toFixed(1)}`).join(' ');
  const change = (values.at(-1) - values[0]) / values[0] * 100;
  const favorable = side === 'buy' ? change < 0 : change > 0;
  const direction = change === 0 ? 'flat' : favorable ? 'favorable' : 'unfavorable';
  const dateFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const label = side === 'buy' ? 'خرید' : 'فروش';
  return <><button type="button" className="provider-trend-trigger" aria-expanded={expanded} aria-label={`نمایش قیمت آغاز و پایان روند ${label} ${displayProviderName(price.site)}`} onClick={() => setExpanded(value => !value)}><svg className="provider-trend-chart" viewBox="0 0 112 30" role="img" aria-label={`روند قیمت ${label} در ${period === '1h' ? 'یک ساعت' : '۲۴ ساعت'}: ${decimalNumberFormat.format(change)} درصد`} style={{ color: direction === 'favorable' ? 'var(--color-positive)' : direction === 'unfavorable' ? 'var(--color-negative)' : 'var(--color-text-secondary)' }}><path d={path} className="provider-trend-line"/><circle cx="109" cy={(25 - (values.at(-1) - low) / range * 20).toFixed(1)} r="2.5" className="provider-trend-end"/></svg><span className="provider-trend-change" style={{ color: direction === 'favorable' ? 'var(--color-positive)' : direction === 'unfavorable' ? 'var(--color-negative)' : 'var(--color-text-secondary)' }}>{change > 0 ? '+' : ''}{decimalNumberFormat.format(change)}٪</span></button><div className="provider-trend-detail" hidden={!expanded}><span>شروع · {dateFormat.format(new Date(points[0].time))} · {formatToman(points[0].value)}</span><span>پایان · {dateFormat.format(new Date(points.at(-1).time))} · {formatToman(points.at(-1).value)}</span></div></>;
}

function FeeBadge({ price, side, grams }) {
  const fee = feeFor(price, side);
  let text, title;
  if (price.feeIncludedInPrice) { text = 'در نرخ منظور شده'; title = 'این نرخ از قبل شامل کارمزد است؛ کارمزد دوباره اضافه نشده است.'; }
  else if (!fee) { text = 'نامشخص'; title = 'مقدار کارمزد از منبع در دسترس نیست.'; }
  else { text = formatToman(feeAmount(price, side, grams)); title = `اجزای کارمزد: ${[fee.rate && `${decimalNumberFormat.format(fee.rate * 100)}٪`, fee.fixedToman && formatToman(fee.fixedToman)].filter(Boolean).join(' + ') || 'بدون کارمزد'} · برای ${decimalNumberFormat.format(grams)} گرم`; }
  const detail = !fee ? 'جزئیات کارمزد نامشخص' : fee.fixedToman ? `${formatToman(fee.fixedToman)} ثابت` : price.feeIncludedInPrice ? 'کارمزد در نرخ اعلامی منظور شده' : fee.rate ? '' : 'بدون کارمزد';
  return <><span className={`fee-badge${!fee && !price.feeIncludedInPrice ? ' fee-unknown' : ''}`} tabIndex="0" title={title} aria-label={`${text}. ${title}`}>{text}{fee?.rate > 0 && !price.feeIncludedInPrice && <span className="fee-rate-inline">{decimalNumberFormat.format(fee.rate * 100)}٪</span>}</span>{detail && <span className="fee-detail">{detail}</span>}</>;
}

function ProviderCell({ price, onInfo, onChart }) {
  const url = providerTradeLinks[price.site];
  const hostname = url ? new URL(url).hostname : '';
  const [fallback, setFallback] = useState(false);
  const [failed, setFailed] = useState(false);
  const favicon = url && !failed ? (fallback ? `https://www.google.com/s2/favicons/?domain=${hostname}&sz=64` : new URL('/favicon.ico', url).href) : '';
  return <td className="provider-column"><div className="flex w-full items-center gap-2 font-semibold">
    {favicon && <img className="provider-logo" src={favicon} alt="" aria-hidden="true" loading="lazy" onError={() => fallback ? setFailed(true) : setFallback(true)} />}
    {url ? <a className="provider-name provider-link" href={url} target="_blank" rel="noopener noreferrer" title={`ورود به وب‌سایت ${displayProviderName(price.site)} در زبانه جدید`} aria-label={`ورود به وب‌سایت ${displayProviderName(price.site)}`}>{displayProviderName(price.site)}</a> : <span className="provider-name">{displayProviderName(price.site)}</span>}
    <button type="button" className="provider-info-button" data-provider-info={price.site} data-provider-info-label={displayProviderName(price.site)} aria-label={`اطلاعات ${displayProviderName(price.site)}`} title={`اطلاعات ${displayProviderName(price.site)}`} onClick={() => onInfo(price)}><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7.2" stroke="currentColor" strokeWidth="1.5"/><path d="M10 9v4m0-6h.01" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg></button>
    <button type="button" className="provider-chart-button" title={`نمایش نمودار ${displayProviderName(price.site)}`} aria-label={`نمایش نمودار ${displayProviderName(price.site)}`} onClick={() => onChart(price.site)}><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 15.5 7.2 11l3 2.4 6.8-8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M12.8 5.4H17v4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg></button>
  </div><div className="provider-metadata"><span className="source-detail">منبع نرخ: {displayQuoteSource(price.source)}</span>{price.available ? <span className={`quote-age${price.stale ? ' quote-age-stale' : ''}`} title={price.stale ? 'آخرین نرخ این ارائه‌دهنده قدیمی است' : 'زمان دریافت آخرین نرخ'}>{price.stale ? `قدیمی · ${ageText(price.ageSeconds)}` : ageText(price.ageSeconds)}</span> : <span className="quote-pending">در انتظار نرخ</span>}{price.available && price.unchanged && <span className="quote-age quote-age-unchanged" title="این نرخ به‌دلیل ثبات طولانی در محاسبات بازار لحاظ نمی‌شود">تقریباً ثابت · {durationText(price.flatSeconds)} · {numberFormat.format(Math.max(0, Number(price.jumpCount) || 0))} تغییر</span>}</div></td>;
}

export function ComparisonRows({ prices, grams, sort, trendSide, trendPeriod, movements, onInfo, onChart, exceptionsOpen, onExceptions }) {
  const rows = useMemo(() => [...prices].sort((a, b) => {
    const status = Number(!eligible(a)) - Number(!eligible(b));
    if (status) return status;
    const value = price => {
      switch (sort.key) {
        case 'buyPrice': return eligible(price) && feeKnown(price, 'buy') ? effectiveTotal(price, 'buy', grams) : null;
        case 'sellPrice': return eligible(price) && feeKnown(price, 'sell') ? effectiveTotal(price, 'sell', grams) : null;
        case 'buyFee': return feeAmount(price, 'buy', grams);
        case 'sellFee': return feeAmount(price, 'sell', grams);
        case 'spread': return eligible(price) ? spread(price, grams) : null;
      }
      return null;
    };
    const av = value(a), bv = value(b);
    if (av == null && bv != null) return 1;
    if (bv == null && av != null) return -1;
    const delta = av == null ? 0 : av - bv;
    return (sort.direction === 'asc' ? delta : -delta) || displayProviderName(a.site).localeCompare(displayProviderName(b.site), 'fa');
  }), [prices, grams, sort]);
  const usable = prices.filter(price => eligible(price) && price.buy > 0 && price.sell > 0);
  const buyValues = usable.filter(price => feeKnown(price, 'buy')).map(price => effectiveTotal(price, 'buy', grams));
  const sellValues = usable.filter(price => feeKnown(price, 'sell')).map(price => effectiveTotal(price, 'sell', grams));
  const bestBuy = buyValues.length ? Math.min(...buyValues) : Infinity;
  const bestSell = sellValues.length ? Math.max(...sellValues) : -Infinity;
  const movementDuration = 5000;
  const primary = rows.filter(price => !price.stale && price.available);
  const deferred = rows.filter(price => price.stale || !price.available);
  const staleCount = prices.filter(price => price.available && price.stale).length;
  const pendingCount = prices.filter(price => !price.available).length;
  const renderPriceRow = price => {
    const quoteReady = price.available && price.buy > 0 && price.sell > 0;
    const cells = ['buy', 'sell'].map(side => {
      const key = `${price.site}:${side}`;
      const movement = movements[key];
      const visible = Boolean(movement?.changedAt && Date.now() - movement.changedAt < movementDuration);
      const total = quoteReady && feeKnown(price, side) ? effectiveTotal(price, side, grams) : null;
      const isBest = eligible(price) && (side === 'buy' ? total === bestBuy : total === bestSell);
      return <td key={side} className={isBest ? 'best-effective' : undefined}><span className={`quote-line number${visible ? ` quote-${movement.direction}` : ''}`}>{quoteReady ? <OdometerValue value={formatToman(price[side])} numericValue={price[side]} animate={Boolean(visible&&!price.stale)}/> : '—'}</span>{visible && <span className={`movement-indicator movement-${movement.direction}`} style={{ animationDelay: `${-(Date.now() - movement.changedAt)}ms` }} title={`قیمت ${side === 'buy' ? 'خرید' : 'فروش'} ${movementPercentFormat.format(Math.abs(movement.changePercent))}٪ ${movement.direction === 'up' ? 'افزایش' : 'کاهش'} یافت`} aria-label={`قیمت ${side === 'buy' ? 'خرید' : 'فروش'} ${movementPercentFormat.format(Math.abs(movement.changePercent))}٪ ${movement.direction === 'up' ? 'افزایش' : 'کاهش'} یافت`}>{movement.direction === 'up' ? '↑' : '↓'} {movementPercentFormat.format(Math.abs(movement.changePercent))}٪</span>}<span className={`effective-line ${total == null ? '' : 'effective-price number'}`}>{total == null ? quoteReady ? 'مبلغ نهایی: نامشخص' : 'در انتظار نرخ' : <OdometerValue value={formatToman(total)} numericValue={total} animate={Boolean(visible&&!price.stale)}/>}</span></td>;
    });
    const difference = quoteReady && !price.stale ? spread(price, grams) : null;
    return <tr key={price.site} className={!price.available ? 'pending-row' : price.stale ? 'stale-row' : undefined}>
      <ProviderCell price={price} onInfo={onInfo} onChart={onChart} />
      <td className="trend-column provider-trend-cell" data-provider={price.site}><ProviderTrend price={price} side={trendSide} period={trendPeriod} /></td>
      {cells}
      <td className="fee-column">{quoteReady ? <FeeBadge price={price} side="buy" grams={grams} /> : <><span className="fee-badge fee-unknown">نامشخص</span><span className="fee-detail">جزئیات کارمزد نامشخص</span></>}</td>
      <td className="fee-column">{quoteReady ? <FeeBadge price={price} side="sell" grams={grams} /> : <><span className="fee-badge fee-unknown">نامشخص</span><span className="fee-detail">جزئیات کارمزد نامشخص</span></>}</td>
      <td className={`spread-column ${difference == null ? 'text-muted' : `number ${difference < 0 ? 'spread-negative' : 'spread-positive'}`}`}>{difference == null ? '—' : formatToman(difference)}</td>
    </tr>;
  };
  return <tbody id="comparison-rows">{primary.map(renderPriceRow)}{deferred.length > 0 && <><tr className="provider-exceptions-summary-row"><td colSpan="7"><details id="provider-exceptions-disclosure" className="provider-exceptions-disclosure" open={exceptionsOpen} onToggle={event => onExceptions(event.currentTarget.open)}><summary>قدیمی: {numberFormat.format(staleCount)} · بدون نرخ: {numberFormat.format(pendingCount)}</summary></details></td></tr>{deferred.map(renderPriceRow)}</>}</tbody>;
}

export function PriceLandscape({ rows, grams, sort, hidden, pinned, hovered, focused, onPin, onHover, onFocus }) {
  const [exceptionsOpen, setExceptionsOpen] = useState(false);
  const sortedRows = useMemo(() => [...rows].sort((a,b) => {
    const status = Number(!eligible(a)) - Number(!eligible(b));
    if (status) return status;
    const value = price => sort.key === 'buyPrice' ? (eligible(price)&&feeKnown(price,'buy')?effectiveTotal(price,'buy',grams):null) : sort.key === 'sellPrice' ? (eligible(price)&&feeKnown(price,'sell')?effectiveTotal(price,'sell',grams):null) : sort.key === 'buyFee' ? feeAmount(price,'buy',grams) : sort.key === 'sellFee' ? feeAmount(price,'sell',grams) : eligible(price)?spread(price,grams):null;
    const av=value(a),bv=value(b); if(av==null&&bv!=null)return 1;if(bv==null&&av!=null)return -1;
    return (sort.direction==='asc'?1:-1)*((av??0)-(bv??0))||displayProviderName(a.site).localeCompare(displayProviderName(b.site),'fa');
  }), [rows, sort, grams]);
  const candidateValues={buy:[],sell:[]};
  for(const price of sortedRows)if(eligible(price)&&price.buy>0&&price.sell>0)for(const side of ['buy','sell'])if(feeKnown(price,side))candidateValues[side].push(effectiveTotal(price,side,grams));
  const bounds=Object.fromEntries(['buy','sell'].map(side=>[side,{min:candidateValues[side].length?Math.min(...candidateValues[side]):null,max:candidateValues[side].length?Math.max(...candidateValues[side]):null}]));
  const main=sortedRows.filter(price=>price.available&&!price.stale), deferred=sortedRows.filter(price=>!price.available||price.stale);
  const active=pinned||focused||hovered;
  const makeRow=price=>{const hasQuote=price.available&&price.buy>0&&price.sell>0;return <article key={price.site} className={`landscape-provider${!price.available?' is-pending':price.stale?' is-stale':''}${active===price.site?' is-spotlight':''}${pinned===price.site?' is-pinned':''}`} data-provider={price.site} tabIndex="0" role="button" aria-pressed={pinned===price.site} aria-label={`تمرکز روی ${displayProviderName(price.site)}؛ ${!price.available?'در انتظار نرخ':price.stale?'نرخ قدیمی':ageText(price.ageSeconds)}؛ خرید ${hasQuote?formatToman(price.buy):'ناموجود'}؛ فروش ${hasQuote?formatToman(price.sell):'ناموجود'}`} onClick={()=>onPin(price.site)} onPointerEnter={event=>event.pointerType!=='touch'&&onHover(price.site)} onPointerLeave={event=>event.pointerType!=='touch'&&onHover('')} onFocus={()=>onFocus(price.site)} onBlur={event=>!event.currentTarget.contains(event.relatedTarget)&&onFocus('')} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onPin(price.site)}}}>
    <div className="landscape-provider-heading"><span className="landscape-provider-name">{displayProviderName(price.site)}</span><span className="landscape-provider-state">{!price.available?'در انتظار نرخ':price.stale?'نرخ قدیمی':ageText(price.ageSeconds)}</span></div>
    <div className="landscape-tracks">{['buy','sell'].map(side=>{const effective=hasQuote&&eligible(price)&&feeKnown(price,side)?effectiveTotal(price,side,grams):null;const best=side==='buy'?(candidateValues.buy.length?Math.min(...candidateValues.buy):Infinity):(candidateValues.sell.length?Math.max(...candidateValues.sell):-Infinity);const knownBest=Number.isFinite(best);const isBest=effective!=null&&knownBest&&effective===best;const difference=effective==null||!knownBest?null:side==='buy'?effective-best:best-effective;const {min,max}=bounds[side];const score=effective==null||!knownBest?null:max===min?1:side==='buy'?(max-effective)/(max-min):(effective-min)/(max-min);return <div key={side} className={`landscape-track landscape-${side}${isBest?' is-best':''}`}><span className="landscape-track-label">{side==='buy'?'خرید':'فروش'}</span><span className="landscape-track-quote number">{hasQuote&&price[side]>0?formatToman(price[side]):'—'}</span><span className={`landscape-track-difference number${isBest?' is-best':''}`}>{difference==null?'اختلاف نامشخص':isBest?'بهترین پیشنهاد':`${formatToman(difference)} تا بهترین`}</span><span className="landscape-track-bar"><span className={`landscape-track-fill${isBest?' is-best':''}${score==null?' is-unavailable':''}`} style={score==null?undefined:{'--landscape-score':`${Math.max(0,Math.min(1,score))*100}%`}}/></span><span className="landscape-effective number">{effective==null?'مبلغ مؤثر نامشخص':`مؤثر: ${formatToman(effective)}`}</span></div>;})}</div>
  </article>;};
  const staleCount=deferred.filter(price=>price.available&&price.stale).length,pendingCount=deferred.filter(price=>!price.available).length;
  return <div id="price-landscape" className={`price-landscape${active?' has-spotlight':''}`} role="region" aria-label="نمای مقایسه بصری قیمت ارائه‌دهندگان" hidden={hidden}><p className="landscape-legend">نوار بلندتر = قیمت رقابتی‌تر</p>{main.map(makeRow)}{deferred.length>0&&<details id="price-landscape-exceptions" className="provider-exceptions-disclosure landscape-exceptions-disclosure" open={exceptionsOpen||deferred.some(price=>price.site===active)} onToggle={event=>setExceptionsOpen(event.currentTarget.open)}><summary>قدیمی: {numberFormat.format(staleCount)} · بدون نرخ: {numberFormat.format(pendingCount)}</summary>{deferred.map(makeRow)}</details>}</div>;
}

export function ProviderHeatmap({ prices, grams, metric, pinned, hovered, focused, onPin, onHover, onFocus, onProvider }) {
  const key = metric === 'buy' ? 'buyPrice' : metric === 'sell' ? 'sellPrice' : 'spread';
  const candidates = prices.map(price => ({ price, value: !eligible(price) ? null : metric === 'spread' ? spread(price, grams) : feeKnown(price, metric) ? effectiveTotal(price, metric, grams) : null })).filter(item => item.value != null).sort((a,b) => metric === 'sell' ? b.value-a.value : a.value-b.value);
  const low = Math.min(...candidates.map(item=>item.value)), high = Math.max(...candidates.map(item=>item.value));
  const active=pinned||focused||hovered;
  return <div id="provider-heatmap-grid" className={`provider-heatmap-grid${active?' has-spotlight':''}`}>{candidates.map(({price,value},index)=>{const range=high-low;const score=range===0?1:Math.max(0,Math.min(1,metric==='sell'?(value-low)/range:(high-value)/range));const colorScore=Math.pow(score,.82),stops=[0,.34,.72,1],palettes=['var(--heatmap-slate)','var(--heatmap-graphite)','var(--heatmap-copper)','var(--heatmap-gold)'];const segment=Math.min(2,stops.findIndex((stop,i)=>i<stops.length-1&&colorScore<=stops[i+1]));const start=segment<0?2:segment;const blend=(colorScore-stops[start])/(stops[start+1]-stops[start]);const best=index===0;const siteURL=providerTradeLinks[price.site];const domain=siteURL?new URL(siteURL).hostname:'';return <button key={price.site} type="button" className={`heatmap-tile${best?' is-best':''}${colorScore>=.72?' is-rich':''}${active===price.site?' is-spotlight':''}${pinned===price.site?' is-pinned':''}`} data-provider={price.site} aria-pressed={pinned===price.site} onClick={()=>onPin(price.site)} onPointerEnter={event=>event.pointerType!=='touch'&&onHover(price.site)} onPointerLeave={event=>event.pointerType!=='touch'&&onHover('')} onFocus={()=>onFocus(price.site)} onBlur={event=>!event.currentTarget.contains(event.relatedTarget)&&onFocus('')} style={{'--heatmap-from':palettes[start],'--heatmap-to':palettes[start+1],'--heatmap-blend':`${Math.max(0,Math.min(1,blend))*100}%`}} title={`${displayProviderName(price.site)} · ${metric==='buy'?'خرید مؤثر':metric==='sell'?'فروش مؤثر':'اختلاف مؤثر'}: ${formatToman(value)}`}><strong className="heatmap-value number">{formatToman(value)}</strong><span className="heatmap-provider-identity">{domain&&<img className="heatmap-provider-icon" src={`https://www.google.com/s2/favicons/?domain=${domain}&sz=64`} alt=""/>}<span className="heatmap-provider-name">{displayProviderName(price.site)}</span></span><span className="heatmap-support"><span className="heatmap-difference number">{best?'بهترین مقدار':`${formatToman(Math.abs(value-candidates[0].value))} تا بهترین`}</span><span className="heatmap-rank">{best?'بهترین پیشنهاد':`رتبه ${numberFormat.format(index+1)}`}</span></span></button>;})}</div>;
}

export function ProviderDialog({ price, onClose }) {
  const dialogRef=useRef(null);
  useEffect(()=>{const dialog=dialogRef.current;if(!dialog)return;if(price&&!dialog.open)dialog.showModal();else if(!price&&dialog.open)dialog.close();},[price]);
  if (!price) return null;
  const info=providerInfo[price.site]||{},unavailable='—';
  const row=(title,value)=><div key={title}><dt>{title}</dt><dd>{value||unavailable}</dd></div>;
  const section=(title,rows)=><section className="provider-info-section" key={title}><h3>{title}</h3><dl className="provider-info-list">{rows}</dl></section>;
  return <dialog ref={dialogRef} id="provider-info-dialog" className="provider-info-dialog" aria-labelledby="provider-info-title" onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>event.target===event.currentTarget&&onClose()}><div className="provider-info-header"><div><span className="provider-info-beta">بتا · دریافت فیزیکی</span><h2 id="provider-info-title">{displayProviderName(price.site)}</h2></div><form method="dialog"><button className="provider-info-close" type="submit" aria-label="بستن پنجره" onClick={onClose}>×</button></form></div><div className="provider-info-content">{section('شرایط دریافت',[row('حداقل خرید آنلاین',info.minimumPurchase),row('حداقل موجودی لازم برای درخواست',info.minimum),row('محصول‌ها و وزن‌ها',info.products),row('روش دریافت',info.method)])}{section('هزینه‌های دریافت',[row('کارمزد تحویل',info.deliveryCost),row('هزینه ساخت و بسته‌بندی',info.makingCost),row('ارسال',info.shippingCost)])}</div><div className="provider-info-sources"><span>— یعنی این مورد در منبع پیدا نشد.</span><div className="provider-info-source-links">{(info.sources||[]).map(source=><a href={source.href} target="_blank" rel="noopener noreferrer" key={source.href}>{source.label}</a>)}</div></div></dialog>;
}

