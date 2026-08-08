package api

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"calculator/backend/internal/expression"
)

const maxRequestBodyBytes = expression.MaxExpressionLength + 1024

type handler struct{}

type calculationRequest struct {
	Expression *string `json:"expression"`
}

type calculationResponse struct {
	Result float64 `json:"result"`
}

type healthResponse struct {
	Status string `json:"status"`
}

type errorResponse struct {
	Error errorDetail `json:"error"`
}

type errorDetail struct {
	Code     string `json:"code"`
	Message  string `json:"message"`
	Position *int   `json:"position,omitempty"`
}

func NewHandler() http.Handler {
	return handler{}
}

func (handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	switch r.URL.Path {
	case "/api/v1/calculations":
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", http.MethodPost)
			writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "method not allowed")
			return
		}
		handleCalculation(w, r)
	case "/healthz":
		if r.Method != http.MethodGet {
			w.Header().Set("Allow", http.MethodGet)
			writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "method not allowed")
			return
		}
		writeJSON(w, http.StatusOK, healthResponse{Status: "ok"})
	default:
		writeError(w, http.StatusNotFound, "not_found", "resource not found")
	}
}

func handleCalculation(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()

	var request calculationRequest
	if err := decoder.Decode(&request); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "request body must be a valid JSON object")
		return
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		writeError(w, http.StatusBadRequest, "invalid_request", "request body must contain exactly one JSON object")
		return
	}
	if request.Expression == nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "expression is required and must be a string")
		return
	}

	result, err := expression.Evaluate(*request.Expression)
	if err != nil {
		var expressionError *expression.Error
		if errors.As(err, &expressionError) {
			if expressionError.Kind == expression.MathError {
				writeError(w, http.StatusUnprocessableEntity, "math_error", expressionError.Error())
				return
			}
			position := expressionError.Position
			writeJSON(w, http.StatusBadRequest, errorResponse{Error: errorDetail{
				Code:     "invalid_expression",
				Message:  expressionError.Error(),
				Position: &position,
			}})
			return
		}
		writeError(w, http.StatusInternalServerError, "calculation_failed", "calculation failed")
		return
	}

	writeJSON(w, http.StatusOK, calculationResponse{Result: result})
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, errorResponse{Error: errorDetail{Code: code, Message: message}})
}

func writeJSON(w http.ResponseWriter, status int, response any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(response)
}
