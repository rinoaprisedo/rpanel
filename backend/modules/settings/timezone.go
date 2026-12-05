package settings

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"rpanel/backend/system"

	"github.com/gin-gonic/gin"

	"rpanel/backend/modules/activity_logs"
	"rpanel/backend/utils"
)

var ErrTimezoneInput = errors.New("invalid timezone")

// TimezoneInfo is the time zone of the server and the zones it can be switched to.
type TimezoneInfo struct {
	Timezone string   `json:"timezone"`
	Offset   string   `json:"offset"` // e.g. +07:00
	Now      string   `json:"now"`    // RFC3339 in the server zone
	Zones    []string `json:"zones"`
}

// TimezoneService reads and changes the system time zone through timedatectl.
type TimezoneService struct {
	run system.Runner
	mu  sync.Mutex
}

func NewTimezoneService(run system.Runner) *TimezoneService { return &TimezoneService{run: run} }

func (s *TimezoneService) zones(ctx context.Context) ([]string, error) {
	res, err := s.run.Run(ctx, 10*time.Second, "timedatectl", "list-timezones")
	if err != nil {
		return nil, fmt.Errorf("cannot list time zones: %s", strings.TrimSpace(res.Stderr+" "+err.Error()))
	}
	var out []string
	for _, l := range strings.Split(res.Stdout, "\n") {
		if l = strings.TrimSpace(l); l != "" {
			out = append(out, l)
		}
	}
	return out, nil
}

func (s *TimezoneService) current(ctx context.Context) (string, error) {
	res, err := s.run.Run(ctx, 10*time.Second, "timedatectl", "show", "-p", "Timezone", "--value")
	if err != nil {
		return "", fmt.Errorf("cannot read the time zone: %s", strings.TrimSpace(res.Stderr+" "+err.Error()))
	}
	return strings.TrimSpace(res.Stdout), nil
}

func (s *TimezoneService) Get(ctx context.Context) (*TimezoneInfo, error) {
	zones, err := s.zones(ctx)
	if err != nil {
		return nil, err
	}
	name, err := s.current(ctx)
	if err != nil {
		return nil, err
	}
	now := time.Now()
	if loc, err := time.LoadLocation(name); err == nil {
		now = now.In(loc)
	}
	return &TimezoneInfo{Timezone: name, Offset: now.Format("-07:00"), Now: now.Format(time.RFC3339), Zones: zones}, nil
}

// Set switches the system time zone. Cron and this process only read the zone at start, so cron is
// restarted and the panel's own zone is reloaded to make the change take effect right away.
func (s *TimezoneService) Set(ctx context.Context, name string) (*TimezoneInfo, error) {
	name = strings.TrimSpace(name)
	zones, err := s.zones(ctx)
	if err != nil {
		return nil, err
	}
	ok := false
	for _, z := range zones {
		if z == name {
			ok = true
			break
		}
	}
	if !ok {
		return nil, fmt.Errorf("%w: %q is not a known time zone", ErrTimezoneInput, name)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if res, err := s.run.Run(ctx, 15*time.Second, "timedatectl", "set-timezone", name); err != nil {
		return nil, fmt.Errorf("cannot set the time zone: %s", strings.TrimSpace(res.Stderr+" "+err.Error()))
	}
	if loc, err := time.LoadLocation(name); err == nil {
		time.Local = loc
	}
	for _, unit := range []string{"cron", "crond"} {
		if _, err := s.run.Run(ctx, 15*time.Second, "systemctl", "restart", unit); err == nil {
			break
		}
	}
	return s.Get(ctx)
}

// Timezone godoc
// @Summary		Time zone of the server and the zones it can be set to
// @Tags			settings
// @Security		SessionCookie
// @Router			/settings/timezone [get]
func (h *Handler) Timezone(c *gin.Context) {
	info, err := h.tz.Get(c.Request.Context())
	if err != nil {
		utils.Error(c, 422, err.Error())
		return
	}
	utils.Success(c, 200, "ok", info)
}

// SetTimezone godoc
// @Summary		Set the time zone of the server
// @Tags			settings
// @Security		SessionCookie
// @Router			/settings/timezone [put]
func (h *Handler) SetTimezone(c *gin.Context) {
	var req struct {
		Timezone string `json:"timezone"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, 400, "invalid request")
		return
	}
	info, err := h.tz.Set(c.Request.Context(), req.Timezone)
	switch {
	case errors.Is(err, ErrTimezoneInput):
		utils.Error(c, 400, err.Error())
	case err != nil:
		utils.Error(c, 422, err.Error())
	default:
		activity_logs.Audit(c, activity_logs.ActionUpdate, "settings", "timezone", gin.H{"timezone": info.Timezone})
		utils.Success(c, 200, "ok", info)
	}
}
