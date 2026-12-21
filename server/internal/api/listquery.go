package api

import (
	"fmt"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"time"

	"github.com/KyAnhVo/brainlog-website/server/internal/apitime"
	"github.com/KyAnhVo/brainlog-website/server/internal/store"
)

var (
	sortFields = []store.SortField{
		store.SortTrackingNumber, store.SortPOL, store.SortPOD,
		store.SortLastStatusOccurringTime, store.SortCreationTime,
	}
	pageSizes  = []int{10, 20, 50, 100}
	integerRe  = regexp.MustCompile(`^-?\d+$`)
	epoch      = time.Date(1970, 1, 1, 0, 0, 0, 0, time.UTC)
	listParams = []string{
		"trackingNumber", "pol", "pod",
		"creationTimeMin", "creationTimeMax", "lastStatusOccurringTimeMin", "lastStatusOccurringTimeMax",
		"sortBy", "sortDirection", "page", "pageSize",
	}
)

// listQuery is a validated GET /api/admin/tracking query.
type listQuery struct {
	filter   store.TrackingFilter
	page     int
	pageSize int
}

func defaultDesc(f store.SortField) bool {
	switch f {
	case store.SortTrackingNumber, store.SortPOL, store.SortPOD:
		return false
	default:
		return true
	}
}

// parseListQuery applies defaults and every 400 rule from docs/spec/tracking.md that can be
// checked without the result set. The pageCount < page rule is checked by the caller.
// Unknown parameters are ignored. A known parameter given more than once is a 400.
func parseListQuery(v url.Values, now time.Time) (listQuery, error) {
	if err := noRepeats(v, listParams); err != nil {
		return listQuery{}, err
	}

	timeParam := func(name string, fallback time.Time) (time.Time, error) {
		if !v.Has(name) {
			return fallback, nil
		}
		t, err := apitime.Parse(v.Get(name))
		if err != nil {
			return time.Time{}, fmt.Errorf("%s is not a valid time (yyyy-mm-ddThh:mm:ss.xxxZ)", name)
		}
		if t.After(now.Add(AcceptedBuffer)) {
			return time.Time{}, fmt.Errorf("%s is in the future", name)
		}
		return t, nil
	}

	var q listQuery
	f := &q.filter
	f.TrackingNumber = v.Get("trackingNumber")
	f.POL = v.Get("pol")
	f.POD = v.Get("pod")

	var err error
	if f.CreationTimeMin, err = timeParam("creationTimeMin", epoch); err != nil {
		return q, err
	}
	if f.CreationTimeMax, err = timeParam("creationTimeMax", now); err != nil {
		return q, err
	}
	if f.LastStatusOccurringTimeMin, err = timeParam("lastStatusOccurringTimeMin", epoch); err != nil {
		return q, err
	}
	if f.LastStatusOccurringTimeMax, err = timeParam("lastStatusOccurringTimeMax", now); err != nil {
		return q, err
	}
	if f.CreationTimeMin.After(f.CreationTimeMax) {
		return q, fmt.Errorf("creationTimeMin is after creationTimeMax")
	}
	if f.LastStatusOccurringTimeMin.After(f.LastStatusOccurringTimeMax) {
		return q, fmt.Errorf("lastStatusOccurringTimeMin is after lastStatusOccurringTimeMax")
	}

	f.SortBy = store.SortLastStatusOccurringTime
	if v.Has("sortBy") {
		sb := store.SortField(v.Get("sortBy"))
		if !slices.Contains(sortFields, sb) {
			return q, fmt.Errorf("sortBy %q is not supported", sb)
		}
		f.SortBy = sb
	}

	f.Desc = defaultDesc(f.SortBy)
	if v.Has("sortDirection") {
		switch v.Get("sortDirection") {
		case "asc":
			f.Desc = false
		case "desc":
			f.Desc = true
		default:
			return q, fmt.Errorf(`sortDirection must be "asc" or "desc"`)
		}
	}

	if q.page, q.pageSize, err = parsePaging(v); err != nil {
		return q, err
	}
	f.Offset = (q.page - 1) * q.pageSize
	f.Limit = q.pageSize
	return q, nil
}

// accountListQuery is a validated GET /api/admin/accounts query.
type accountListQuery struct {
	filter   store.AccountFilter
	page     int
	pageSize int
}

var accountListParams = []string{"name", "page", "pageSize"}

// parseAccountListQuery applies the same paging rules as the tracking list. Unknown parameters
// are ignored; the pageCount < page rule is checked by the caller.
func parseAccountListQuery(v url.Values) (accountListQuery, error) {
	var q accountListQuery
	if err := noRepeats(v, accountListParams); err != nil {
		return q, err
	}
	var err error
	if q.page, q.pageSize, err = parsePaging(v); err != nil {
		return q, err
	}
	q.filter = store.AccountFilter{Name: v.Get("name"), Offset: (q.page - 1) * q.pageSize, Limit: q.pageSize}
	return q, nil
}

// noRepeats rejects a known parameter given more than once.
func noRepeats(v url.Values, names []string) error {
	for _, name := range names {
		if len(v[name]) > 1 {
			return fmt.Errorf("%s is given more than once", name)
		}
	}
	return nil
}

func intParam(v url.Values, name string, fallback int) (int, error) {
	if !v.Has(name) {
		return fallback, nil
	}
	s := v.Get(name)
	if !integerRe.MatchString(s) {
		return 0, fmt.Errorf("%s must be an integer", name)
	}
	n, err := strconv.ParseInt(s, 10, 32)
	if err != nil {
		return 0, fmt.Errorf("%s is out of range", name)
	}
	return int(n), nil
}

// parsePaging reads page (default 1, at least 1) and pageSize (default 20, one of pageSizes).
func parsePaging(v url.Values) (page, pageSize int, err error) {
	if page, err = intParam(v, "page", 1); err != nil {
		return 0, 0, err
	}
	if page < 1 {
		return 0, 0, fmt.Errorf("page must be at least 1")
	}
	if pageSize, err = intParam(v, "pageSize", 20); err != nil {
		return 0, 0, err
	}
	if !slices.Contains(pageSizes, pageSize) {
		return 0, 0, fmt.Errorf("pageSize must be one of 10, 20, 50, 100")
	}
	return page, pageSize, nil
}

// pageCountFor is the number of pages of size pageSize that total rows fill.
func pageCountFor(total, pageSize int) int {
	return (total + pageSize - 1) / pageSize
}

// pastLastPage is the spec's "pageCount < page" rule, except that page 1 of nothing is fine.
func pastLastPage(page, pageCount int) bool {
	return pageCount < page && !(pageCount == 0 && page == 1)
}
