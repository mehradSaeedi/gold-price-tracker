package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
)

func TestEmbeddedDashboardAssets(t *testing.T) {
	mux := http.NewServeMux()
	registerAssetHandlers(mux)

	for _, path := range []string{"/"} {
		response := httptest.NewRecorder()
		mux.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
		if response.Code != http.StatusOK {
			t.Fatalf("GET %s: got status %d", path, response.Code)
		}
		if !strings.Contains(response.Body.String(), "id=\"root\"") || !strings.Contains(response.Body.String(), "/assets/") {
			t.Fatalf("GET %s did not serve the built React entry document", path)
		}
		for _, match := range regexp.MustCompile(`(?:src|href)="(/assets/[^"]+)"`).FindAllStringSubmatch(response.Body.String(), -1) {
			asset := httptest.NewRecorder()
			mux.ServeHTTP(asset, httptest.NewRequest(http.MethodGet, match[1], nil))
			if asset.Code != http.StatusOK {
				t.Errorf("GET %s: got status %d", match[1], asset.Code)
			}
		}
	}

	response := httptest.NewRecorder()
	mux.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/charting_library/charting_library.standalone.js", nil))
	if response.Code != http.StatusOK {
		t.Fatalf("GET TradingView library: got status %d", response.Code)
	}
	if _, err := io.Copy(io.Discard, response.Result().Body); err != nil {
		t.Fatalf("read TradingView library response: %v", err)
	}

	response = httptest.NewRecorder()
	mux.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/fonts/Vazirmatn[wght].woff2", nil))
	if response.Code != http.StatusOK {
		t.Fatalf("GET embedded Persian font: got status %d", response.Code)
	}
}
