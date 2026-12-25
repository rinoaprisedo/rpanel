package settings

import "testing"

func TestValidSettingColors(t *testing.T) {
	cases := []struct {
		key, value string
		want       bool
	}{
		{"primary_color", "#0a0a0a", true},
		{"primary_color", "", false},
		{"primary_color_dark", "#f3f2ee", true},
		{"primary_color_dark", "red", false},
		{"sidebar_color", "", true},
		{"sidebar_color", "#fbfbf8", true},
		{"sidebar_color", "#fff;}", false},
		{"sidebar_color_dark", "", true},
		{"sidebar_color_dark", "url(x)", false},
	}
	for _, c := range cases {
		if got := validSetting(c.key, c.value); got != c.want {
			t.Errorf("validSetting(%q, %q) = %v, want %v", c.key, c.value, got, c.want)
		}
	}
}
