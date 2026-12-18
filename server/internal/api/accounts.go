package api

import (
	"errors"
	"net/http"
	"strings"

	"github.com/KyAnhVo/brainlog-website/server/internal/account"
	"github.com/KyAnhVo/brainlog-website/server/internal/model"
	"github.com/KyAnhVo/brainlog-website/server/internal/password"
	"github.com/KyAnhVo/brainlog-website/server/internal/store"
)

// GET /api/admin/account/{id}: resolves a creatorId to a display name.
func (s *Server) handleAccountLookup(w http.ResponseWriter, r *http.Request) {
	acc, err := s.store.AccountByID(r.Context(), r.PathValue("id"))
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "Account not found")
		return
	}
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, accountPublicDTO{ID: acc.ID, Name: acc.Name})
}

// GET /api/admin/accounts (admin only, 403 otherwise): name search, paginated.
func (s *Server) handleListAccounts(w http.ResponseWriter, r *http.Request) {
	q, err := parseAccountListQuery(r.URL.Query())
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	rows, total, err := s.store.ListAccounts(r.Context(), q.filter)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	pageCount := pageCountFor(total, q.pageSize)
	if pastLastPage(q.page, pageCount) {
		writeError(w, http.StatusBadRequest, "page is past the last page")
		return
	}
	res := accountListResponse{
		Accounts:  make([]accountListItemDTO, len(rows)), // [] rather than null when empty
		Page:      q.page,
		PageCount: pageCount,
		PageSize:  q.pageSize,
	}
	for i, a := range rows {
		res.Accounts[i] = toAccountListItem(a)
	}
	writeJSON(w, http.StatusOK, res)
}

type accountCreateRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	Name     string `json:"name"`
	Role     string `json:"role"`
}

// POST /api/admin/createAccount (admin only)
func (s *Server) handleCreateAccount(w http.ResponseWriter, r *http.Request) {
	var req accountCreateRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeDecodeError(w, err)
		return
	}
	in, msg := account.Validate(account.Input{Email: req.Email, Password: req.Password, Name: req.Name, Role: req.Role})
	if msg != "" {
		writeError(w, http.StatusBadRequest, msg)
		return
	}

	// Cheap pre-check so a duplicate doesn't pay for an Argon2 hash. The store's
	// uniqueness check below is still the authority (races, DB constraint).
	if _, err := s.store.AccountByEmail(r.Context(), in.Email); err == nil {
		writeError(w, http.StatusConflict, "An account with this email already exists")
		return
	} else if !errors.Is(err, store.ErrNotFound) {
		s.internalError(w, r, err)
		return
	}

	acc := account.New(in, s.now())
	err := s.store.CreateAccount(r.Context(), acc)
	if errors.Is(err, store.ErrConflict) {
		writeError(w, http.StatusConflict, "An account with this email already exists")
		return
	}
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, accountPublicDTO{ID: acc.ID, Name: acc.Name})
}

type accountUpdateRequest struct {
	ID              string  `json:"id"`
	CurrentPassword string  `json:"currentPassword"` // the caller's, also when an admin edits someone else
	Name            *string `json:"name"`
	Email           *string `json:"email"`
	NewPassword     *string `json:"newPassword"`
}

// validateAccountUpdate returns the name and email changes, or a client-facing message.
// The new password is only checked; hashing it is left until the caller is verified.
func validateAccountUpdate(req accountUpdateRequest) (store.AccountUpdate, string) {
	var u store.AccountUpdate
	if req.ID == "" {
		return u, "id must not be empty"
	}
	if req.CurrentPassword == "" {
		return u, "currentPassword must not be empty"
	}
	if req.Name == nil && req.Email == nil && req.NewPassword == nil {
		return u, "Nothing to change: provide name, email or newPassword"
	}
	if req.Name != nil {
		name, msg := account.ValidateName(*req.Name)
		if msg != "" {
			return u, msg
		}
		u.Name = &name
	}
	if req.Email != nil {
		email, msg := account.ValidateEmail(*req.Email)
		if msg != "" {
			return u, msg
		}
		u.Email = &email
	}
	if req.NewPassword != nil {
		if msg := account.ValidatePassword(*req.NewPassword); msg != "" {
			return u, msg
		}
	}
	return u, ""
}

// POST /api/admin/updateAccount (requirements/Account update.md): own account for everyone, any
// account for admins. Refusals are 403, because clients read a 401 as an expired session.
func (s *Server) handleUpdateAccount(w http.ResponseWriter, r *http.Request) {
	var req accountUpdateRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeDecodeError(w, err)
		return
	}
	u, msg := validateAccountUpdate(req)
	if msg != "" {
		writeError(w, http.StatusBadRequest, msg)
		return
	}
	me := currentAccount(r.Context())
	if req.ID != me.ID && me.Role != model.RoleAdmin {
		writeError(w, http.StatusForbidden, "You can only change your own account")
		return
	}
	ok, err := password.Verify(req.CurrentPassword, me.PasswordHashed)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	if !ok {
		writeError(w, http.StatusForbidden, "Current password is incorrect")
		return
	}
	if req.NewPassword != nil {
		hash := password.Hash(*req.NewPassword)
		u.PasswordHashed = &hash
	}
	// requireSession already accepted this cookie. The caller's session is the one kept.
	sid, _ := sessionIDFromRequest(r)
	acc, err := s.store.UpdateAccount(r.Context(), req.ID, u, sid)
	switch {
	case errors.Is(err, store.ErrNotFound):
		writeError(w, http.StatusNotFound, "Account not found")
	case errors.Is(err, store.ErrConflict):
		writeError(w, http.StatusConflict, "An account with this email already exists")
	case err != nil:
		s.internalError(w, r, err)
	default:
		writeJSON(w, http.StatusOK, toAccountListItem(acc))
	}
}

type accountDeleteRequest struct {
	Email *string `json:"email"`
	ID    *string `json:"id"`
}

// POST /api/admin/deleteAccount (admin only). Body is { email } or { id }, not both.
// Deleting an account also deletes all of its sessions (enforced by the store).
func (s *Server) handleDeleteAccount(w http.ResponseWriter, r *http.Request) {
	var req accountDeleteRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeDecodeError(w, err)
		return
	}
	var err error
	switch {
	case req.Email != nil && req.ID == nil:
		err = s.store.DeleteAccountByEmail(r.Context(), *req.Email)
	case req.ID != nil && req.Email == nil:
		err = s.store.DeleteAccountByID(r.Context(), *req.ID)
	default:
		writeError(w, http.StatusBadRequest, "Provide exactly one of email or id")
		return
	}
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "Account not found")
		return
	}
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	// If admins delete themselves, their cookie now points at nothing; clear it.
	if targetsSelf(req, currentAccount(r.Context())) {
		s.clearSessionCookie(w)
	}
	writeJSON(w, http.StatusOK, empty{})
}

// targetsSelf reports whether the delete request named the caller's own account.
func targetsSelf(req accountDeleteRequest, me model.Account) bool {
	if req.ID != nil {
		return *req.ID == me.ID
	}
	return req.Email != nil && strings.EqualFold(strings.TrimSpace(*req.Email), me.Email)
}
