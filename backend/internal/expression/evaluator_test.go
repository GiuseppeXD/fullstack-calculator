package expression

import (
	"errors"
	"math"
	"strings"
	"testing"
)

func TestEvaluate(t *testing.T) {
	tests := []struct {
		name       string
		expression string
		want       float64
	}{
		{name: "addition and multiplication precedence", expression: "1 + 2 * 3", want: 7},
		{name: "parentheses", expression: "(1 + 2) * 3", want: 9},
		{name: "left associative division and multiplication", expression: "6 / 2 * 3", want: 9},
		{name: "right associative exponentiation", expression: "2 ^ 3 ^ 2", want: 512},
		{name: "exponent before unary minus", expression: "-2^2", want: -4},
		{name: "parenthesized negative base", expression: "(-2)^2", want: 4},
		{name: "negative exponent", expression: "2^-2", want: 0.25},
		{name: "percentage", expression: "50%", want: 0.5},
		{name: "percentage in multiplication", expression: "200 * 10%", want: 20},
		{name: "percentage of grouped expression", expression: "(25 + 25)%", want: 0.5},
		{name: "negative percentage", expression: "-50%", want: -0.5},
		{name: "percentage before exponentiation", expression: "50%^2", want: 0.25},
		{name: "repeated percentage", expression: "50%%", want: 0.005},
		{name: "square root", expression: "sqrt(81)", want: 9},
		{name: "nested square root", expression: "sqrt(sqrt(16))", want: 2},
		{name: "decimal forms", expression: ".5 + 1.", want: 1.5},
		{name: "scientific notation", expression: "1.5e2 + 2E-1", want: 150.2},
		{name: "multiple unary operators", expression: "--2 + +3", want: 5},
		{name: "all supported whitespace", expression: "\t sqrt ( 9 )\n +\r1 ", want: 4},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			got, err := Evaluate(test.expression)
			if err != nil {
				t.Fatalf("Evaluate(%q) returned error: %v", test.expression, err)
			}
			if math.Abs(got-test.want) > 1e-12 {
				t.Fatalf("Evaluate(%q) = %v, want %v", test.expression, got, test.want)
			}
		})
	}
}

func TestEvaluateErrors(t *testing.T) {
	tests := []struct {
		name       string
		expression string
		kind       ErrorKind
	}{
		{name: "empty", expression: " ", kind: SyntaxError},
		{name: "missing right operand", expression: "1 +", kind: SyntaxError},
		{name: "missing closing parenthesis", expression: "(1 + 2", kind: SyntaxError},
		{name: "unexpected closing parenthesis", expression: "1 + 2)", kind: SyntaxError},
		{name: "adjacent numbers", expression: "1 2", kind: SyntaxError},
		{name: "unknown identifier", expression: "sin(1)", kind: SyntaxError},
		{name: "sqrt without parentheses", expression: "sqrt 9", kind: SyntaxError},
		{name: "malformed decimal", expression: "1..2", kind: SyntaxError},
		{name: "malformed exponent", expression: "1e+", kind: SyntaxError},
		{name: "division by zero", expression: "1 / 0", kind: MathError},
		{name: "division by negative zero", expression: "1 / -0", kind: MathError},
		{name: "negative square root", expression: "sqrt(-1)", kind: MathError},
		{name: "fractional power of negative", expression: "(-1)^0.5", kind: MathError},
		{name: "overflowing operation", expression: "1e308 * 1e308", kind: MathError},
		{name: "overflowing literal", expression: "1e999", kind: MathError},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			_, err := Evaluate(test.expression)
			if err == nil {
				t.Fatalf("Evaluate(%q) returned no error", test.expression)
			}
			var expressionError *Error
			if !errors.As(err, &expressionError) {
				t.Fatalf("error type = %T, want *Error", err)
			}
			if expressionError.Kind != test.kind {
				t.Fatalf("error kind = %q, want %q (error: %v)", expressionError.Kind, test.kind, err)
			}
		})
	}
}

func TestEvaluateRejectsOversizedExpression(t *testing.T) {
	_, err := Evaluate(strings.Repeat("1", MaxExpressionLength+1))
	if err == nil {
		t.Fatal("Evaluate returned no error for an oversized expression")
	}
	if IsMathError(err) {
		t.Fatalf("oversized expression was classified as a math error: %v", err)
	}
}

func TestSyntaxErrorSeparatesGuidanceFromPosition(t *testing.T) {
	_, err := Evaluate("1*")
	var expressionError *Error
	if !errors.As(err, &expressionError) {
		t.Fatalf("error type = %T, want *Error", err)
	}
	if expressionError.Error() != "The expression is incomplete. Add a number or another expression to complete it." {
		t.Fatalf("error message = %q", expressionError.Error())
	}
	if expressionError.Position != 2 {
		t.Fatalf("error position = %d, want 2", expressionError.Position)
	}
}
