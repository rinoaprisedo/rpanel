package dashboard

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"rpanel/backend/system"

	"github.com/shirou/gopsutil/v4/disk"
	"github.com/shirou/gopsutil/v4/mem"
)

const (
	swapFile      = "/swapfile"
	minSwapMB     = 128
	maxSwapMB     = 64 * 1024
	keepDiskMB    = 1024 // free space that must remain after the swap file is created
	keepMemMB     = 256  // free RAM that must remain after swapping out the old file's contents
	defaultSwappy = 60
)

var (
	ErrSwapInput = errors.New("invalid swap request")
	ErrSwapState = errors.New("swap cannot be changed right now")
)

// SwapDevice is one active swap area as listed in /proc/swaps.
type SwapDevice struct {
	Path string `json:"path"`
	Type string `json:"type"`
	Size uint64 `json:"size"` // bytes
	Used uint64 `json:"used"` // bytes
}

// SwapInfo describes the swap of this machine and what the panel may change about it.
type SwapInfo struct {
	Total        uint64       `json:"total"`
	Used         uint64       `json:"used"`
	Devices      []SwapDevice `json:"devices"`
	FilePath     string       `json:"file_path"`
	FileExists   bool         `json:"file_exists"`
	FileActive   bool         `json:"file_active"`
	FileSize     uint64       `json:"file_size"` // bytes, the size on disk of the panel-managed swap file
	Swappiness   int          `json:"swappiness"`
	MemTotal     uint64       `json:"mem_total"`
	MemAvailable uint64       `json:"mem_available"`
	DiskFree     uint64       `json:"disk_free"`
	MaxSizeMB    int          `json:"max_size_mb"`
	MinSizeMB    int          `json:"min_size_mb"`
}

// SwapService resizes the panel-managed swap file (/swapfile). Swap partitions and other swap files
// are listed but never touched.
type SwapService struct {
	run  system.Runner
	mu   sync.Mutex
	file string

	procSwaps  string
	fstab      string
	sysctlConf string
	swappiness string // /proc/sys/vm/swappiness

	diskFree func() uint64
	memStats func() (total, available uint64)
}

func NewSwapService(run system.Runner) *SwapService {
	return &SwapService{
		run: run, file: swapFile,
		procSwaps: "/proc/swaps", fstab: "/etc/fstab", sysctlConf: "/etc/sysctl.d/99-rpanel-swap.conf", swappiness: "/proc/sys/vm/swappiness",
		diskFree: func() uint64 {
			if u, err := disk.Usage(filepath.Dir(swapFile)); err == nil {
				return u.Free
			}
			return 0
		},
		memStats: func() (uint64, uint64) {
			if m, err := mem.VirtualMemory(); err == nil {
				return m.Total, m.Available
			}
			return 0, 0
		},
	}
}

// parseSwaps reads /proc/swaps: "Filename Type Size Used Priority", sizes in KiB.
func parseSwaps(text string) []SwapDevice {
	var out []SwapDevice
	for i, line := range strings.Split(text, "\n") {
		f := strings.Fields(line)
		if i == 0 || len(f) < 4 {
			continue
		}
		size, _ := strconv.ParseUint(f[2], 10, 64)
		used, _ := strconv.ParseUint(f[3], 10, 64)
		out = append(out, SwapDevice{Path: f[0], Type: f[1], Size: size * 1024, Used: used * 1024})
	}
	return out
}

func (s *SwapService) devices() []SwapDevice {
	b, err := os.ReadFile(s.procSwaps)
	if err != nil {
		return nil
	}
	return parseSwaps(string(b))
}

func (s *SwapService) Info() SwapInfo {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.info()
}

func (s *SwapService) info() SwapInfo {
	in := SwapInfo{FilePath: s.file, Swappiness: defaultSwappy, MinSizeMB: minSwapMB, Devices: s.devices()}
	if in.Devices == nil {
		in.Devices = []SwapDevice{}
	}
	for _, d := range in.Devices {
		in.Total += d.Size
		in.Used += d.Used
		if d.Path == s.file {
			in.FileActive = true
		}
	}
	if st, err := os.Stat(s.file); err == nil && st.Mode().IsRegular() {
		in.FileExists, in.FileSize = true, uint64(st.Size())
	}
	if b, err := os.ReadFile(s.swappiness); err == nil {
		if n, err := strconv.Atoi(strings.TrimSpace(string(b))); err == nil {
			in.Swappiness = n
		}
	}
	in.MemTotal, in.MemAvailable = s.memStats()
	in.DiskFree = s.diskFree()
	in.MaxSizeMB = s.maxMB(in)
	return in
}

// maxMB is the largest swap file that fits: the old file's space is freed first, and some disk must stay free.
func (s *SwapService) maxMB(in SwapInfo) int {
	room := int64(in.DiskFree/(1<<20)) + int64(in.FileSize/(1<<20)) - keepDiskMB
	if room > maxSwapMB {
		room = maxSwapMB
	}
	if room < 0 {
		room = 0
	}
	return int(room)
}

// Apply sets the swap file to sizeMB (0 removes it) and, when swappiness is not nil, vm.swappiness.
func (s *SwapService) Apply(ctx context.Context, sizeMB int, swappiness *int) (SwapInfo, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if sizeMB != 0 && (sizeMB < minSwapMB || sizeMB > maxSwapMB) {
		return SwapInfo{}, fmt.Errorf("%w: size must be 0 (off) or %d MB to %d GB", ErrSwapInput, minSwapMB, maxSwapMB/1024)
	}
	if swappiness != nil && (*swappiness < 0 || *swappiness > 100) {
		return SwapInfo{}, fmt.Errorf("%w: swappiness must be 0 to 100", ErrSwapInput)
	}
	cur := s.info()
	resize := sizeMB != int(cur.FileSize>>20) || (sizeMB > 0 && !cur.FileActive) || (sizeMB == 0 && (cur.FileExists || cur.FileActive))
	if resize {
		if err := s.resize(ctx, cur, sizeMB); err != nil {
			return SwapInfo{}, err
		}
	}
	if swappiness != nil {
		if err := s.setSwappiness(ctx, *swappiness); err != nil {
			return SwapInfo{}, err
		}
	}
	return s.info(), nil
}

func (s *SwapService) resize(ctx context.Context, cur SwapInfo, sizeMB int) error {
	if sizeMB > cur.MaxSizeMB {
		return fmt.Errorf("%w: not enough free disk space, at most %d MB fit (1 GB stays free)", ErrSwapState, cur.MaxSizeMB)
	}
	if cur.FileActive {
		// swapoff has to move the used pages back into RAM first.
		var used uint64
		for _, d := range cur.Devices {
			if d.Path == s.file {
				used = d.Used
			}
		}
		if cur.MemAvailable < used+keepMemMB<<20 {
			return fmt.Errorf("%w: %d MB of swap is in use and only %d MB of RAM is free to take it back", ErrSwapState, used>>20, cur.MemAvailable>>20)
		}
		if res, err := s.run.Run(ctx, 5*time.Minute, "swapoff", s.file); err != nil {
			return fmt.Errorf("swapoff failed: %s", firstLine(res.Stderr))
		}
	}
	if err := os.Remove(s.file); err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("cannot remove old swap file: %w", err)
	}
	if sizeMB == 0 {
		return s.writeFstab(false)
	}
	if err := s.create(ctx, sizeMB); err != nil {
		os.Remove(s.file)
		return err
	}
	if res, err := s.run.Run(ctx, time.Minute, "swapon", s.file); err != nil {
		os.Remove(s.file)
		return fmt.Errorf("swapon failed (containers and some VPS types do not allow swap): %s", firstLine(res.Stderr))
	}
	return s.writeFstab(true)
}

// create allocates the file with fallocate and falls back to dd where holes are not allowed (btrfs, some xfs setups).
func (s *SwapService) create(ctx context.Context, sizeMB int) error {
	size := strconv.Itoa(sizeMB) + "M"
	if _, err := s.run.Run(ctx, time.Minute, "fallocate", "-l", size, s.file); err != nil {
		os.Remove(s.file)
		if res, err := s.run.Run(ctx, 15*time.Minute, "dd", "if=/dev/zero", "of="+s.file, "bs=1M", "count="+strconv.Itoa(sizeMB)); err != nil {
			return fmt.Errorf("cannot allocate the swap file: %s", firstLine(res.Stderr))
		}
	}
	if err := os.Chmod(s.file, 0o600); err != nil {
		return fmt.Errorf("cannot protect the swap file: %w", err)
	}
	if res, err := s.run.Run(ctx, time.Minute, "mkswap", s.file); err != nil {
		return fmt.Errorf("mkswap failed: %s", firstLine(res.Stderr))
	}
	return nil
}

// writeFstab keeps exactly one /swapfile line (or none) so the swap survives a reboot.
func (s *SwapService) writeFstab(enabled bool) error {
	b, err := os.ReadFile(s.fstab)
	if err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("cannot read fstab: %w", err)
	}
	var keep []string
	for _, line := range strings.Split(strings.TrimRight(string(b), "\n"), "\n") {
		if f := strings.Fields(line); len(f) > 0 && f[0] == s.file {
			continue
		}
		if line != "" || len(keep) > 0 {
			keep = append(keep, line)
		}
	}
	if enabled {
		keep = append(keep, s.file+" none swap sw 0 0")
	}
	return writeAtomic(s.fstab, strings.Join(keep, "\n")+"\n", 0o644)
}

func (s *SwapService) setSwappiness(ctx context.Context, v int) error {
	if res, err := s.run.Run(ctx, 15*time.Second, "sysctl", "-w", "vm.swappiness="+strconv.Itoa(v)); err != nil {
		return fmt.Errorf("sysctl failed: %s", firstLine(res.Stderr))
	}
	return writeAtomic(s.sysctlConf, "# Written by RPanel\nvm.swappiness = "+strconv.Itoa(v)+"\n", 0o644)
}

func writeAtomic(path, content string, mode os.FileMode) error {
	if st, err := os.Stat(path); err == nil {
		mode = st.Mode().Perm()
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), ".rpanel-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	if _, err := tmp.WriteString(content); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	if err := os.Chmod(tmp.Name(), mode); err != nil {
		return err
	}
	return os.Rename(tmp.Name(), path)
}

func firstLine(s string) string {
	s = strings.TrimSpace(s)
	if i := strings.IndexByte(s, '\n'); i >= 0 {
		s = s[:i]
	}
	if s == "" {
		return "unknown error"
	}
	return s
}
