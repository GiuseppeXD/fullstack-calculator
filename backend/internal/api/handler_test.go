package api

import (
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestCalculationHandler(t *testing.T) {
	tests := []struct {
		name         string
		body         string
		wantStatus   int
		wantResult   *float64
		wantCode     string
		wantMessage  string
		wantPosition *int
	}{
		{name: "valid expression", body: `{"expression":"sqrt(16) + 2^3"}`, wantStatus: http.StatusOK, wantResult: float64Pointer(12)},
		{name: "zero result", body: `{"expression":"1 - 1"}`, wantStatus: http.StatusOK, wantResult: float64Pointer(0)},
		{name: "percentage", body: `{"expression":"200 * 10%"}`, wantStatus: http.StatusOK, wantResult: float64Pointer(20)},
		{name: "malformed JSON", body: `{"expression":`, wantStatus: http.StatusBadRequest, wantCode: "invalid_request"},
		{name: "missing expression", body: `{}`, wantStatus: http.StatusBadRequest, wantCode: "invalid_request"},
		{name: "null expression", body: `{"expression":null}`, wantStatus: http.StatusBadRequest, wantCode: "invalid_request"},
		{name: "wrong expression type", body: `{"expression":2}`, wantStatus: http.StatusBadRequest, wantCode: "invalid_request"},
		{name: "unknown field", body: `{"expression":"1+1","extra":true}`, wantStatus: http.StatusBadRequest, wantCode: "invalid_request"},
		{name: "trailing JSON value", body: `{"expression":"1+1"} {}`, wantStatus: http.StatusBadRequest, wantCode: "invalid_request"},
		{name: "trailing text", body: `{"expression":"1+1"} trailing`, wantStatus: http.StatusBadRequest, wantCode: "invalid_request"},
		{
			name:         "incomplete expression",
			body:         `{"expression":"1*"}`,
			wantStatus:   http.StatusBadRequest,
			wantCode:     "invalid_expression",
			wantMessage:  "The expression is incomplete. Add a number or another expression to complete it.",
			wantPosition: intPointer(2),
		},
		{
			name:         "unexpected token",
			body:         `{"expression":"2 & 3"}`,
			wantStatus:   http.StatusBadRequest,
			wantCode:     "invalid_expression",
			wantMessage:  `The symbol '&' cannot be used here.`,
			wantPosition: intPointer(2),
		},
		{name: "division by zero", body: `{"expression":"10 / 0"}`, wantStatus: http.StatusUnprocessableEntity, wantCode: "math_error", wantMessage: "Division by zero is not allowed."},
		{name: "negative square root", body: `{"expression":"sqrt(-4)"}`, wantStatus: http.StatusUnprocessableEntity, wantCode: "math_error"},
		{name: "non-finite result", body: `{"expression":"1e308 * 1e308"}`, wantStatus: http.StatusUnprocessableEntity, wantCode: "math_error"},
		{name: "oversized body", body: `{"expression":"` + strings.Repeat("1", maxRequestBodyBytes) + `"}`, wantStatus: http.StatusBadRequest, wantCode: "invalid_request"},
	}

	handler := NewHandler()
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodPost, "/api/v1/calculations", strings.NewReader(test.body))
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, request)

			if response.Code != test.wantStatus {
				t.Fatalf("status = %d, want %d; body: %s", response.Code, test.wantStatus, response.Body.String())
			}
			if got := response.Header().Get("Content-Type"); got != "application/json" {
				t.Fatalf("Content-Type = %q, want application/json", got)
			}

			var payload struct {
				Result *float64 `json:"result"`
				Error  *struct {
					Code     string `json:"code"`
					Message  string `json:"message"`
					Position *int   `json:"position"`
				} `json:"error"`
			}
			if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
				t.Fatalf("response is not valid JSON: %v", err)
			}

			if test.wantResult != nil {
				if payload.Result == nil || math.Abs(*payload.Result-*test.wantResult) > 1e-12 {
					t.Fatalf("result = %v, want %v", payload.Result, *test.wantResult)
				}
				if payload.Error != nil {
					t.Fatalf("unexpected error response: %+v", payload.Error)
				}
				return
			}
			if payload.Error == nil {
				t.Fatal("response did not contain an error object")
			}
			if payload.Error.Code != test.wantCode {
				t.Fatalf("error code = %q, want %q", payload.Error.Code, test.wantCode)
			}
			if payload.Error.Message == "" {
				t.Fatal("error message is empty")
			}
			if test.wantMessage != "" && payload.Error.Message != test.wantMessage {
				t.Fatalf("error message = %q, want %q", payload.Error.Message, test.wantMessage)
			}
			if test.wantPosition != nil {
				if payload.Error.Position == nil || *payload.Error.Position != *test.wantPosition {
					t.Fatalf("error position = %v, want %d", payload.Error.Position, *test.wantPosition)
				}
			} else if payload.Error.Position != nil {
				t.Fatalf("unexpected error position: %d", *payload.Error.Position)
			}
		})
	}
}

func TestRoutesAndMethods(t *testing.T) {
	tests := []struct {
		name       string
		method     string
		path       string
		wantStatus int
		wantAllow  string
		wantBody   string
	}{
		{name: "health", method: http.MethodGet, path: "/healthz", wantStatus: http.StatusOK, wantBody: `{"status":"ok"}`},
		{name: "calculation method", method: http.MethodGet, path: "/api/v1/calculations", wantStatus: http.StatusMethodNotAllowed, wantAllow: http.MethodPost},
		{name: "health method", method: http.MethodPost, path: "/healthz", wantStatus: http.StatusMethodNotAllowed, wantAllow: http.MethodGet},
		{name: "not found", method: http.MethodGet, path: "/missing", wantStatus: http.StatusNotFound},
	}

	handler := NewHandler()
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(test.method, test.path, nil)
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, request)

			if response.Code != test.wantStatus {
				t.Fatalf("status = %d, want %d", response.Code, test.wantStatus)
			}
			if got := response.Header().Get("Allow"); got != test.wantAllow {
				t.Fatalf("Allow = %q, want %q", got, test.wantAllow)
			}
			if test.wantBody != "" && strings.TrimSpace(response.Body.String()) != test.wantBody {
				t.Fatalf("body = %q, want %q", strings.TrimSpace(response.Body.String()), test.wantBody)
			}
		})
	}
}

func float64Pointer(value float64) *float64 {
	return &value
}

func intPointer(value int) *int {
	return &value
}
