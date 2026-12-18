// Package account validates and builds new accounts. Used by the createAccount endpoint
// and the create-account CLI command, so both enforce the same rules.
package account

import (
	"net/mail"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/KyAnhVo/brainlog-website/server/internal/ids"
	"github.com/KyAnhVo/brainlog-website/server/internal/model"
	"github.com/KyAnhVo/brainlog-website/server/internal/password"
)

const (
	MinPasswordLen = 8   // characters; matches the admin client
	MaxPasswordLen = 256 // bytes; bounds Argon2 input
	MaxNameLen     = 100
	MaxEmailLen    = 254
)

type Input struct {
	Email    string
	Password string
	Name     string
	Role     string
}

// ValidateEmail returns the trimmed email and a client-facing message, "" when it is valid.
func ValidateEmail(email string) (string, string) {
	email = strings.TrimSpace(email)
	if len(email) > MaxEmailLen {
		return email, "email is too long"
	}
	// A bare address only: no display name ("Bob <bob@x>"), no surrounding junk.
	if addr, err := mail.ParseAddress(email); err != nil || addr.Address != email {
		return email, "email is not a valid address"
	}
	return email, ""
}

// ValidatePassword returns a client-facing message, or "" when the password is acceptable.
func ValidatePassword(pw string) string {
	if utf8.RuneCountInString(pw) < MinPasswordLen {
		return "password must be at least 8 characters"
	}
	if len(pw) > MaxPasswordLen {
		return "password is too long"
	}
	return ""
}

// ValidateName returns the trimmed name and a client-facing message, "" when it is valid.
func ValidateName(name string) (string, string) {
	name = strings.TrimSpace(name)
	if name == "" {
		return name, "name must not be empty"
	}
	if utf8.RuneCountInString(name) > MaxNameLen {
		return name, "name is too long"
	}
	return name, ""
}

// Validate normalises in (trims email and name) and returns a client-facing message
// when it is invalid, or "" when it is valid.
func Validate(in Input) (Input, string) {
	var msg string
	if in.Email, msg = ValidateEmail(in.Email); msg != "" {
		return in, msg
	}
	if msg = ValidatePassword(in.Password); msg != "" {
		return in, msg
	}
	if in.Name, msg = ValidateName(in.Name); msg != "" {
		return in, msg
	}
	if in.Role != string(model.RoleAdmin) && in.Role != string(model.RoleUser) {
		return in, `role must be "admin" or "user"`
	}
	return in, ""
}

// New builds the account row for a validated input: UUIDv7 id, Argon2id hash, creation time.
func New(in Input, now time.Time) model.Account {
	return model.Account{
		ID:             ids.NewUUIDv7(now),
		Email:          in.Email,
		PasswordHashed: password.Hash(in.Password),
		Name:           in.Name,
		CreateTime:     now,
		Role:           model.Role(in.Role),
	}
}
