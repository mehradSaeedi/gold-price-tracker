package main

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math/big"
	"net"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
)

const (
	loginCookieName = "talalenz_session"
	otpLifetime     = 5 * time.Minute
	resendDelay     = 60 * time.Second
	sessionLifetime = 12 * time.Hour
	maxOTPAttempts  = 5
)

type authService struct {
	sms      *smsIRClient
	allowed  map[string]struct{}
	codeKey  []byte
	mu       sync.Mutex
	codes    map[string]otpRecord
	sessions map[string]sessionRecord
	lastSent map[string]time.Time
	ipSends  map[string][]time.Time
}

type otpRecord struct {
	hash      [32]byte
	expiresAt time.Time
	attempts  int
}

type sessionRecord struct {
	phone     string
	expiresAt time.Time
}

type authRequest struct {
	Phone string `json:"phone"`
	Code  string `json:"code"`
}

func newAuthService(sms *smsIRClient) (*authService, error) {
	if sms == nil {
		return nil, errors.New("SMS.ir client is required")
	}
	allowed := make(map[string]struct{})
	for _, raw := range strings.Split(os.Getenv("LOGIN_ALLOWED_PHONES"), ",") {
		phone, err := normalizeIranPhone(raw)
		if err != nil {
			if strings.TrimSpace(raw) != "" {
				return nil, fmt.Errorf("invalid phone in LOGIN_ALLOWED_PHONES")
			}
			continue
		}
		allowed[phone] = struct{}{}
	}
	if len(allowed) == 0 {
		return nil, errors.New("LOGIN_ALLOWED_PHONES must contain at least one approved Iranian mobile number")
	}
	codeKey := []byte(strings.TrimSpace(os.Getenv("OTP_HASH_SECRET")))
	if len(codeKey) < 32 {
		return nil, errors.New("OTP_HASH_SECRET must be at least 32 characters")
	}
	return &authService{
		sms: sms, allowed: allowed, codeKey: codeKey,
		codes: make(map[string]otpRecord), sessions: make(map[string]sessionRecord),
		lastSent: make(map[string]time.Time), ipSends: make(map[string][]time.Time),
	}, nil
}

func (a *authService) registerHandlers(mux *http.ServeMux) {
	mux.HandleFunc("POST /auth/request-code", a.requestCode)
	mux.HandleFunc("POST /auth/verify-code", a.verifyCode)
	mux.HandleFunc("GET /auth/session", a.sessionStatus)
	mux.HandleFunc("POST /auth/logout", a.logout)
}

// middleware blocks every API route unless its caller has a valid server-side session.
// Static app files remain public, but they contain no price data; data APIs are guarded.
func (a *authService) middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.URL.Path, "/api/") {
			next.ServeHTTP(w, r)
			return
		}
		if _, ok := a.sessionPhone(r); !ok {
			writeAuthJSON(w, http.StatusUnauthorized, map[string]string{"error": "authentication_required"})
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (a *authService) requestCode(w http.ResponseWriter, r *http.Request) {
	var input authRequest
	if err := decodeAuthJSON(w, r, &input); err != nil {
		writeAuthJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_request"})
		return
	}
	phone, err := normalizeIranPhone(input.Phone)
	if err != nil {
		writeAuthJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_phone"})
		return
	}
	ip := clientIP(r)
	now := time.Now()
	a.mu.Lock()
	a.pruneLocked(now)
	if now.Sub(a.lastSent[phone]) < resendDelay || a.ipSendCountLocked(ip, now) >= 10 {
		a.mu.Unlock()
		writeAuthJSON(w, http.StatusTooManyRequests, map[string]string{"error": "try_again_later"})
		return
	}
	// Give approved and unapproved numbers the same response to avoid exposing the allowlist.
	if _, approved := a.allowed[phone]; !approved {
		a.mu.Unlock()
		writeAuthJSON(w, http.StatusAccepted, map[string]string{"message": "If this number is approved, a code has been sent."})
		return
	}
	code, err := newOTP()
	if err != nil {
		a.mu.Unlock()
		writeAuthJSON(w, http.StatusInternalServerError, map[string]string{"error": "could_not_create_code"})
		return
	}
	a.codes[phone] = otpRecord{hash: a.codeHash(phone, code), expiresAt: now.Add(otpLifetime)}
	a.lastSent[phone] = now
	a.ipSends[ip] = append(a.ipSends[ip], now)
	a.mu.Unlock()

	if err := a.sms.sendVerificationCode(r.Context(), phone, code); err != nil {
		log.Printf("SMS.ir verification send failed: %v", err)
		a.mu.Lock()
		delete(a.codes, phone)
		a.mu.Unlock()
		writeAuthJSON(w, http.StatusBadGateway, map[string]string{"error": "sms_send_failed"})
		return
	}
	writeAuthJSON(w, http.StatusAccepted, map[string]string{"message": "If this number is approved, a code has been sent."})
}

func (a *authService) verifyCode(w http.ResponseWriter, r *http.Request) {
	var input authRequest
	if err := decodeAuthJSON(w, r, &input); err != nil {
		writeAuthJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_request"})
		return
	}
	phone, err := normalizeIranPhone(input.Phone)
	if err != nil || len(input.Code) != 6 {
		writeAuthJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid_or_expired_code"})
		return
	}
	for _, digit := range input.Code {
		if digit < '0' || digit > '9' {
			writeAuthJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid_or_expired_code"})
			return
		}
	}
	now := time.Now()
	a.mu.Lock()
	defer a.mu.Unlock()
	record, exists := a.codes[phone]
	if !exists || now.After(record.expiresAt) || record.attempts >= maxOTPAttempts {
		delete(a.codes, phone)
		writeAuthJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid_or_expired_code"})
		return
	}
	want := a.codeHash(phone, input.Code)
	if subtle.ConstantTimeCompare(record.hash[:], want[:]) != 1 {
		record.attempts++
		if record.attempts >= maxOTPAttempts {
			delete(a.codes, phone)
		} else {
			a.codes[phone] = record
		}
		writeAuthJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid_or_expired_code"})
		return
	}
	delete(a.codes, phone)
	token, err := randomHex(32)
	if err != nil {
		writeAuthJSON(w, http.StatusInternalServerError, map[string]string{"error": "could_not_create_session"})
		return
	}
	a.sessions[sha256Hex(token)] = sessionRecord{phone: phone, expiresAt: now.Add(sessionLifetime)}
	http.SetCookie(w, &http.Cookie{
		Name: loginCookieName, Value: token, Path: "/", Expires: now.Add(sessionLifetime),
		MaxAge: int(sessionLifetime.Seconds()), HttpOnly: true, Secure: secureCookie(r), SameSite: http.SameSiteLaxMode,
	})
	writeAuthJSON(w, http.StatusOK, map[string]string{"authenticated": "true"})
}

func (a *authService) sessionStatus(w http.ResponseWriter, r *http.Request) {
	phone, ok := a.sessionPhone(r)
	if !ok {
		writeAuthJSON(w, http.StatusUnauthorized, map[string]string{"authenticated": "false"})
		return
	}
	writeAuthJSON(w, http.StatusOK, map[string]string{"authenticated": "true", "phone": phone})
}

func (a *authService) logout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(loginCookieName); err == nil {
		a.mu.Lock()
		delete(a.sessions, sha256Hex(cookie.Value))
		a.mu.Unlock()
	}
	http.SetCookie(w, &http.Cookie{
		Name: loginCookieName, Value: "", Path: "/", MaxAge: -1,
		Expires: time.Unix(1, 0), HttpOnly: true, Secure: secureCookie(r), SameSite: http.SameSiteLaxMode,
	})
	writeAuthJSON(w, http.StatusOK, map[string]string{"authenticated": "false"})
}

func secureCookie(r *http.Request) bool {
	if r.TLS != nil || strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "https") {
		return true
	}
	// Permit HTTP cookies only for loopback development. Public hosts default to
	// Secure even if a request reaches the Go process without proxy metadata.
	host, _, err := net.SplitHostPort(r.Host)
	if err != nil {
		host = r.Host
	}
	return host != "localhost" && host != "127.0.0.1" && host != "[::1]"
}

func (a *authService) sessionPhone(r *http.Request) (string, bool) {
	cookie, err := r.Cookie(loginCookieName)
	if err != nil || cookie.Value == "" {
		return "", false
	}
	key := sha256Hex(cookie.Value)
	a.mu.Lock()
	defer a.mu.Unlock()
	record, ok := a.sessions[key]
	if !ok || time.Now().After(record.expiresAt) {
		delete(a.sessions, key)
		return "", false
	}
	return record.phone, true
}

func (a *authService) codeHash(phone, code string) [32]byte {
	hash := hmac.New(sha256.New, a.codeKey)
	_, _ = hash.Write([]byte(phone + "\x00" + code))
	var result [32]byte
	copy(result[:], hash.Sum(nil))
	return result
}

func (a *authService) pruneLocked(now time.Time) {
	for phone, record := range a.codes {
		if now.After(record.expiresAt) {
			delete(a.codes, phone)
		}
	}
	for key, session := range a.sessions {
		if now.After(session.expiresAt) {
			delete(a.sessions, key)
		}
	}
	for ip, times := range a.ipSends {
		filtered := times[:0]
		for _, sent := range times {
			if now.Sub(sent) < time.Hour {
				filtered = append(filtered, sent)
			}
		}
		if len(filtered) == 0 {
			delete(a.ipSends, ip)
		} else {
			a.ipSends[ip] = filtered
		}
	}
}

func (a *authService) ipSendCountLocked(ip string, now time.Time) int {
	count := 0
	for _, sent := range a.ipSends[ip] {
		if now.Sub(sent) < time.Hour {
			count++
		}
	}
	return count
}

func normalizeIranPhone(raw string) (string, error) {
	phone := strings.TrimSpace(raw)
	phone = strings.NewReplacer(" ", "", "-", "", "(", "", ")", "").Replace(phone)
	phone = strings.TrimPrefix(phone, "+")
	if strings.HasPrefix(phone, "0098") {
		phone = "0" + strings.TrimPrefix(phone, "0098")
	} else if strings.HasPrefix(phone, "98") {
		phone = "0" + strings.TrimPrefix(phone, "98")
	}
	if len(phone) != 11 || !strings.HasPrefix(phone, "09") {
		return "", errors.New("phone must be an Iranian mobile number")
	}
	for _, digit := range phone {
		if digit < '0' || digit > '9' {
			return "", errors.New("phone must contain digits only")
		}
	}
	return phone, nil
}

func newOTP() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

func randomHex(byteCount int) (string, error) {
	bytes := make([]byte, byteCount)
	if _, err := rand.Read(bytes); err != nil {
		return "", err
	}
	return hex.EncodeToString(bytes), nil
}

func sha256Hex(value string) string {
	hash := sha256.Sum256([]byte(value))
	return hex.EncodeToString(hash[:])
}

func decodeAuthJSON(w http.ResponseWriter, r *http.Request, destination any) error {
	r.Body = http.MaxBytesReader(w, r.Body, 4*1024)
	defer r.Body.Close()
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	return decoder.Decode(destination)
}

func writeAuthJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func clientIP(r *http.Request) string {
	// This app sits behind local Caddy. Caddy supplies X-Forwarded-For; use its
	// first address so all visitors do not share the proxy's 127.0.0.1 bucket.
	// The per-phone cooldown remains the primary OTP-send limit.
	if forwarded := r.Header.Get("X-Forwarded-For"); forwarded != "" {
		if ip := strings.TrimSpace(strings.Split(forwarded, ",")[0]); net.ParseIP(ip) != nil {
			return ip
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
