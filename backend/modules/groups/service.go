package groups

import (
	"errors"
	"fmt"
	"path"
	"regexp"
	"strings"

	"gorm.io/gorm"
)

var (
	ErrNotFound = errors.New("group not found")
	ErrBadInput = errors.New("invalid input")
	colorRe     = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
)

type Input struct {
	Name  string `json:"name"`
	Color string `json:"color"`
	Note  string `json:"note"`
}

// View is a group together with what it holds.
type View struct {
	Group
	Websites   []string `json:"websites"`   // website uuids
	Containers []string `json:"containers"` // container names
	Folders    []string `json:"folders"`    // absolute folder paths
	Crons      []string `json:"crons"`      // cron job uuids
}

type Service struct{ db *gorm.DB }

func NewService(db *gorm.DB) *Service { return &Service{db: db} }

func clean(in Input) (Input, error) {
	in.Name = strings.Join(strings.Fields(in.Name), " ")
	in.Note = strings.TrimSpace(in.Note)
	in.Color = strings.TrimSpace(in.Color)
	switch {
	case in.Name == "":
		return in, fmt.Errorf("%w: name is required", ErrBadInput)
	case len([]rune(in.Name)) > 60:
		return in, fmt.Errorf("%w: name is limited to 60 characters", ErrBadInput)
	case len([]rune(in.Note)) > 255:
		return in, fmt.Errorf("%w: note is limited to 255 characters", ErrBadInput)
	case in.Color != "" && !colorRe.MatchString(in.Color):
		return in, fmt.Errorf("%w: color must look like #1a2b3c", ErrBadInput)
	}
	return in, nil
}

func (s *Service) nameTaken(name string, exceptID uint64) (bool, error) {
	var n int64
	err := s.db.Model(&Group{}).Where("lower(name) = lower(?) AND id <> ?", name, exceptID).Count(&n).Error
	return n > 0, err
}

func (s *Service) List() ([]View, error) {
	var gs []Group
	if err := s.db.Order("lower(name)").Find(&gs).Error; err != nil {
		return nil, err
	}
	var ms []Member
	if err := s.db.Order("ref").Find(&ms).Error; err != nil {
		return nil, err
	}
	out := make([]View, len(gs))
	idx := map[uint64]int{}
	for i, g := range gs {
		out[i] = View{Group: g, Websites: []string{}, Containers: []string{}, Folders: []string{}, Crons: []string{}}
		idx[g.ID] = i
	}
	for _, m := range ms {
		i, ok := idx[m.GroupID]
		if !ok {
			continue
		}
		switch m.Kind {
		case KindWebsite:
			out[i].Websites = append(out[i].Websites, m.Ref)
		case KindFolder:
			out[i].Folders = append(out[i].Folders, m.Ref)
		case KindCron:
			out[i].Crons = append(out[i].Crons, m.Ref)
		default:
			out[i].Containers = append(out[i].Containers, m.Ref)
		}
	}
	return out, nil
}

func (s *Service) get(uuid string) (*Group, error) {
	var g Group
	if err := s.db.Where("uuid = ?", uuid).First(&g).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &g, nil
}

func (s *Service) Create(in Input, actor *uint64) (*Group, error) {
	in, err := clean(in)
	if err != nil {
		return nil, err
	}
	if taken, err := s.nameTaken(in.Name, 0); err != nil {
		return nil, err
	} else if taken {
		return nil, fmt.Errorf("%w: a group named %q already exists", ErrBadInput, in.Name)
	}
	g := Group{Name: in.Name, Color: in.Color, Note: in.Note}
	g.CreatedBy, g.UpdatedBy = actor, actor
	return &g, s.db.Create(&g).Error
}

func (s *Service) Update(uuid string, in Input, actor *uint64) (*Group, error) {
	in, err := clean(in)
	if err != nil {
		return nil, err
	}
	g, err := s.get(uuid)
	if err != nil {
		return nil, err
	}
	if taken, err := s.nameTaken(in.Name, g.ID); err != nil {
		return nil, err
	} else if taken {
		return nil, fmt.Errorf("%w: a group named %q already exists", ErrBadInput, in.Name)
	}
	g.Name, g.Color, g.Note, g.UpdatedBy = in.Name, in.Color, in.Note, actor
	return g, s.db.Save(g).Error
}

// Delete removes the group only; its websites and containers are untouched and become ungrouped.
func (s *Service) Delete(uuid string, actor *uint64) (*Group, error) {
	g, err := s.get(uuid)
	if err != nil {
		return nil, err
	}
	return g, s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("group_id = ?", g.ID).Delete(&Member{}).Error; err != nil {
			return err
		}
		g.DeletedBy = actor
		if err := tx.Save(g).Error; err != nil {
			return err
		}
		return tx.Delete(g).Error
	})
}

// Assign moves an item into a group; an empty groupUUID takes it out of its group.
func (s *Service) Assign(kind, ref, groupUUID string) error {
	ref = strings.TrimSpace(ref)
	if kind != KindWebsite && kind != KindContainer && kind != KindFolder && kind != KindCron {
		return fmt.Errorf("%w: unknown item", ErrBadInput)
	}
	if kind == KindFolder {
		if !strings.HasPrefix(ref, "/") {
			return fmt.Errorf("%w: folder path must be absolute", ErrBadInput)
		}
		ref = path.Clean(ref)
	}
	if ref == "" || len(ref) > 500 {
		return fmt.Errorf("%w: unknown item", ErrBadInput)
	}
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("kind = ? AND ref = ?", kind, ref).Delete(&Member{}).Error; err != nil {
			return err
		}
		if groupUUID == "" {
			return nil
		}
		var g Group
		if err := tx.Where("uuid = ?", groupUUID).First(&g).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		return tx.Create(&Member{GroupID: g.ID, Kind: kind, Ref: ref}).Error
	})
}
