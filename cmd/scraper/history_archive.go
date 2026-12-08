package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

// archivedHistoryPoint is one price sample from a provider's longer-term feed.
// Key keeps the provider's original date or timestamp format until the UI parses it.
type archivedHistoryPoint struct {
	Key   string  `json:"key"`
	Value float64 `json:"value"`
}

// historyArchiveCacheEntry stores normalized points and how long that result is reusable.
// Failed upstream requests are cached too, so a broken feed is not retried constantly.
type historyArchiveCacheEntry struct {
	points    []archivedHistoryPoint
	expires   time.Time
	available bool
}

// historyArchiveResponse is the JSON sent to the chart, including whether points are
// real history from the selected provider or a benchmark used for an estimate.
type historyArchiveResponse struct {
	Site       string                 `json:"site"`
	SourceSite string                 `json:"sourceSite,omitempty"`
	Kind       string                 `json:"kind,omitempty"`
	Available  bool                   `json:"available"`
	Points     []archivedHistoryPoint `json:"points"`
}

// historyArchiveCache is shared by requests so provider feeds are fetched at most once
// per cache period. The mutex protects the map while concurrent HTTP requests use it.
var historyArchiveCache = struct {
	sync.Mutex
	entries map[string]historyArchiveCacheEntry
}{entries: make(map[string]historyArchiveCacheEntry)}

// registerHistoryArchiveHandler exposes the optional one-year history API used by the chart.
func registerHistoryArchiveHandler(mux *http.ServeMux) {
	mux.HandleFunc("/api/history-archive", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			writeAPIError(w, http.StatusMethodNotAllowed, "method_not_allowed", "method not allowed")
			return
		}
		site := r.URL.Query().Get("site")
		if site == "" {
			writeAPIError(w, http.StatusBadRequest, "invalid_parameter", "site is required")
			return
		}
		points, sourceSite, kind := loadHistoryArchive(r.Context(), site)
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_ = json.NewEncoder(w).Encode(historyArchiveResponse{Site: site, SourceSite: sourceSite, Kind: kind, Available: len(points) > 0, Points: points})
	})
}

// loadHistoryArchive prefers real history for the selected provider. If that provider has
// no usable feed, it returns the first available benchmark so the chart can estimate an
// earlier trend. The returned kind tells the client how to label and draw those points.
func loadHistoryArchive(ctx context.Context, site string) ([]archivedHistoryPoint, string, string) {
	if points := loadProviderHistoryArchive(ctx, site); len(points) > 0 {
		return points, site, "archive"
	}
	for _, benchmarkSite := range []string{"WallGold", "Zarafza", "Talano", "TapsiGold", "Ecogold"} {
		if benchmarkSite == site {
			continue
		}
		if points := loadProviderHistoryArchive(ctx, benchmarkSite); len(points) > 0 {
			return points, benchmarkSite, "estimate"
		}
	}
	return []archivedHistoryPoint{}, "", ""
}

// loadProviderHistoryArchive reads one provider's feed, using cached data when possible.
// Successful data is kept for six hours; failures are kept for twenty minutes.
func loadProviderHistoryArchive(ctx context.Context, site string) []archivedHistoryPoint {
	now := time.Now().UTC()
	// Check the cache under the lock, then release it before doing any network work.
	historyArchiveCache.Lock()
	if entry, ok := historyArchiveCache.entries[site]; ok && now.Before(entry.expires) {
		historyArchiveCache.Unlock()
		if entry.available {
			return entry.points
		}
		return nil
	}
	historyArchiveCache.Unlock()

	endpoint := historyArchiveURL(site, now.AddDate(-1, 0, 0), now)
	if endpoint == "" {
		// Providers without a configured archive URL have no feed to request.
		return nil
	}
	cacheUnavailable := func() []archivedHistoryPoint {
		// Temporarily remember failures to avoid repeatedly hitting a broken upstream.
		historyArchiveCache.Lock()
		historyArchiveCache.entries[site] = historyArchiveCacheEntry{expires: now.Add(20 * time.Minute)}
		historyArchiveCache.Unlock()
		return nil
	}
	// Bound each upstream request so a slow provider cannot hold the chart request forever.
	requestCtx, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(requestCtx, http.MethodGet, endpoint, nil)
	if err != nil {
		return cacheUnavailable()
	}
	// Identify the application and request JSON, as expected by the public feeds.
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "GoldPriceTracker/1.0 (+price history chart)")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return cacheUnavailable()
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return cacheUnavailable()
	}
	// Cap response size so a malformed or unexpectedly large feed cannot consume excess memory.
	payload, err := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if err != nil {
		return cacheUnavailable()
	}
	points := normalizeArchivedHistory(site, extractArchivedHistoryPoints(payload))
	if len(points) == 0 {
		return cacheUnavailable()
	}
	// Keep valid data longer than failures because archive feeds change infrequently.
	entry := historyArchiveCacheEntry{points: points, available: true, expires: now.Add(6 * time.Hour)}
	historyArchiveCache.Lock()
	historyArchiveCache.entries[site] = entry
	historyArchiveCache.Unlock()
	return points
}

// historyArchiveURL builds the provider-specific URL for roughly one year of history.
// Each site expects different date formats and query parameters, so these URLs are
// intentionally listed per provider rather than assembled from one shared template.
func historyArchiveURL(site string, from, to time.Time) string {
	fromDate, toDate := from.Format("2006-01-02"), to.Format("2006-01-02")
	fromRFC, toRFC := url.QueryEscape(from.Format(time.RFC3339)), url.QueryEscape(to.Format(time.RFC3339))
	fromUnix, toUnix := from.Unix(), to.Unix()
	fromMillis, toMillis := from.UnixMilli(), to.UnixMilli()
	switch site {
	// These endpoints are public chart/history feeds. Some ignore the supplied date range
	// and return a fixed one-year window; others need the range encoded in their parameters.
	case "Daric":
		return "https://apie.daric.gold/public/general/GetCandlestickChart/GOLD18/TMN/180"
	case "Ecogold":
		return "https://ecogold.ir/api/price-histories?symbol=GOLD18-IRT&timeframe=DAILY&start=" + fromRFC + "&end=" + toRFC
	case "Gerami":
		return "https://api.gerami.com/api/v1/pairs/XAU750g_IRT/chart?range=1%20YEAR"
	case "Milli":
		return fmt.Sprintf("https://rahavard365.com/api/v2/chart/public-bars?countback=400&symbol=exchange.asset:45742:close:type0&resolution=D&from=%d&to=%d", fromUnix, toUnix)
	case "MelliGold":
		return "https://melligold.com/api/v1/exchange/price-chart/?format=json&range_type=365&asset=XAU18"
	case "Myshemsh":
		return "https://myshemsh.ir/api/v1_0/bar-prices/chart-data?from=" + fromDate + "&to=" + toDate
	case "Talano":
		return fmt.Sprintf("https://service.talano.ir/api/v1/market/price-logs/?market_id=b0808638-7909-4468-83e9-ecac3d22499a&before=%d&after=%d&timeframe=weekly", toMillis, fromMillis)
	case "TapsiGold":
		return "https://tapsi.melligold.com/api/v1/exchange/price-chart/?asset=XAU18&range_type=365"
	case "WallGold":
		return "https://api.wallgold.ir/api/v1/chart?symbol=GLD_18C_750TMN&chartType=YEARLY"
	case "Zarafza":
		return "https://api.zarafza.com/v2/prices/history?currency_code=G18&interval=Y1"
	default:
		return ""
	}
}

// extractArchivedHistoryPoints walks a provider's JSON response and collects timestamp/
// price pairs. Providers wrap their samples in different object and array shapes, so the
// walk handles nested arrays, [timestamp, price] pairs, and objects with known field names.
func extractArchivedHistoryPoints(payload []byte) []archivedHistoryPoint {
	var root any
	if json.Unmarshal(payload, &root) != nil {
		// An unrecognized or malformed response cannot provide chart points.
		return nil
	}
	points := make([]archivedHistoryPoint, 0)
	var walk func(any)
	walk = func(value any) {
		switch node := value.(type) {
		case []any:
			for _, item := range node {
				// Common compact format: [timestamp, price].
				if pair, ok := item.([]any); ok && len(pair) >= 2 {
					if key, validKey := archiveKey(pair[0]); validKey {
						if price, validPrice := archiveNumber(pair[1]); validPrice {
							points = append(points, archivedHistoryPoint{Key: key, Value: price})
							continue
						}
					}
				}
				// Common verbose format: an object with a date/time field and a price field.
				if object, ok := item.(map[string]any); ok {
					key := archiveFirstString(object, "key", "date", "date_time", "time", "timestamp", "dt", "utc", "t")
					price, found := archiveFirstNumber(object, "value", "price", "close_price", "close", "priceRial", "buy_price", "c")
					if key != "" && found {
						points = append(points, archivedHistoryPoint{Key: key, Value: price})
						continue
					}
				}
				walk(item)
			}
		case map[string]any:
			for _, child := range node {
				walk(child)
			}
		}
	}
	walk(root)
	return points
}

// normalizeArchivedHistory drops invalid prices, converts likely Rial values to Toman,
// and removes extreme Myshemsh outliers that otherwise distort the chart's scale.
func normalizeArchivedHistory(site string, points []archivedHistoryPoint) []archivedHistoryPoint {
	filtered := make([]archivedHistoryPoint, 0, len(points))
	for _, point := range points {
		if !isFinitePositive(point.Value) {
			continue
		}
		// Most chart feeds use Toman; large per-gram values are commonly Rial.
		if point.Value >= 100_000_000 {
			point.Value /= 10
		}
		filtered = append(filtered, point)
	}
	if site == "Myshemsh" && len(filtered) >= 3 {
		// Use a wide median-based band to discard isolated bad values while keeping normal
		// day-to-day price movement. The factor of four leaves substantial room for variation.
		values := make([]float64, len(filtered))
		for i, point := range filtered {
			values[i] = point.Value
		}
		sort.Float64s(values)
		median := values[len(values)/2]
		clean := filtered[:0]
		for _, point := range filtered {
			if point.Value >= median/4 && point.Value <= median*4 {
				clean = append(clean, point)
			}
		}
		filtered = clean
	}
	return filtered
}

// archiveKey accepts supported date strings and Unix timestamps, returning a string the
// frontend can parse. Small numeric values are rejected because they are likely not dates.
func archiveKey(value any) (string, bool) {
	switch v := value.(type) {
	case string:
		trimmed := strings.TrimSpace(v)
		if trimmed == "" {
			return "", false
		}
		if _, err := time.Parse(time.RFC3339Nano, trimmed); err == nil {
			return trimmed, true
		}
		if _, err := time.Parse("2006-01-02", trimmed); err == nil {
			return trimmed, true
		}
		if n, err := strconv.ParseInt(trimmed, 10, 64); err == nil && n > 1_000_000_000 {
			return trimmed, true
		}
	case float64:
		if v > 1_000_000_000 {
			return strconv.FormatInt(int64(v), 10), true
		}
	}
	return "", false
}

// archiveFirstString returns the first recognized date/time field from a provider object.
func archiveFirstString(object map[string]any, keys ...string) string {
	for _, key := range keys {
		if value, ok := object[key]; ok {
			if text, ok := value.(string); ok {
				if _, valid := archiveKey(text); valid {
					return strings.TrimSpace(text)
				}
			}
			if number, ok := value.(float64); ok {
				if text, valid := archiveKey(number); valid {
					return text
				}
			}
		}
	}
	return ""
}

// archiveFirstNumber returns the first positive finite price among common provider fields.
func archiveFirstNumber(object map[string]any, keys ...string) (float64, bool) {
	for _, key := range keys {
		if value, ok := object[key]; ok {
			if number, ok := archiveNumber(value); ok {
				return number, true
			}
		}
	}
	return 0, false
}

// archiveNumber parses numeric JSON values and strings, including comma-separated prices.
func archiveNumber(value any) (float64, bool) {
	switch number := value.(type) {
	case float64:
		return number, isFinitePositive(number)
	case string:
		parsed, err := strconv.ParseFloat(strings.ReplaceAll(number, ",", ""), 64)
		return parsed, err == nil && isFinitePositive(parsed)
	default:
		return 0, false
	}
}

// isFinitePositive rejects zero, negative, NaN, and infinite values before charting them.
func isFinitePositive(value float64) bool {
	return value > 0 && !math.IsNaN(value) && !math.IsInf(value, 0)
}
