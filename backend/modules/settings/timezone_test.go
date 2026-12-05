package settings

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"rpanel/backend/system"
)

type tzRunner struct {
	zone  string
	calls []string
}

func (r *tzRunner) Run(_ context.Context, _ time.Duration, name string, args ...string) (system.Result, error) {
	r.calls = append(r.calls, name+" "+strings.Join(args, " "))
	switch {
	case name == "timedatectl" && args[0] == "list-timezones":
		return system.Result{Stdout: "Asia/Jakarta\nUTC\nEurope/Paris\n"}, nil
	case name == "timedatectl" && args[0] == "show":
		return system.Result{Stdout: r.zone + "\n"}, nil
	case name == "timedatectl" && args[0] == "set-timezone":
		r.zone = args[1]
	}
	return system.Result{}, nil
}

func TestTimezone(t *testing.T) {
	r := &tzRunner{zone: "UTC"}
	s := NewTimezoneService(r)
	saved := time.Local
	defer func() { time.Local = saved }()

	info, err := s.Get(context.Background())
	if err != nil || info.Timezone != "UTC" || len(info.Zones) != 3 || info.Offset != "+00:00" {
		t.Fatalf("get: %+v %v", info, err)
	}
	if _, err := s.Set(context.Background(), "Mars/Base"); !errors.Is(err, ErrTimezoneInput) {
		t.Errorf("unknown zone = %v", err)
	}
	if _, err := s.Set(context.Background(), "--help"); !errors.Is(err, ErrTimezoneInput) {
		t.Errorf("option-looking zone = %v", err)
	}
	for _, c := range r.calls {
		if strings.HasPrefix(c, "timedatectl set-timezone") {
			t.Fatalf("a rejected zone reached timedatectl: %v", r.calls)
		}
	}
	info, err = s.Set(context.Background(), "Asia/Jakarta")
	if err != nil || info.Timezone != "Asia/Jakarta" || info.Offset != "+07:00" {
		t.Fatalf("set: %+v %v", info, err)
	}
}
