// Package storetest is a contract test suite that every store.Store implementation must pass.
package storetest

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/KyAnhVo/brainlog-website/server/internal/ids"
	"github.com/KyAnhVo/brainlog-website/server/internal/model"
	"github.com/KyAnhVo/brainlog-website/server/internal/store"
)

var base = time.Date(2026, 10, 1, 0, 0, 0, 0, time.UTC)

func at(h int) time.Time { return base.Add(time.Duration(h) * time.Hour) }

func good(name string, occurring, created time.Time) model.Status {
	return model.Status{
		ID: ids.NewUUIDv7(created), Type: model.StatusGood, Status: name, Warnings: []string{},
		OccurringTime: occurring, Location: "x", CreatorID: "c", CreationTime: created,
	}
}

func everything(sortBy store.SortField, desc bool) store.TrackingFilter {
	return store.TrackingFilter{
		CreationTimeMax: at(10_000), LastStatusOccurringTimeMax: at(10_000),
		SortBy: sortBy, Desc: desc, Limit: 100,
	}
}

func numbers(rows []model.TrackingWithLast) []string {
	out := make([]string, len(rows))
	for i, r := range rows {
		out[i] = r.TrackingNumber
	}
	return out
}

func mustCreate(t *testing.T, s store.Store, tr model.Tracking, statuses ...model.Status) {
	t.Helper()
	ctx := context.Background()
	if tr.POD == "" {
		tr.POD = "P"
	}
	if tr.CreatorID == "" {
		tr.CreatorID = "c"
	}
	if err := s.CreateTracking(ctx, tr, statuses[0]); err != nil {
		t.Fatal(err)
	}
	for _, st := range statuses[1:] {
		if err := s.AddStatus(ctx, tr.TrackingNumber, st); err != nil {
			t.Fatal(err)
		}
	}
}

// Run runs every contract test. newStore must return an empty store each call.
func Run(t *testing.T, newStore func(t *testing.T) store.Store) {
	t.Run("LastStatusAndTieBreaks", func(t *testing.T) { testLastStatus(t, newStore(t)) })
	t.Run("Pagination", func(t *testing.T) { testPagination(t, newStore(t)) })
	t.Run("RoundTrip", func(t *testing.T) { testRoundTrip(t, newStore(t)) })
	t.Run("Accounts", func(t *testing.T) { testAccounts(t, newStore(t)) })
	t.Run("UpdateAccount", func(t *testing.T) { testUpdateAccount(t, newStore(t)) })
	t.Run("Sessions", func(t *testing.T) { testSessions(t, newStore(t)) })
	t.Run("ListAccounts", func(t *testing.T) { testListAccounts(t, newStore(t)) })
}

func testListAccounts(t *testing.T, s store.Store) {
	ctx := context.Background()
	for i, name := range []string{"Bình Trần", "alice", "Đức", "BINH Le", "Zoë"} {
		id := string(rune('a'+i)) + "-id"
		acc := model.Account{ID: id, Email: id + "@x.test", PasswordHashed: "h", Name: name, CreateTime: at(i), Role: model.RoleUser}
		if err := s.CreateAccount(ctx, acc); err != nil {
			t.Fatal(err)
		}
	}
	names := func(rows []model.Account) []string {
		out := make([]string, len(rows))
		for i, r := range rows {
			out[i] = r.Name
		}
		return out
	}
	cases := []struct {
		f     store.AccountFilter
		want  []string
		total int
	}{
		// Folded order: "alice" < "binh le" < "binh tran" < "duc" < "zoe".
		{store.AccountFilter{Limit: 100}, []string{"alice", "BINH Le", "Bình Trần", "Đức", "Zoë"}, 5},
		{store.AccountFilter{Name: "binh", Limit: 100}, []string{"BINH Le", "Bình Trần"}, 2},
		{store.AccountFilter{Name: "ĐU", Limit: 100}, []string{"Đức"}, 1},
		{store.AccountFilter{Name: "in", Limit: 1, Offset: 1}, []string{"Bình Trần"}, 2},
		{store.AccountFilter{Name: "nobody", Limit: 100}, []string{}, 0},
		{store.AccountFilter{Limit: 10, Offset: 10}, []string{}, 5},
	}
	for _, c := range cases {
		rows, total, err := s.ListAccounts(ctx, c.f)
		if err != nil {
			t.Fatal(err)
		}
		if got := names(rows); total != c.total || !slices.Equal(got, c.want) {
			t.Errorf("%+v: got %v (total %d), want %v (total %d)", c.f, got, total, c.want, c.total)
		}
	}
	rows, _, _ := s.ListAccounts(ctx, store.AccountFilter{Name: "zo", Limit: 10})
	if len(rows) != 1 || rows[0].Email != "e-id@x.test" || rows[0].Role != model.RoleUser || rows[0].ID != "e-id" {
		t.Fatalf("row fields: %+v", rows)
	}
}

func testLastStatus(t *testing.T, s store.Store) {
	ctx := context.Background()
	// A: last status occurs at h10, entered at h11.
	mustCreate(t, s, model.Tracking{TrackingNumber: "A", POL: "Đà Nẵng", CreationTime: at(0)},
		good("Tracking created", at(0), at(0)), good("Left POL", at(10), at(11)))
	// B: same last occurring time as A but entered later, so B sorts before A in desc.
	mustCreate(t, s, model.Tracking{TrackingNumber: "B", POL: "Hải Phòng", CreationTime: at(1)},
		good("Tracking created", at(1), at(1)), good("Left POL", at(10), at(12)))
	// C: statuses added out of order; its last status is the h20 one.
	mustCreate(t, s, model.Tracking{TrackingNumber: "C", POL: "da lat", CreationTime: at(2)},
		good("Arrived at POD", at(20), at(21)), good("Tracking created", at(2), at(22)))

	_, st, err := s.Tracking(ctx, "C")
	if err != nil {
		t.Fatal(err)
	}
	if st[0].Status != "Tracking created" || st[len(st)-1].Status != "Arrived at POD" {
		t.Fatalf("C statuses out of order: %v", st)
	}

	desc, total, err := s.ListTrackings(ctx, everything(store.SortLastStatusOccurringTime, true))
	if err != nil {
		t.Fatal(err)
	}
	if total != 3 || !slices.Equal(numbers(desc), []string{"C", "B", "A"}) {
		t.Fatalf("desc = %v (total %d)", numbers(desc), total)
	}
	if desc[0].LastStatus.Status != "Arrived at POD" {
		t.Fatalf("C last status = %q", desc[0].LastStatus.Status)
	}
	asc, _, _ := s.ListTrackings(ctx, everything(store.SortLastStatusOccurringTime, false))
	if !slices.Equal(numbers(asc), []string{"A", "B", "C"}) {
		t.Fatalf("asc should be the exact reverse, got %v", numbers(asc))
	}

	f := everything(store.SortTrackingNumber, false)
	f.POL = "DA"
	rows, _, _ := s.ListTrackings(ctx, f)
	if !slices.Equal(numbers(rows), []string{"A", "C"}) {
		t.Fatalf("pol=DA -> %v", numbers(rows))
	}

	// Time bounds are inclusive.
	f = everything(store.SortTrackingNumber, false)
	f.LastStatusOccurringTimeMin, f.LastStatusOccurringTimeMax = at(10), at(10)
	rows, _, _ = s.ListTrackings(ctx, f)
	if !slices.Equal(numbers(rows), []string{"A", "B"}) {
		t.Fatalf("lastStatus in [h10,h10] -> %v", numbers(rows))
	}
}

func testPagination(t *testing.T, s store.Store) {
	for i, n := range []string{"T1", "T2", "T3", "T4", "T5"} {
		mustCreate(t, s, model.Tracking{TrackingNumber: n, POL: "X", CreationTime: at(i)}, good("Tracking created", at(i), at(i)))
	}
	f := everything(store.SortTrackingNumber, false)
	f.Offset, f.Limit = 2, 2
	rows, total, err := s.ListTrackings(context.Background(), f)
	if err != nil {
		t.Fatal(err)
	}
	if total != 5 || !slices.Equal(numbers(rows), []string{"T3", "T4"}) {
		t.Fatalf("page = %v total %d", numbers(rows), total)
	}
	f.Offset = 10
	rows, total, _ = s.ListTrackings(context.Background(), f)
	if total != 5 || len(rows) != 0 {
		t.Fatalf("past end = %v total %d", numbers(rows), total)
	}
}

func testRoundTrip(t *testing.T, s store.Store) {
	ctx := context.Background()
	pcs, volume := 12, 4.32
	tr := model.Tracking{
		TrackingNumber: "RT-1", Cont: "MSKU1", Seal: "SL1", POL: "Hồ Chí Minh", POD: "Singapore",
		Physical: &model.PhysicalDetails{
			PcsCount: &pcs, VolumeCbm: &volume,
			Weight:     &model.Weight{Kg: 840.5, Unit: model.WeightMT},
			Dimensions: &model.Dimensions{LengthCm: 240, WidthCm: 120.25, HeightCm: 150, Unit: model.LengthM},
		},
		CreatorID: "creator", CreationTime: at(0).Add(123 * time.Millisecond), CustomerID: "cust",
	}
	bad := model.Status{ID: "s-bad", Type: model.StatusBad, Status: "Lost", OccurringTime: at(3), Location: "Sea", CreatorID: "c2", CreationTime: at(4)}
	warned := good("Left POL", at(2), at(2))
	warned.Warnings = []string{"w1", "w2"}
	mustCreate(t, s, tr, good("Tracking created", at(0), at(0)), warned, bad)
	mustCreate(t, s, model.Tracking{TrackingNumber: "RT-2", POL: "X", CreationTime: at(1)}, good("Tracking created", at(1), at(1)))

	if err := s.CreateTracking(ctx, model.Tracking{TrackingNumber: "RT-1", POL: "X", POD: "Y", CreatorID: "c", CreationTime: at(0)},
		good("Tracking created", at(0), at(0))); !errors.Is(err, store.ErrConflict) {
		t.Fatalf("duplicate tracking: %v", err)
	}
	if err := s.AddStatus(ctx, "nope", good("Finished", at(0), at(0))); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("status on missing tracking: %v", err)
	}
	if _, _, err := s.Tracking(ctx, "nope"); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("missing tracking: %v", err)
	}

	got, st, err := s.Tracking(ctx, "RT-1")
	if err != nil {
		t.Fatal(err)
	}
	if got.Cont != "MSKU1" || got.Seal != "SL1" || got.CustomerID != "cust" || !reflect.DeepEqual(got.Physical, tr.Physical) ||
		!got.CreationTime.Equal(tr.CreationTime) || got.CreationTime.Location() != time.UTC {
		t.Fatalf("tracking round trip: %+v", got)
	}
	if len(st) != 3 || st[0].Warnings == nil || len(st[0].Warnings) != 0 ||
		!slices.Equal(st[1].Warnings, []string{"w1", "w2"}) ||
		st[2].Type != model.StatusBad || st[2].Warnings != nil || st[2].CreatorID != "c2" {
		t.Fatalf("statuses round trip: %+v", st)
	}

	// Each part of the physical details is independent.
	for i, p := range []model.PhysicalDetails{
		{PcsCount: &pcs}, {Weight: tr.Physical.Weight}, {VolumeCbm: &volume}, {Dimensions: tr.Physical.Dimensions},
	} {
		n := fmt.Sprintf("ZPART-%d", i) // sorts after the RT-* rows checked below
		mustCreate(t, s, model.Tracking{TrackingNumber: n, POL: "X", CreationTime: at(0), Physical: &p}, good("Tracking created", at(0), at(0)))
		if got, _, err := s.Tracking(ctx, n); err != nil || !reflect.DeepEqual(got.Physical, &p) {
			t.Fatalf("physical part %d: %+v %v", i, got.Physical, err)
		}
	}

	plain, _, _ := s.Tracking(ctx, "RT-2")
	if plain.Cont != "" || plain.Physical != nil || plain.CustomerID != "" {
		t.Fatalf("optional fields should be empty: %+v", plain)
	}

	rows, _, _ := s.ListTrackings(ctx, everything(store.SortTrackingNumber, false))
	if rows[0].LastStatus.ID != "s-bad" || rows[0].LastStatus.Type != model.StatusBad {
		t.Fatalf("list last status: %+v", rows[0].LastStatus)
	}
}

func testAccounts(t *testing.T, s store.Store) {
	ctx := context.Background()
	acc := model.Account{ID: "u1", Email: "A@x.test", PasswordHashed: "h", Name: "A", CreateTime: at(0), Role: model.RoleAdmin}
	if err := s.CreateAccount(ctx, acc); err != nil {
		t.Fatal(err)
	}
	if err := s.CreateAccount(ctx, model.Account{ID: "u2", Email: "a@X.test", PasswordHashed: "h", Name: "B", CreateTime: at(0), Role: model.RoleUser}); !errors.Is(err, store.ErrConflict) {
		t.Fatalf("case-insensitive duplicate email: %v", err)
	}
	got, err := s.AccountByEmail(ctx, " a@x.TEST ")
	if err != nil || got != acc {
		t.Fatalf("by email: %+v %v", got, err)
	}
	if got, err := s.AccountByID(ctx, "u1"); err != nil || got != acc {
		t.Fatalf("by id: %+v %v", got, err)
	}
	if _, err := s.AccountByID(ctx, "not-a-uuid"); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("missing id: %v", err)
	}
	if err := s.DeleteAccountByEmail(ctx, "a@x.TEST"); err != nil {
		t.Fatal(err)
	}
	if err := s.DeleteAccountByID(ctx, "u1"); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("second delete: %v", err)
	}
}

func testUpdateAccount(t *testing.T, s store.Store) {
	ctx := context.Background()
	p := func(v string) *string { return &v }
	want := model.Account{ID: "u1", Email: "a@x.test", PasswordHashed: "h", Name: "A", CreateTime: at(0), Role: model.RoleAdmin}
	other := model.Account{ID: "u2", Email: "b@x.test", PasswordHashed: "h", Name: "B", CreateTime: at(0), Role: model.RoleUser}
	keep, drop, others := ids.NewSessionID(), ids.NewSessionID(), ids.NewSessionID()
	for _, a := range []model.Account{want, other} {
		if err := s.CreateAccount(ctx, a); err != nil {
			t.Fatal(err)
		}
	}
	for id, user := range map[ids.SessionID]string{keep: "u1", drop: "u1", others: "u2"} {
		if err := s.CreateSession(ctx, model.Session{ID: id, UserID: user, StartTime: at(0), EndsTime: at(720), IsValid: true}); err != nil {
			t.Fatal(err)
		}
	}
	update := func(u store.AccountUpdate) {
		t.Helper()
		got, err := s.UpdateAccount(ctx, "u1", u, keep)
		if err != nil || got != want {
			t.Fatalf("update = %+v %v, want %+v", got, err, want)
		}
		if got, err := s.AccountByID(ctx, "u1"); err != nil || got != want {
			t.Fatalf("stored = %+v %v, want %+v", got, err, want)
		}
	}

	if _, err := s.UpdateAccount(ctx, "nope", store.AccountUpdate{Name: p("X")}, keep); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("missing account: %v", err)
	}
	// A conflict changes nothing, not even the other fields or the sessions.
	if _, err := s.UpdateAccount(ctx, "u1", store.AccountUpdate{Name: p("X"), Email: p("B@x.TEST"), PasswordHashed: p("x")}, keep); !errors.Is(err, store.ErrConflict) {
		t.Fatalf("duplicate email: %v", err)
	}
	want.Name = "Đức"
	update(store.AccountUpdate{Name: p("Đức")})
	if rows, _, err := s.ListAccounts(ctx, store.AccountFilter{Name: "duc", Limit: 10}); err != nil || len(rows) != 1 || rows[0] != want {
		t.Fatalf("search by new name: %+v %v", rows, err)
	}
	want.Email = "A@x.test" // only the case differs from the account's own email
	update(store.AccountUpdate{Email: p("A@x.test")})
	want.Email = "new@x.test"
	update(store.AccountUpdate{Email: p("new@x.test")})
	if got, err := s.AccountByEmail(ctx, "NEW@x.test"); err != nil || got != want {
		t.Fatalf("by new email: %+v %v", got, err)
	}
	if _, err := s.AccountByEmail(ctx, "a@x.test"); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("old email still works: %v", err)
	}
	if _, err := s.SessionByID(ctx, drop); err != nil {
		t.Fatalf("name or email change ended a session: %v", err)
	}

	want.PasswordHashed = "h2"
	update(store.AccountUpdate{PasswordHashed: p("h2")})
	if _, err := s.SessionByID(ctx, drop); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("session survived a password change: %v", err)
	}
	for _, id := range []ids.SessionID{keep, others} {
		if _, err := s.SessionByID(ctx, id); err != nil {
			t.Fatalf("password change ended the wrong session: %v", err)
		}
	}
}

func testSessions(t *testing.T, s store.Store) {
	ctx := context.Background()
	acc := model.Account{ID: "u1", Email: "a@x.test", PasswordHashed: "h", Name: "A", CreateTime: at(0), Role: model.RoleUser}
	if err := s.CreateAccount(ctx, acc); err != nil {
		t.Fatal(err)
	}
	sess := model.Session{ID: ids.NewSessionID(), UserID: "u1", StartTime: at(0), EndsTime: at(720), IsValid: true}
	if err := s.CreateSession(ctx, sess); err != nil {
		t.Fatal(err)
	}
	got, err := s.SessionByID(ctx, sess.ID)
	if err != nil || got != sess {
		t.Fatalf("session round trip: %+v %v", got, err)
	}
	if err := s.InvalidateSession(ctx, sess.ID); err != nil {
		t.Fatal(err)
	}
	if got, _ := s.SessionByID(ctx, sess.ID); got.IsValid {
		t.Fatal("still valid after invalidate")
	}
	if err := s.InvalidateSession(ctx, ids.NewSessionID()); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("invalidate missing: %v", err)
	}
	// Pruning removes invalid and ended sessions of that account only.
	live := model.Session{ID: ids.NewSessionID(), UserID: "u1", StartTime: at(0), EndsTime: at(720), IsValid: true}
	ended := model.Session{ID: ids.NewSessionID(), UserID: "u1", StartTime: at(0), EndsTime: at(10), IsValid: true}
	acc2 := model.Account{ID: "u2", Email: "b@x.test", PasswordHashed: "h", Name: "B", CreateTime: at(0), Role: model.RoleUser}
	if err := s.CreateAccount(ctx, acc2); err != nil {
		t.Fatal(err)
	}
	other := model.Session{ID: ids.NewSessionID(), UserID: "u2", StartTime: at(0), EndsTime: at(10), IsValid: false}
	for _, x := range []model.Session{live, ended, other} {
		if err := s.CreateSession(ctx, x); err != nil {
			t.Fatal(err)
		}
	}
	if err := s.DeleteDeadSessions(ctx, "u1", at(20)); err != nil {
		t.Fatal(err)
	}
	for _, x := range []model.Session{sess, ended} {
		if _, err := s.SessionByID(ctx, x.ID); !errors.Is(err, store.ErrNotFound) {
			t.Fatalf("dead session survived pruning: %v", err)
		}
	}
	for _, x := range []model.Session{live, other} {
		if _, err := s.SessionByID(ctx, x.ID); err != nil {
			t.Fatalf("pruning removed the wrong session: %v", err)
		}
	}
	// Deleting the account deletes its sessions.
	if err := s.DeleteAccountByID(ctx, "u1"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SessionByID(ctx, live.ID); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("session survived account deletion: %v", err)
	}
}
