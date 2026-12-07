import React, { createElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import dashboardMarkup from './dashboard.html?raw';
import { DecisionSummary, ComparisonRows, PriceLandscape, ProviderHeatmap, ProviderDialog } from './components.jsx';
import { HistoryOverview, BestOfferTimeline, DailyRange, ProviderHistoryPreview } from './market-charts.jsx';
import { displayProviderName } from './lib/provider-data.js';
import './styles/app.css';
import './styles/styles.css';
import './styles/provider-info.css';
import './styles/chart-overlays.css';
import './styles/history-overview.css';
import './styles/best-offer-timeline.css';
import './styles/daily-range.css';

const booleanAttributes = new Set(['hidden', 'disabled', 'checked', 'selected', 'multiple', 'required', 'autofocus', 'open', 'controls', 'loop', 'muted', 'readonly', 'async', 'defer', 'novalidate', 'formnovalidate']);
const propertyNames = {
  class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', colspan: 'colSpan', rowspan: 'rowSpan',
  datetime: 'dateTime', maxlength: 'maxLength', minlength: 'minLength', autocomplete: 'autoComplete', autofocus: 'autoFocus',
  novalidate: 'noValidate', formnovalidate: 'formNoValidate', srcset: 'srcSet', crossorigin: 'crossOrigin', viewbox: 'viewBox',
  preserveaspectratio: 'preserveAspectRatio', 'stroke-width': 'strokeWidth', 'stroke-linecap': 'strokeLinecap', 'stroke-linejoin': 'strokeLinejoin',
  'stroke-miterlimit': 'strokeMiterlimit', 'stroke-dasharray': 'strokeDasharray', 'stroke-dashoffset': 'strokeDashoffset',
  'fill-rule': 'fillRule', 'clip-rule': 'clipRule', 'clip-path': 'clipPath', 'text-anchor': 'textAnchor', 'vector-effect': 'vectorEffect',
  'dominant-baseline': 'dominantBaseline', 'xlink:href': 'xlinkHref',
};

function parseInlineStyle(value) {
  return Object.fromEntries(value.split(';').map(rule => rule.trim()).filter(Boolean).map(rule => {
    const colon = rule.indexOf(':');
    if (colon < 0) return ['', ''];
    return [rule.slice(0, colon).trim().replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()), rule.slice(colon + 1).trim()];
  }).filter(([property]) => property));
}

function markupTree() {
  const parsed = new DOMParser().parseFromString(dashboardMarkup, 'text/html');
  return [...parsed.body.childNodes];
}

function treeToReact(node, key, state) {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue;
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const tag = node.tagName.toLowerCase();
  const id = node.id;

  if (id === 'decision-summary') return <DecisionSummary prices={state.prices} grams={state.grams} movements={state.movements} key={key} />;
  if (id === 'comparison-rows') return <ComparisonRows key={key} prices={state.prices} grams={state.grams} sort={state.sort} trendSide={state.trendSide} trendPeriod={state.trendPeriod} movements={state.movements} onInfo={state.onInfo} onChart={state.onChart} exceptionsOpen={state.exceptionsOpen} onExceptions={state.setExceptionsOpen} />;
  if (id === 'price-landscape') return <PriceLandscape key={key} rows={state.prices} grams={state.grams} sort={state.sort} hidden={state.view !== 'landscape'} pinned={state.spotlightPinned} hovered={state.spotlightHovered} focused={state.spotlightFocused} onPin={state.onSpotlightPin} onHover={state.setSpotlightHovered} onFocus={state.setSpotlightFocused} />;
  if (id === 'provider-heatmap-grid') return <ProviderHeatmap key={key} prices={state.prices} grams={state.grams} metric={state.heatMetric} pinned={state.spotlightPinned} hovered={state.spotlightHovered} focused={state.spotlightFocused} onPin={state.onSpotlightPin} onHover={state.setSpotlightHovered} onFocus={state.setSpotlightFocused} />;
  if (id === 'history-overview') return <HistoryOverview key={key} prices={state.prices} grams={state.grams} site={state.historySite} setSite={state.setHistorySite} side={state.historySide} setSide={state.setHistorySide} range={state.historyRange} setRange={state.setHistoryRange} hidden={state.marketTab !== 'history'} />;
  if (id === 'best-offer-timeline') return <BestOfferTimeline key={key} prices={state.prices} grams={state.grams} side={state.offerSide} setSide={state.setOfferSide} range={state.offerRange} setRange={state.setOfferRange} hidden={state.marketTab !== 'offers'} />;
  if (id === 'provider-history-preview') return <ProviderHistoryPreview key={key} hidden={state.marketTab !== 'provider-preview'} />;
  if (id === 'daily-range') return <DailyRange key={key} prices={state.prices} grams={state.grams} onOpenChart={state.onOpenMedianChart} />;

  const props = { key };
  for (const attr of node.attributes) {
    const name = attr.name.toLowerCase();
    const prop = propertyNames[name] || name;
    if (name === 'style') props.style = parseInlineStyle(attr.value);
    else if (booleanAttributes.has(name)) props[prop] = true;
    else props[prop] = attr.value;
  }

  if (id === 'status') props['data-feed-state'] = state.status;
  if (node.classList.contains('analytics-tabs')) props.ref = state.analyticsTabsRef;
  if (id === 'status-message') {
    props.hidden = state.status === 'healthy';
    const message = state.status === 'error'
      ? 'دریافت قیمت‌ها ناموفق بود؛ اتصال سرور را بررسی کنید.'
      : state.status === 'stale'
        ? 'در حال حاضر نرخ تازه‌ای در دسترس نیست.'
        : 'در حال دریافت قیمت‌ها…';
    return createElement(tag, props, message);
  }
  if (id === 'status-check') props.hidden = state.status !== 'healthy';
  if (id === 'status-time') {
    props.dateTime = state.checkedAt?.toISOString() || '';
    const text = state.checkedAt ? new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(state.checkedAt) : '';
    return createElement(tag, props, text);
  }
  if (id === 'provider-trend-meaning') return createElement(tag, props, state.trendSide === 'buy' ? 'سبز: بهتر برای خریدار' : 'سبز: بهتر برای فروشنده');
  if (id === 'grams') { props.value = state.grams; props.onChange = event => state.setGrams(Math.min(10000, Math.max(.001, Number(event.target.value) || 1))); }
  if (id === 'comparison-table') props.className = `comparison-table ${state.feesVisible ? '' : 'fees-hidden'}`;
  if (id === 'comparison-table') props.hidden = state.view !== 'table';
  if (id === 'fee-columns-toggle' || node.classList.contains('table-scroll-hint')) props.hidden = state.view !== 'table';
  if (node.classList.contains('table-scroll')) {
    props['aria-label'] = state.view === 'table' ? 'جدول قابل پیمایش افقی' : state.view === 'landscape' ? 'نمای بصری مقایسه قیمت ارائه‌دهندگان' : 'نقشه حرارتی مقایسه ارائه‌دهندگان';
    props.tabIndex = state.view === 'table' ? 0 : -1;
  }
  if (id === 'provider-heatmap') props.hidden = state.view !== 'heatmap';
  if (id === 'fee-columns-toggle') { props['aria-expanded'] = state.feesVisible; props.onClick = () => state.setFeesVisible(value => !value); }
  if (id === 'history-tab' || id === 'offers-tab' || id === 'advanced-chart-tab' || id === 'provider-preview-tab') {
    const tab = id === 'history-tab' ? 'history' : id === 'offers-tab' ? 'offers' : id === 'provider-preview-tab' ? 'provider-preview' : 'chart';
    props['aria-selected'] = state.marketTab === tab;
    props.tabIndex = state.marketTab === tab ? 0 : -1;
    props.onClick = () => state.setMarketTab(tab);
  }
  if (id === 'history-overview') props.hidden = state.marketTab !== 'history';
  if (id === 'best-offer-timeline') props.hidden = state.marketTab !== 'offers';
  if (id === 'chart-panel') props.hidden = state.marketTab !== 'chart';
  if (id === 'provider-history-preview') props.hidden = state.marketTab !== 'provider-preview';
  if (id === 'history-site') { props.value = state.historySite; props.onChange = event => state.setHistorySite(event.target.value); }
  if (id === 'history-side') { props.value = state.historySide; props.onChange = event => state.setHistorySide(event.target.value); }
  if (id === 'best-offer-side') { props.value = state.offerSide; props.onChange = event => state.setOfferSide(event.target.value); }
  if (id === 'chart-site') { props.value = state.chartSite; props.onChange = event => state.setChartSite(event.target.value); }
  if (id === 'chart-side') { props.value = state.chartSide; props.onChange = event => state.setChartSide(event.target.value); }
  if (id === 'chart-compare-count') return <span id={id} key={key}>{state.chartComparisons.length || ''}</span>;

  const view = node.dataset.comparisonView;
  const sortKey = node.dataset.sortKey;
  const trendSide = node.dataset.providerTrendSide;
  const trendPeriod = node.dataset.providerTrendPeriod;
  const marketTab = node.dataset.marketTab;
  const historyRange = node.dataset.historyRange;
  const offerRange = node.dataset.offerRange;
  const heatMetric = node.dataset.heatmapMetric;
  if (view) props['aria-pressed'] = state.view === view;
  if (sortKey) {
    const active = state.sort.key === sortKey;
    props['aria-pressed'] = active;
    props.onClick = () => state.setSort(current => ({ key: sortKey, direction: current.key === sortKey ? current.direction === 'asc' ? 'desc' : 'asc' : sortKey === 'sellPrice' ? 'desc' : 'asc' }));
  }
  if (trendSide) props['aria-pressed'] = state.trendSide === trendSide;
  if (trendPeriod) props['aria-pressed'] = state.trendPeriod === trendPeriod;
  if (marketTab) props['aria-selected'] = state.marketTab === marketTab;
  if (historyRange) props['aria-pressed'] = state.historyRange === historyRange;
  if (offerRange) props['aria-pressed'] = state.offerRange === offerRange;
  if (heatMetric) props['aria-pressed'] = state.heatMetric === heatMetric;
  if (node.dataset.themeToggle !== undefined) {
    props['aria-label'] = state.theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
    props['aria-pressed'] = state.theme === 'light';
    props.onClick = () => state.setTheme(value => value === 'light' ? 'dark' : 'light');
  }
  if (view) props.onClick = () => state.setView(view);
  if (trendSide) props.onClick = () => state.setTrendSide(trendSide);
  if (trendPeriod) props.onClick = () => state.setTrendPeriod(trendPeriod);
  if (marketTab) props.onClick = () => state.setMarketTab(marketTab);
  if (historyRange) props.onClick = () => state.setHistoryRange(historyRange);
  if (offerRange) props.onClick = () => state.setOfferRange(offerRange);
  if (heatMetric) props.onClick = () => state.setHeatMetric(heatMetric);
  if (node.classList.contains('chart-compare-trigger')) props['aria-expanded'] = state.chartCompareOpen;
  if (id === 'chart-compare-menu') props.hidden = !state.chartCompareOpen;
  if (id === 'chart-compare-trigger') props.onClick = () => state.setChartCompareOpen(value => !value);
  if (id === 'chart-compare-close') props.onClick = () => state.setChartCompareOpen(false);
  if (marketTab) props.onKeyDown = event => {
    const direction = event.key === 'ArrowLeft' ? 1 : event.key === 'ArrowRight' ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    const tabs = [...document.querySelectorAll('[data-market-tab]')];
    const next = tabs[(tabs.indexOf(event.currentTarget) + direction + tabs.length) % tabs.length];
    next?.focus();
    next?.click();
  };
  if (node.dataset.sortIcon) props.style = { ...(props.style || {}), transform: state.sort.key === node.dataset.sortIcon && state.sort.direction === 'desc' ? 'rotate(180deg)' : 'rotate(0deg)' };
  if (tag === 'th' && node.querySelector('[data-sort-key]')) {
    const key = node.querySelector('[data-sort-key]').dataset.sortKey;
    props['aria-sort'] = state.sort.key === key ? state.sort.direction === 'asc' ? 'ascending' : 'descending' : 'none';
  }

  if (id === 'chart-site') {
    props.disabled = state.prices.length === 0;
    const options = [...state.prices.map(price => <option key={price.site} value={price.site}>{displayProviderName(price.site)}</option>), <option key="median" value="__market_median__">میانه همه پلتفرم‌ها</option>];
    props.value = state.chartSite;
    return createElement(tag, props, ...options);
  }
  if (id === 'chart-sites') return <div id="chart-sites">{state.prices.map(price => <label className="chart-site-option" key={price.site}><input type="checkbox" value={price.site} checked={state.chartComparisons.includes(price.site)} onChange={event => state.setChartComparisons(current => event.target.checked ? [...current, price.site] : current.filter(site => site !== price.site))} /><span>{displayProviderName(price.site)}</span></label>)}</div>;

  const children = [...node.childNodes].map((child, index) => treeToReact(child, `${key}.${index}`, state)).filter(child => child !== null);
  return createElement(tag, props, ...children);
}

function Dashboard() {
  const [prices, setPrices] = useState([]);
  const [status, setStatus] = useState('loading');
  const [checkedAt, setCheckedAt] = useState(null);
  const [grams, setGrams] = useState(1);
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('gold-price-dashboard-theme') === 'light' ? 'light' : 'dark'; } catch { return 'dark'; } });
  const [sort, setSort] = useState({ key: 'buyPrice', direction: 'asc' });
  const [view, setView] = useState('table');
  const [feesVisible, setFeesVisible] = useState(false);
  const [trendSide, setTrendSide] = useState('buy');
  const [trendPeriod, setTrendPeriod] = useState('24h');
  const [heatMetric, setHeatMetric] = useState('buy');
  const [marketTab, setMarketTab] = useState('history');
  const [historySite, setHistorySite] = useState('');
  const [historySide, setHistorySide] = useState('buy');
  const [historyRange, setHistoryRange] = useState('24h');
  const [offerSide, setOfferSide] = useState('buy');
  const [offerRange, setOfferRange] = useState('24h');
  const [chartSite, setChartSite] = useState('');
  const [chartSide, setChartSide] = useState('buy');
  const [chartComparisons, setChartComparisons] = useState([]);
  const [chartCompareOpen, setChartCompareOpen] = useState(false);
  const [exceptionsOpen, setExceptionsOpen] = useState(false);
  const [spotlightPinned, setSpotlightPinned] = useState('');
  const [spotlightHovered, setSpotlightHovered] = useState('');
  const [spotlightFocused, setSpotlightFocused] = useState('');
  const [selectedProvider, setSelectedProvider] = useState(null);
  const movementsRef = useRef({});
  const chartController = useRef(null);
  const analyticsTabsRef = useRef(null);
  const [movementVersion, setMovementVersion] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/prices');
      if (!response.ok) throw new Error('Prices request failed');
      const next = await response.json();
      const movements = { ...movementsRef.current };
      for (const price of next) for (const side of ['buy', 'sell']) {
        const key = `${price.site}:${side}`;
        const previous = movements[key];
        if (price.available && price[side] > 0) movements[key] = previous && previous.value !== price[side]
          ? { value: price[side], direction: price[side] > previous.value ? 'up' : 'down', changePercent: (price[side] - previous.value) / previous.value * 100, changedAt: Date.now() }
          : previous || { value: price[side], direction: '', changePercent: 0, changedAt: 0 };
      }
      movementsRef.current = movements;
      setPrices(next);
      setMovementVersion(value => value + 1);
      setStatus(next.some(price => price.available && !price.stale) ? 'healthy' : 'stale');
      setCheckedAt(new Date());
      window.dispatchEvent(new CustomEvent('gold-prices-updated', { detail: { prices: next, grams } }));
    } catch { setStatus('error'); }
  }, [grams]);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  useLayoutEffect(() => {
    const tabs = analyticsTabsRef.current;
    if (!tabs) return undefined;
    const positionIndicator = () => {
      const activeTab = tabs.querySelector('[data-market-tab][aria-selected="true"]');
      if (!activeTab) return;
      tabs.style.setProperty('--analytics-indicator-x', `${activeTab.offsetLeft}px`);
      tabs.style.setProperty('--analytics-indicator-width', `${activeTab.offsetWidth}px`);
    };
    positionIndicator();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', positionIndicator);
      return () => window.removeEventListener('resize', positionIndicator);
    }
    const observer = new ResizeObserver(positionIndicator);
    observer.observe(tabs);
    return () => observer.disconnect();
  }, [marketTab]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'light' ? '#E9EDF3' : '#0D1117';
    try { localStorage.setItem('gold-price-dashboard-theme', theme); } catch {}
    window.dispatchEvent(new CustomEvent('dashboard-theme-change', { detail: { theme } }));
  }, [theme]);
  useEffect(() => { if (!historySite && prices.length) setHistorySite(prices[0].site); }, [prices, historySite]);
  useEffect(() => { if (!chartSite && prices.length) setChartSite(prices[0].site); }, [prices, chartSite]);
  useEffect(() => {
    if (!chartCompareOpen) return undefined;
    const closeOutside = event => { if (!event.target.closest('.chart-compare-wrap')) setChartCompareOpen(false); };
    const closeEscape = event => { if (event.key === 'Escape') { setChartCompareOpen(false); document.getElementById('chart-compare-trigger')?.focus(); } };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeEscape); };
  }, [chartCompareOpen]);
  useEffect(() => {
    if (marketTab !== 'chart' || chartController.current) return undefined;
    let active = true;
    const loadLibrary = () => new Promise(resolve => {
      if (window.TradingView?.widget) return resolve();
      const script = document.createElement('script');
      script.src = '/charting_library/charting_library.standalone.js';
      script.onload = resolve;
      script.onerror = resolve;
      document.head.append(script);
    });
    loadLibrary().then(async () => {
      if (!active) return;
      const { createChartController } = await import('./charting/chart-widget.js');
      if (!active) return;
      const controller = createChartController({
        numberFormat: new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }),
        decimalNumberFormat: new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }),
        displayProviderName,
      });
      chartController.current = controller;
      controller.updateChartSites(prices);
    });
    return () => {
      active = false;
      chartController.current?.destroy();
      chartController.current = null;
    };
  }, [marketTab === 'chart']);
  useEffect(() => { chartController.current?.updateChartSites(prices); }, [prices]);
  useEffect(() => { chartController.current?.syncChartSymbol(); }, [chartSite, chartSide, grams, chartComparisons]);

  const onInfo = useCallback(price => setSelectedProvider(price), []);
  const openChart = useCallback(site => {
    setChartSite(site);
    setMarketTab('chart');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const panel = document.getElementById('chart-panel');
      if (!panel || panel.hidden) return;
      panel.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }));
  }, []);
  const onChart = useCallback(site => openChart(site), [openChart]);
  const onOpenMedianChart = useCallback(() => openChart('__market_median__'), [openChart]);
  const onSpotlightPin = useCallback(site => setSpotlightPinned(current => current === site ? '' : site), []);
  const state = {
    prices, status, checkedAt, grams, setGrams, theme, setTheme, sort, setSort, view, setView, feesVisible, setFeesVisible,
    trendSide, setTrendSide, trendPeriod, setTrendPeriod, heatMetric, setHeatMetric, marketTab, setMarketTab, historySite, setHistorySite,
    historySide, setHistorySide, historyRange, setHistoryRange, offerSide, setOfferSide, offerRange, setOfferRange, chartSite, setChartSite,
    chartSide, setChartSide, chartComparisons, setChartComparisons, chartCompareOpen, setChartCompareOpen, exceptionsOpen, setExceptionsOpen,
    onInfo, onChart, onOpenMedianChart, movements: movementsRef.current, movementVersion,
    spotlightPinned, spotlightHovered, setSpotlightHovered, spotlightFocused, setSpotlightFocused, onSpotlightPin,
  };
  const elements = useMemo(() => markupTree().map((node, index) => treeToReact(node, `root.${index}`, state)), [prices, status, checkedAt, grams, theme, sort, view, feesVisible, trendSide, trendPeriod, heatMetric, marketTab, historySite, historySide, historyRange, offerSide, offerRange, chartSite, chartSide, chartComparisons, chartCompareOpen, exceptionsOpen, spotlightPinned, spotlightHovered, spotlightFocused, movementVersion, onInfo, onChart, onOpenMedianChart]);

  return <>{elements}<ProviderDialog price={selectedProvider} onClose={() => setSelectedProvider(null)} /></>;
}

createRoot(document.getElementById('root')).render(<Dashboard />);
