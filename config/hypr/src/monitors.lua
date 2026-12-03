local root = require("src")

local M = {}
local selected_external

local function refresh(activate)
	local laptop, external
	for _, monitor in ipairs(hl.get_monitors()) do
		if monitor.enabled and not monitor.is_mirror then
			if monitor.name == root.monitor1 then
				laptop = monitor
			elseif not external or monitor.name == selected_external then
				external = monitor
			end
		end
	end

	local changed = selected_external ~= (external and external.name)
	selected_external = external and external.name
	local target = external or laptop

	hl.workspace_rule({
		workspace = "2",
		monitor = target and target.name or root.monitor1,
		default = external ~= nil,
		persistent = true,
	})

	local workspace = hl.get_workspace(2)
	if target and workspace then
		if not workspace.monitor or workspace.monitor.name ~= target.name then
			hl.dispatch(hl.dsp.workspace.move({ workspace = 2, monitor = target.name }))
		end
		if activate and external and changed then
			external:set_workspace(2)
		end
	end
end

function M.setup()
	refresh(false)
	local function on_hotplug()
		hl.timer(function()
			refresh(true)
		end, { timeout = 100, type = "oneshot" })
	end
	hl.on("monitor.added", on_hotplug)
	hl.on("monitor.removed", on_hotplug)
end

return M
