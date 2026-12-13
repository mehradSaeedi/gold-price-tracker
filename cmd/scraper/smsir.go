package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"
)

const smsIRVerifyURL = "https://api.sms.ir/v1/send/verify"

// smsIRClient sends one-time login codes using an approved SMS.ir verify
// template. Keep the API key here on the server; never send it to the browser.
type smsIRClient struct {
	apiKey     string
	templateID int
	appName    string
	appURL     string
	httpClient *http.Client
}

type smsIRVerifyRequest struct {
	Mobile     string               `json:"mobile"`
	TemplateID int                  `json:"templateId"`
	Parameters []smsIRTemplateParam `json:"parameters"`
}

type smsIRTemplateParam struct {
	Name  string `json:"name"`
	Value string `json:"value"`
}

// smsIRVerifyResponse is the part of SMS.ir's response we need to determine
// whether the provider accepted the send request.
type smsIRVerifyResponse struct {
	Status  *int   `json:"status"`
	Message string `json:"message"`
}

// newSMSIRClientFromEnv reads SMS.ir settings from the process environment.
// For local development, godotenv.Load in main.go may populate these from .env;
// on the VPS, systemd should provide them through its EnvironmentFile.
func newSMSIRClientFromEnv() (*smsIRClient, error) {
	apiKey := strings.TrimSpace(os.Getenv("SMSIR_API_KEY"))
	if apiKey == "" {
		return nil, errors.New("SMSIR_API_KEY is required")
	}

	templateIDText := strings.TrimSpace(os.Getenv("SMSIR_TEMPLATE_ID"))
	if templateIDText == "" {
		return nil, errors.New("SMSIR_TEMPLATE_ID is required")
	}
	templateID, err := strconv.Atoi(templateIDText)
	if err != nil || templateID <= 0 {
		return nil, errors.New("SMSIR_TEMPLATE_ID must be a positive integer")
	}

	appName := strings.TrimSpace(os.Getenv("LOGIN_APP_NAME"))
	if appName == "" {
		appName = "طلا لنز"
	}
	appURL := strings.TrimSpace(os.Getenv("LOGIN_APP_URL"))
	if appURL == "" {
		appURL = "https://talalenz.ir"
	}

	return &smsIRClient{
		apiKey:     apiKey,
		templateID: templateID,
		appName:    appName,
		appURL:     appURL,
		httpClient: &http.Client{Timeout: 10 * time.Second},
	}, nil
}

// sendVerificationCode submits the code to SMS.ir's verify endpoint. The
// mobile argument should already be normalized by the authentication layer.
func (client *smsIRClient) sendVerificationCode(ctx context.Context, mobile, code string) error {
	if client == nil {
		return errors.New("SMS.ir client is not configured")
	}
	if strings.TrimSpace(mobile) == "" {
		return errors.New("mobile number is required")
	}
	if len(code) != 6 {
		return errors.New("verification code must contain six characters")
	}
	for _, digit := range code {
		if digit < '0' || digit > '9' {
			return errors.New("verification code must contain only digits")
		}
	}

	// SMS.ir's verify examples use the Iranian mobile number without its
	// domestic trunk zero (for example 912...). Keep 09... as the canonical
	// allowlist/session form and convert only at the provider boundary.
	smsMobile := mobile
	if strings.HasPrefix(smsMobile, "09") && len(smsMobile) == 11 {
		smsMobile = smsMobile[1:]
	}
	payload := smsIRVerifyRequest{
		Mobile:     smsMobile,
		TemplateID: client.templateID,
		Parameters: []smsIRTemplateParam{
			{Name: "APP_NAME", Value: client.appName},
			{Name: "CODE", Value: code},
			{Name: "APP_URL", Value: client.appURL},
		},
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("encode SMS.ir request: %w", err)
	}

	request, err := http.NewRequestWithContext(ctx, http.MethodPost, smsIRVerifyURL, bytes.NewReader(body))
	if err != nil {
		return fmt.Errorf("create SMS.ir request: %w", err)
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Accept", "text/plain")
	request.Header.Set("X-API-KEY", client.apiKey)

	response, err := client.httpClient.Do(request)
	if err != nil {
		return fmt.Errorf("send verification SMS: %w", err)
	}
	defer response.Body.Close()

	// Limit the response read so an unexpected provider response cannot consume
	// unbounded memory. Do not include the body in errors because it may contain
	// recipient or message details.
	responseBody, err := io.ReadAll(io.LimitReader(response.Body, 16*1024))
	if err != nil {
		return fmt.Errorf("read SMS.ir response: %w", err)
	}
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return fmt.Errorf("SMS.ir returned HTTP %d", response.StatusCode)
	}

	var result smsIRVerifyResponse
	if err := json.Unmarshal(responseBody, &result); err != nil {
		return errors.New("SMS.ir returned an unreadable response")
	}
	if result.Status == nil {
		return errors.New("SMS.ir response did not include a status")
	}
	if *result.Status != 1 {
		if result.Message == "" {
			return fmt.Errorf("SMS.ir rejected the verification SMS (status %d)", *result.Status)
		}
		return fmt.Errorf("SMS.ir rejected the verification SMS (status %d): %s", *result.Status, result.Message)
	}

	return nil
}
