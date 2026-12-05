package dashboard

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"rpanel/backend/system"
)

type swapRunner struct {
	file  string
	calls []string
	fail  map[string]bool
}

func (r *swapRunner) Run(_ context.Context, _ time.Duration, name string, args ...string) (system.Result, error) {
	r.calls = append(r.calls, name)
	if r.fail[name] {
		return system.Result{Stderr: name + ": nope"}, errors.New("exit 1")
	}
	if name == "fallocate" {
		mb, _ := strconv.Atoi(strings.TrimSuffix(args[1], "M"))
		return system.Result{}, os.WriteFile(r.file, make([]byte, mb<<20/1024), 0o600) // sparse stand-in: size is checked via FileSize only loosely
	}
	return system.Result{}, nil
}

func newSwapSvc(t *testing.T, fstab string) (*SwapService, *swapRunner, string) {
	t.Helper()
	dir := t.TempDir()
	r := &swapRunner{file: filepath.Join(dir, "swapfile"), fail: map[string]bool{}}
	s := NewSwapService(r)
	s.file = r.file
	s.procSwaps = filepath.Join(dir, "swaps")
	s.fstab = filepath.Join(dir, "fstab")
	s.sysctlConf = filepath.Join(dir, "sysctl.conf")
	s.swappiness = filepath.Join(dir, "swappiness")
	os.WriteFile(s.procSwaps, []byte("Filename\tType\tSize\tUsed\tPriority\n"), 0o644)
	os.WriteFile(s.fstab, []byte(fstab), 0o644)
	s.diskFree = func() uint64 { return 20 << 30 }
	s.memStats = func() (uint64, uint64) { return 4 << 30, 2 << 30 }
	return s, r, dir
}

func TestSwapCreate(t *testing.T) {
	s, r, _ := newSwapSvc(t, "UUID=abc / ext4 defaults 0 1\n")
	in, err := s.Apply(context.Background(), 512, nil)
	if err != nil {
		t.Fatal(err)
	}
	if got := strings.Join(r.calls, ","); got != "fallocate,mkswap,swapon" {
		t.Errorf("calls = %s", got)
	}
	fs, _ := os.ReadFile(s.fstab)
	if !strings.Contains(string(fs), "UUID=abc / ext4") || strings.Count(string(fs), s.file+" none swap sw 0 0") != 1 {
		t.Errorf("fstab = %q", fs)
	}
	if !in.FileExists {
		t.Error("swap file missing")
	}
	// the same request again must not duplicate the fstab line
	s.Apply(context.Background(), 512, nil)
	fs, _ = os.ReadFile(s.fstab)
	if strings.Count(string(fs), "swap sw") != 1 {
		t.Errorf("fstab duplicated: %q", fs)
	}
}

func TestSwapResizeTurnsOffFirstAndRefusesWhenRAMIsShort(t *testing.T) {
	s, r, _ := newSwapSvc(t, "")
	s.Apply(context.Background(), 256, nil)
	os.WriteFile(s.procSwaps, []byte("Filename\tType\tSize\tUsed\tPriority\n"+s.file+"\tfile\t262144\t1024\t-2\n"), 0o644)
	r.calls = nil
	if _, err := s.Apply(context.Background(), 512, nil); err != nil {
		t.Fatal(err)
	}
	if r.calls[0] != "swapoff" {
		t.Errorf("an active swap file must be switched off first: %v", r.calls)
	}

	// 1 GB in use, only 512 MB RAM free: swapoff would push the machine into OOM
	os.WriteFile(s.procSwaps, []byte("Filename\tType\tSize\tUsed\tPriority\n"+s.file+"\tfile\t1048576\t1048576\t-2\n"), 0o644)
	s.memStats = func() (uint64, uint64) { return 4 << 30, 512 << 20 }
	r.calls = nil
	if _, err := s.Apply(context.Background(), 2048, nil); !errors.Is(err, ErrSwapState) {
		t.Errorf("err = %v, want ErrSwapState", err)
	}
	if len(r.calls) != 0 {
		t.Errorf("nothing may run when refused: %v", r.calls)
	}
}

func TestSwapLimitsAndInput(t *testing.T) {
	s, r, _ := newSwapSvc(t, "")
	s.diskFree = func() uint64 { return 3 << 30 } // 2 GB usable
	for _, mb := range []int{1, 127, maxSwapMB + 1, -5} {
		if _, err := s.Apply(context.Background(), mb, nil); !errors.Is(err, ErrSwapInput) {
			t.Errorf("size %d: %v, want ErrSwapInput", mb, err)
		}
	}
	if _, err := s.Apply(context.Background(), 4096, nil); !errors.Is(err, ErrSwapState) {
		t.Errorf("too big for the disk: %v", err)
	}
	bad := 101
	if _, err := s.Apply(context.Background(), 256, &bad); !errors.Is(err, ErrSwapInput) {
		t.Errorf("swappiness 101: %v", err)
	}
	if len(r.calls) != 0 {
		t.Errorf("rejected requests ran commands: %v", r.calls)
	}
}

func TestSwapRemoveAndSwappiness(t *testing.T) {
	s, _, _ := newSwapSvc(t, "UUID=abc / ext4 defaults 0 1\n")
	s.Apply(context.Background(), 256, nil)
	v := 10
	in, err := s.Apply(context.Background(), 0, &v)
	if err != nil {
		t.Fatal(err)
	}
	if in.FileExists {
		t.Error("swap file must be gone")
	}
	fs, _ := os.ReadFile(s.fstab)
	if strings.Contains(string(fs), "swap") || !strings.Contains(string(fs), "UUID=abc") {
		t.Errorf("fstab = %q", fs)
	}
	conf, _ := os.ReadFile(s.sysctlConf)
	if !strings.Contains(string(conf), "vm.swappiness = 10") {
		t.Errorf("sysctl conf = %q", conf)
	}
}

func TestSwapFailedSwaponCleansUp(t *testing.T) {
	s, r, _ := newSwapSvc(t, "")
	r.fail["swapon"] = true
	if _, err := s.Apply(context.Background(), 256, nil); err == nil {
		t.Fatal("want an error")
	}
	if _, err := os.Stat(s.file); !os.IsNotExist(err) {
		t.Error("the unusable file must be removed")
	}
	if fs, _ := os.ReadFile(s.fstab); strings.Contains(string(fs), "swap") {
		t.Errorf("fstab must stay untouched: %q", fs)
	}
}

func TestParseSwaps(t *testing.T) {
	d := parseSwaps("Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority\n/swapfile file 2097148 1024 -2\n/dev/vda2 partition 524284 0 -3\n")
	if len(d) != 2 || d[0].Size != 2097148*1024 || d[0].Used != 1024*1024 || d[1].Type != "partition" {
		t.Errorf("%+v", d)
	}
}
