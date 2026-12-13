package dashboard

import (
	"context"
	"errors"
	"path/filepath"
	"strconv"
	"time"

	"rpanel/backend/config"
	"rpanel/backend/modules/activity_logs"
	"rpanel/backend/system"
	"rpanel/backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// Handler is the HTTP layer for the dashboard module.
type Handler struct {
	collector *Collector
	analyzer  *Analyzer
	probes    *Probes
	swap      *SwapService
	groupUse  *GroupUsageService
}

// NewHandler starts the background sampler and update checker (stopped when ctx is cancelled).
func NewHandler(ctx context.Context, db *gorm.DB, cfg *config.Config) *Handler {
	c := NewCollector()
	// Charts survive restarts and panel updates: the history lives in the private storage dir.
	historyPath := filepath.Join(cfg.PrivateStoragePath, "metrics-history.gob")
	c.LoadHistory(historyPath)
	c.Start(ctx)
	c.PersistHistory(ctx, historyPath)
	h := &Handler{collector: c, swap: NewSwapService(system.Default), groupUse: NewGroupUsageService(db)}
	h.probes = NewProbes(system.Default, db, "", nil)
	h.analyzer = NewAnalyzer(cfg.NginxLogDir, h.probes.Domains)
	h.probes.analyzer = h.analyzer
	h.probes.StartUpdateChecks(ctx)
	h.probes.StartReleaseChecks(ctx)
	return h
}

// RefreshUpdates recounts pending package updates in the background (called after an update job).
func (h *Handler) RefreshUpdates() {
	go h.probes.refreshUpdates(context.Background())
}

// Overview godoc
// @Summary		Current host metrics (CPU, memory, disk, network, load)
// @Tags			dashboard
// @Security		SessionCookie
// @Success		200	{object}	utils.Response
// @Router			/dashboard/overview [get]
func (h *Handler) Overview(c *gin.Context) {
	utils.Success(c, 200, "ok", h.collector.Overview())
}

// History godoc
// @Summary		Metric samples: the last ~5 minutes (3s apart), or averaged points for range 1h|6h|24h|7d|30d|90d|180d|365d
// @Tags			dashboard
// @Security		SessionCookie
// @Param			range	query	string	false	"1h|6h|24h|7d|30d|90d|180d|365d (history is kept in memory since the panel started)"
// @Success		200	{object}	utils.Response
// @Router			/dashboard/history [get]
func (h *Handler) History(c *gin.Context) {
	if r := c.Query("range"); r != "" {
		pts, err := h.collector.HistoryRange(r)
		if err != nil {
			utils.Error(c, 400, "unknown range")
			return
		}
		utils.Success(c, 200, "ok", pts)
		return
	}
	utils.Success(c, 200, "ok", h.collector.History())
}

// Traffic godoc
// @Summary		Website traffic analytics from the nginx access logs
// @Tags			dashboard
// @Security		SessionCookie
// @Param			range	query	string	false	"1h|6h|24h|7d, default 24h"
// @Param			site	query	string	false	"a managed domain; default all"
// @Success		200	{object}	utils.Response
// @Router			/dashboard/traffic [get]
func (h *Handler) Traffic(c *gin.Context) {
	t, err := h.analyzer.Traffic(c.DefaultQuery("range", "24h"), c.Query("site"))
	switch {
	case errors.Is(err, ErrBadRange), errors.Is(err, ErrUnknownSite):
		utils.Error(c, 400, err.Error())
	case err != nil:
		utils.Error(c, 500, "could not read the access logs")
	default:
		utils.Success(c, 200, "ok", t)
	}
}

// Insights godoc
// @Summary		Prioritised findings plus site, service, update and firewall status
// @Tags			dashboard
// @Security		SessionCookie
// @Success		200	{object}	utils.Response
// @Router			/dashboard/insights [get]
func (h *Handler) Insights(c *gin.Context) {
	utils.Success(c, 200, "ok", h.probes.Build(c.Request.Context(), h.collector))
}

// Processes godoc
// @Summary		Top processes by cpu or mem
// @Tags			dashboard
// @Security		SessionCookie
// @Param			sort	query	string	false	"cpu|mem"
// @Param			limit	query	int		false	"max 50, default 10"
// @Success		200	{object}	utils.Response
// @Router			/dashboard/processes [get]
func (h *Handler) Processes(c *gin.Context) {
	by := "cpu"
	if c.Query("sort") == "mem" {
		by = "mem"
	}
	n, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))
	if n < 1 || n > 50 {
		n = 10
	}
	utils.Success(c, 200, "ok", TopProcesses(c.Request.Context(), by, n))
}

// GroupUsage godoc
// @Summary		Live CPU and memory per group, busiest first
// @Tags			dashboard
// @Security		SessionCookie
// @Success		200	{object}	utils.Response
// @Router			/dashboard/group-usage [get]
func (h *Handler) GroupUsage(c *gin.Context) {
	utils.Success(c, 200, "ok", h.groupUse.Usage(c.Request.Context(), h.collector.Overview().CPUCores))
}

// Swap godoc
// @Summary		Swap of this machine: devices, the panel-managed swap file, swappiness and the largest size that fits
// @Tags			dashboard
// @Security		SessionCookie
// @Router			/dashboard/swap [get]
func (h *Handler) Swap(c *gin.Context) {
	utils.Success(c, 200, "ok", h.swap.Info())
}

type swapReq struct {
	SizeMB     *int `json:"size_mb" binding:"required"`
	Swappiness *int `json:"swappiness"`
}

// SetSwap godoc
// @Summary		Resize (or remove with size_mb 0) the panel-managed swap file and optionally set vm.swappiness
// @Tags			dashboard
// @Security		SessionCookie
// @Router			/dashboard/swap [put]
func (h *Handler) SetSwap(c *gin.Context) {
	var req swapReq
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, 400, "size_mb is required")
		return
	}
	info, err := h.swap.Apply(c.Request.Context(), *req.SizeMB, req.Swappiness)
	switch {
	case errors.Is(err, ErrSwapInput):
		utils.Error(c, 400, err.Error())
	case errors.Is(err, ErrSwapState):
		utils.Error(c, 409, err.Error())
	case err != nil:
		utils.Error(c, 422, err.Error())
	default:
		activity_logs.Audit(c, activity_logs.ActionUpdate, MenuServer, "swap", gin.H{"size_mb": *req.SizeMB, "swappiness": req.Swappiness})
		utils.Success(c, 200, "ok", info)
	}
}

// Reboot godoc
// @Summary		Reboot the server (the response is sent first; the machine goes down a few seconds later)
// @Tags			dashboard
// @Security		SessionCookie
// @Router			/dashboard/reboot [post]
func (h *Handler) Reboot(c *gin.Context) {
	activity_logs.Audit(c, activity_logs.ActionUpdate, MenuServer, "reboot", nil)
	go func() {
		time.Sleep(2 * time.Second)
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		_, _ = system.Default.Run(ctx, 30*time.Second, "systemctl", "reboot")
	}()
	utils.Success(c, 200, "Server is restarting", nil)
}
