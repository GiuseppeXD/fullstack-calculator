package expression

import (
	"errors"
	"fmt"
	"math"
	"strconv"
)

const MaxExpressionLength = 4096

type ErrorKind string

const (
	SyntaxError ErrorKind = "syntax"
	MathError   ErrorKind = "math"
)

type Error struct {
	Kind     ErrorKind
	Message  string
	Position int
}

func (e *Error) Error() string {
	if e.Kind == SyntaxError {
		return fmt.Sprintf("%s at position %d", e.Message, e.Position)
	}
	return e.Message
}

func IsMathError(err error) bool {
	var expressionError *Error
	return errors.As(err, &expressionError) && expressionError.Kind == MathError
}

func Evaluate(input string) (float64, error) {
	if len(input) > MaxExpressionLength {
		return 0, &Error{
			Kind:     SyntaxError,
			Message:  fmt.Sprintf("expression exceeds the %d-byte limit", MaxExpressionLength),
			Position: MaxExpressionLength,
		}
	}

	p := parser{input: input}
	p.skipWhitespace()
	if p.atEnd() {
		return 0, p.syntaxError("expression is empty")
	}

	result, err := p.parseExpression()
	if err != nil {
		return 0, err
	}
	p.skipWhitespace()
	if !p.atEnd() {
		return 0, p.syntaxError(fmt.Sprintf("unexpected token %q", p.input[p.position]))
	}
	if !isFinite(result) {
		return 0, p.mathError("result is not a finite number")
	}
	return result, nil
}

type parser struct {
	input    string
	position int
}

func (p *parser) parseExpression() (float64, error) {
	return p.parseAdditive()
}

func (p *parser) parseAdditive() (float64, error) {
	left, err := p.parseMultiplicative()
	if err != nil {
		return 0, err
	}

	for {
		p.skipWhitespace()
		if p.atEnd() || (p.current() != '+' && p.current() != '-') {
			return left, nil
		}

		operator := p.current()
		p.position++
		right, err := p.parseMultiplicative()
		if err != nil {
			return 0, err
		}
		if operator == '+' {
			left += right
		} else {
			left -= right
		}
		if !isFinite(left) {
			return 0, p.mathError("operation produced a non-finite result")
		}
	}
}

func (p *parser) parseMultiplicative() (float64, error) {
	left, err := p.parseUnary()
	if err != nil {
		return 0, err
	}

	for {
		p.skipWhitespace()
		if p.atEnd() || (p.current() != '*' && p.current() != '/') {
			return left, nil
		}

		operator := p.current()
		p.position++
		right, err := p.parseUnary()
		if err != nil {
			return 0, err
		}
		if operator == '*' {
			left *= right
		} else {
			if right == 0 {
				return 0, p.mathError("division by zero")
			}
			left /= right
		}
		if !isFinite(left) {
			return 0, p.mathError("operation produced a non-finite result")
		}
	}
}

func (p *parser) parseUnary() (float64, error) {
	p.skipWhitespace()
	if !p.atEnd() && (p.current() == '+' || p.current() == '-') {
		operator := p.current()
		p.position++
		value, err := p.parseUnary()
		if err != nil {
			return 0, err
		}
		if operator == '-' {
			return -value, nil
		}
		return value, nil
	}
	return p.parsePower()
}

func (p *parser) parsePower() (float64, error) {
	base, err := p.parsePrimary()
	if err != nil {
		return 0, err
	}

	p.skipWhitespace()
	if p.atEnd() || p.current() != '^' {
		return base, nil
	}
	p.position++
	exponent, err := p.parseUnary()
	if err != nil {
		return 0, err
	}

	result := math.Pow(base, exponent)
	if !isFinite(result) {
		return 0, p.mathError("exponentiation produced a non-finite result")
	}
	return result, nil
}

func (p *parser) parsePrimary() (float64, error) {
	p.skipWhitespace()
	if p.atEnd() {
		return 0, p.syntaxError("expected a value")
	}

	if p.current() == '(' {
		p.position++
		value, err := p.parseExpression()
		if err != nil {
			return 0, err
		}
		p.skipWhitespace()
		if p.atEnd() || p.current() != ')' {
			return 0, p.syntaxError("expected closing parenthesis")
		}
		p.position++
		return value, nil
	}

	if p.hasPrefix("sqrt") {
		p.position += len("sqrt")
		p.skipWhitespace()
		if p.atEnd() || p.current() != '(' {
			return 0, p.syntaxError("expected opening parenthesis after sqrt")
		}
		p.position++
		value, err := p.parseExpression()
		if err != nil {
			return 0, err
		}
		p.skipWhitespace()
		if p.atEnd() || p.current() != ')' {
			return 0, p.syntaxError("expected closing parenthesis after sqrt argument")
		}
		p.position++
		if value < 0 {
			return 0, p.mathError("cannot calculate the square root of a negative number")
		}
		result := math.Sqrt(value)
		if !isFinite(result) {
			return 0, p.mathError("square root produced a non-finite result")
		}
		return result, nil
	}

	return p.parseNumber()
}

func (p *parser) parseNumber() (float64, error) {
	start := p.position
	digits := 0
	for !p.atEnd() && isDigit(p.current()) {
		p.position++
		digits++
	}

	if !p.atEnd() && p.current() == '.' {
		p.position++
		for !p.atEnd() && isDigit(p.current()) {
			p.position++
			digits++
		}
	}
	if digits == 0 {
		return 0, p.syntaxError("expected a number, parenthesized expression, or sqrt call")
	}

	if !p.atEnd() && (p.current() == 'e' || p.current() == 'E') {
		p.position++
		if !p.atEnd() && (p.current() == '+' || p.current() == '-') {
			p.position++
		}
		exponentStart := p.position
		for !p.atEnd() && isDigit(p.current()) {
			p.position++
		}
		if exponentStart == p.position {
			return 0, p.syntaxError("expected digits in number exponent")
		}
	}

	value, err := strconv.ParseFloat(p.input[start:p.position], 64)
	if err != nil || !isFinite(value) {
		return 0, p.mathError("number is outside the finite float64 range")
	}
	return value, nil
}

func (p *parser) skipWhitespace() {
	for !p.atEnd() {
		switch p.current() {
		case ' ', '\t', '\n', '\r':
			p.position++
		default:
			return
		}
	}
}

func (p *parser) current() byte {
	return p.input[p.position]
}

func (p *parser) atEnd() bool {
	return p.position >= len(p.input)
}

func (p *parser) hasPrefix(prefix string) bool {
	return len(p.input)-p.position >= len(prefix) && p.input[p.position:p.position+len(prefix)] == prefix
}

func (p *parser) syntaxError(message string) error {
	return &Error{Kind: SyntaxError, Message: message, Position: p.position}
}

func (p *parser) mathError(message string) error {
	return &Error{Kind: MathError, Message: message, Position: p.position}
}

func isDigit(value byte) bool {
	return value >= '0' && value <= '9'
}

func isFinite(value float64) bool {
	return !math.IsNaN(value) && !math.IsInf(value, 0)
}
