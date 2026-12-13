package dashboard

import (
	"context"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"rpanel/backend/modules/docker"
	"rpanel/backend/modules/groups"
	"rpanel/backend/system"

	"github.com/shirou/gopsutil/v4/mem"
	"github.com/shirou/gopsutil/v4/process"
	"gorm.io/gorm"
)

// GroupUsage is what one group is using right now. CPU and MemPct are shares of the whole machine.
type GroupUsage struct {
	UUID     string  `json:"uuid"`
	Name     string  `json:"name"`
	Color    string  `json:"color"`
	CPU      float64 `json:"cpu"`
	MemPct   float64 `json:"mem"`
	MemBytes uint64  `json:"mem_bytes"`
}

type procSample struct {
	cpu float64 // cumulative cpu seconds
	at  time.Time
}

// GroupUsageService attributes live CPU and memory to groups: containers by name (docker stats),
// everything else by the working directory of a process (a group folder or the root of a member website).
type GroupUsageService struct {
	db *gorm.DB
	d  *docker.Docker

	mu     sync.Mutex
	prev   map[int32]procSample
	cached []GroupUsage
	at     time.Time
}

func NewGroupUsageService(db *gorm.DB) *GroupUsageService {
	return &GroupUsageService{db: db, d: &docker.Docker{Run: system.Default}, prev: map[int32]procSample{}}
}

// parseBytes reads docker's "12.5MiB" / "1.2GiB" / "800kB".
func parseBytes(s string) float64 {
	s = strings.TrimSpace(s)
	i := len(s)
	for i > 0 && (s[i-1] < '0' || s[i-1] > '9') && s[i-1] != '.' {
		i--
	}
	n, _ := strconv.ParseFloat(s[:i], 64)
	switch strings.ToLower(strings.TrimSpace(s[i:])) {
	case "kib":
		n *= 1 << 10
	case "mib":
		n *= 1 << 20
	case "gib":
		n *= 1 << 30
	case "tib":
		n *= 1 << 40
	case "kb":
		n *= 1e3
	case "mb":
		n *= 1e6
	case "gb":
		n *= 1e9
	}
	return n
}

// Usage returns every group, busiest first (CPU, then memory). Samples are shared for a few seconds between viewers.
func (s *GroupUsageService) Usage(ctx context.Context, cores int) []GroupUsage {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.cached != nil && time.Since(s.at) < 2*time.Second {
		return s.cached
	}
	if cores < 1 {
		cores = 1
	}
	var gs []groups.Group
	var ms []groups.Member
	if s.db.Order("id").Find(&gs).Error != nil || s.db.Find(&ms).Error != nil {
		return []GroupUsage{}
	}
	var sites []struct{ UUID, RootDir string }
	s.db.Table("websites").Select("uuid, root_dir").Where("deleted_at IS NULL").Scan(&sites)
	siteRoot := map[string]string{}
	for _, w := range sites {
		siteRoot[w.UUID] = w.RootDir
	}

	idx := map[uint64]int{}
	out := make([]GroupUsage, len(gs))
	for i, g := range gs {
		out[i] = GroupUsage{UUID: g.UUID.String(), Name: g.Name, Color: g.Color}
		idx[g.ID] = i
	}
	byContainer := map[string]int{}
	type dir struct {
		path string
		gi   int
	}
	var dirs []dir
	for _, m := range ms {
		i, ok := idx[m.GroupID]
		if !ok {
			continue
		}
		switch m.Kind {
		case groups.KindContainer:
			byContainer[m.Ref] = i
		case groups.KindFolder:
			dirs = append(dirs, dir{filepath.Clean(m.Ref), i})
		case groups.KindWebsite:
			if r := siteRoot[m.Ref]; r != "" {
				dirs = append(dirs, dir{filepath.Clean(r), i})
			}
		}
	}
	// the deepest directory wins when they nest
	sort.Slice(dirs, func(a, b int) bool { return len(dirs[a].path) > len(dirs[b].path) })

	var total uint64
	if vm, err := mem.VirtualMemoryWithContext(ctx); err == nil {
		total = vm.Total
	}
	add := func(i int, cpu float64, bytes uint64) {
		out[i].CPU += cpu
		out[i].MemBytes += bytes
	}

	if len(byContainer) > 0 {
		if st, err := s.d.Stats(ctx); err == nil {
			for _, c := range st {
				if i, ok := byContainer[c.Name]; ok {
					add(i, c.CPU/float64(cores), uint64(parseBytes(c.MemUsed)))
				}
			}
		}
	}

	if len(dirs) > 0 {
		now := time.Now()
		next := map[int32]procSample{}
		if procs, err := process.ProcessesWithContext(ctx); err == nil {
			for _, p := range procs {
				cwd, err := p.CwdWithContext(ctx)
				if err != nil || cwd == "" {
					continue
				}
				gi := -1
				for _, d := range dirs {
					if cwd == d.path || strings.HasPrefix(cwd, d.path+"/") {
						gi = d.gi
						break
					}
				}
				if gi < 0 {
					continue
				}
				var cpu float64
				if t, err := p.TimesWithContext(ctx); err == nil {
					cum := t.User + t.System
					next[p.Pid] = procSample{cum, now}
					if old, ok := s.prev[p.Pid]; ok && now.After(old.at) && cum >= old.cpu {
						cpu = (cum - old.cpu) / now.Sub(old.at).Seconds() * 100 / float64(cores)
					}
				}
				var rss uint64
				if mi, err := p.MemoryInfoWithContext(ctx); err == nil && mi != nil {
					rss = mi.RSS
				}
				add(gi, cpu, rss)
			}
		}
		s.prev = next
	}

	for i := range out {
		if total > 0 {
			out[i].MemPct = float64(out[i].MemBytes) / float64(total) * 100
		}
	}
	sort.SliceStable(out, func(a, b int) bool {
		if out[a].CPU != out[b].CPU {
			return out[a].CPU > out[b].CPU
		}
		return out[a].MemBytes > out[b].MemBytes
	})
	s.cached, s.at = out, time.Now()
	return out
}
