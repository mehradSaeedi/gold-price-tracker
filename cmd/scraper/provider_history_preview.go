package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strconv"
	"time"
)

type providerHistoryPreviewSource struct {
	Provider  string `json:"provider"`
	Available bool   `json:"available"`
	Note      string `json:"note,omitempty"`
}

var providerHistoryPreviewSources = map[string]string{
	"Daric":     "https://apie.daric.gold/public/general/GetCandlestickChart/GOLD18/TMN/180",
	"Digikala":  "https://api.digikala.com/wealth/v1/prices/chart/monthly/?asset_type=gold18",
	"Ecogold":   "https://ecogold.ir/api/price-histories?symbol=GOLD18-IRT&timeframe=DAILY&start=2026-06-07T00:00:00&end=2026-12-07T23:59:59",
	"Gerami":    "https://api.gerami.com/api/v1/pairs/XAU750g_IRT/chart?range=1%20YEAR",
	"Goldika":   "https://goldika.ir/_next/data/daiXmEyIxP5Y_cc3HdXXx/gold/18k.json?market=18k",
	"Milli":     "https://rahavard365.com/api/v2/chart/public-bars?countback=400&symbol=exchange.asset:45742:close:type0&resolution=D&from=2025-12-07T00:00:00Z&to=2026-12-07T23:59:59Z",
	"MelliGold": "https://melligold.com/api/v1/exchange/price-chart/?format=json&range_type=365&asset=XAU18",
	"Myshemsh":  "https://myshemsh.ir/api/v1_0/bar-prices/chart-data?from=2025-12-07&to=2026-12-07",
	"Talano":    "https://service.talano.ir/api/v1/market/price-logs/?market_id=b0808638-7909-4468-83e9-ecac3d22499a&before=1796630649918&after=1765065600000&timeframe=weekly",
	"TapsiGold": "https://tapsi.melligold.com/api/v1/exchange/price-chart/?asset=XAU18&range_type=365",
	"WallGold":  "https://api.wallgold.ir/api/v1/chart?symbol=GLD_18C_750TMN&chartType=YEARLY",
	"Zarafza":   "https://api.zarafza.com/v2/prices/history?currency_code=G18&interval=Y1",
	"Zarpay":    "https://zarpay24.com/market/historical-price/GOLD/monthly/",
}

func registerProviderHistoryPreviewHandler(mux *http.ServeMux) {
	mux.HandleFunc("/api/provider-history-preview", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			writeAPIError(w, http.StatusMethodNotAllowed, "method_not_allowed", "method not allowed")
			return
		}
		provider := r.URL.Query().Get("provider")
		if provider == "" || provider == "providers" {
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			_ = json.NewEncoder(w).Encode(providerHistoryPreviewCatalog())
			return
		}
		endpoint, ok := providerHistoryPreviewSources[provider]
		if !ok {
			writeAPIError(w, http.StatusNotImplemented, "preview_unavailable", "provider endpoint is not available")
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
		req.Header.Set("Accept", "application/json")
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			writeAPIError(w, http.StatusBadGateway, "upstream_error", "provider history unavailable")
			return
		}
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			writeAPIError(w, http.StatusBadGateway, "upstream_error", "provider returned an error")
			return
		}
		payload, err := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
		if err != nil {
			writeAPIError(w, http.StatusBadGateway, "upstream_error", "could not read provider response")
			return
		}
		points := normalizeProviderHistoryPoints(provider, extractProviderHistoryPoints(payload))
		if len(points) == 0 {
			writeAPIError(w, http.StatusBadGateway, "empty_history", "provider returned no usable history points")
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		_ = json.NewEncoder(w).Encode(map[string]any{"provider": provider, "points": points})
	})
}

// Gold history feeds sometimes publish Rial per gram while the chart uses Toman per gram.
// Convert only values in the Rial scale; ordinary Toman-per-gram values remain unchanged.
func normalizeProviderHistoryPoints(provider string, points []providerHistoryPoint) []providerHistoryPoint {
	for i := range points {
		if points[i].Value >= 100_000_000 {
			points[i].Value /= 10
		}
	}
	if provider == "Myshemsh" && len(points) >= 3 {
		values := make([]float64, len(points))
		for i, point := range points {
			values[i] = point.Value
		}
		sort.Float64s(values)
		// Myshemsh's chart response includes occasional non-price numbers far below
		// its gold-per-gram series. Keep points within 4x of the upper median.
		median := values[len(values)/2]
		filtered := points[:0]
		for _, point := range points {
			if point.Value >= median/4 && point.Value <= median*4 {
				filtered = append(filtered, point)
			}
		}
		points = filtered
	}
	return points
}

func providerHistoryPreviewCatalog() []providerHistoryPreviewSource {
	all := []string{"Daric", "Digikala", "Ecogold", "Gerami", "Goldika", "Hamrahgold", "Invi", "MelliGold", "Milli", "Myshemsh", "Talano", "Talasea", "Taline", "TapsiGold", "WallGold", "Zarafza", "Zarpay", "Zarpin", "Snapp Sarmayeh"}
	result := make([]providerHistoryPreviewSource, 0, len(all))
	for _, name := range all {
		_, ok := providerHistoryPreviewSources[name]
		note := ""
		if !ok {
			note = "No direct endpoint configured"
		}
		result = append(result, providerHistoryPreviewSource{Provider: name, Available: ok, Note: note})
	}
	return result
}

type providerHistoryPoint struct {
	Key   string  `json:"key"`
	Value float64 `json:"value"`
}

func extractProviderHistoryPoints(payload []byte) []providerHistoryPoint {
	var root any
	if json.Unmarshal(payload, &root) != nil {
		return []providerHistoryPoint{}
	}
	result := []providerHistoryPoint{}
	var walk func(any)
	walk = func(value any) {
		switch node := value.(type) {
		case []any:
			for _, item := range node {
				if pair, ok := item.([]any); ok && len(pair) >= 2 {
					if n, ok := providerNumber(pair[1]); ok {
						result = append(result, providerHistoryPoint{Key: fmt.Sprint(pair[0]), Value: n})
						continue
					}
				}
				if object, ok := item.(map[string]any); ok {
					date := firstString(object, "key", "date", "date_time", "time", "timestamp", "dt", "utc")
					price, found := firstNumber(object, "value", "price", "close_price", "close", "priceRial", "buy_price")
					if date != "" && found {
						result = append(result, providerHistoryPoint{Key: date, Value: price})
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
	return result
}

func firstString(m map[string]any, keys ...string) string {
	for _, key := range keys {
		if v, ok := m[key]; ok {
			if s, ok := v.(string); ok {
				return s
			}
			if n, ok := v.(float64); ok {
				return strconv.FormatInt(int64(n), 10)
			}
		}
	}
	return ""
}

func firstNumber(m map[string]any, keys ...string) (float64, bool) {
	for _, key := range keys {
		if v, ok := m[key]; ok {
			if n, ok := providerNumber(v); ok {
				return n, true
			}
		}
	}
	return 0, false
}

func providerNumber(v any) (float64, bool) {
	switch n := v.(type) {
	case float64:
		return n, n > 0
	case string:
		parsed, err := strconv.ParseFloat(n, 64)
		return parsed, err == nil && parsed > 0
	}
	return 0, false
}
