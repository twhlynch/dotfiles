local root = require("src")

local M = {}

function M.arrange(terminal, browser)
	for _, window in ipairs({ terminal, browser }) do
		if window.workspace.id ~= 2 then
			hl.dispatch(hl.dsp.window.move({ window = window, workspace = 2, follow = false }))
		end
	end

	hl.dispatch(hl.dsp.focus({ window = terminal }))
	hl.dispatch(hl.dsp.layout("promote"))
	hl.dispatch(hl.dsp.layout("fit all"))

	hl.timer(function()
		if terminal.mapped and browser.mapped then
			if terminal.at.x > browser.at.x then
				hl.dispatch(hl.dsp.window.swap({ window = terminal, target = browser }))
			end

			hl.dispatch(hl.dsp.focus({ window = browser }))
			hl.dispatch(hl.dsp.layout("colresize 0.5"))

			hl.dispatch(hl.dsp.focus({ window = terminal }))
			hl.dispatch(hl.dsp.layout("colresize 0.7"))
			hl.dispatch(hl.dsp.layout("fit_into_view"))
		end
	end, { timeout = 150, type = "oneshot" })
end

function M.run()
	local subscription
	subscription = hl.on("window.open", function()
		local terminal, browser

		for _, window in ipairs(hl.get_workspace_windows(2)) do
			if window.class == "com.mitchellh.ghostty" then
				terminal = window
			elseif window.class == root.browser then
				browser = window
			end
		end

		if terminal and browser then
			subscription:remove()
			hl.timer(function()
				M.arrange(terminal, browser)
			end, { timeout = 100, type = "oneshot" })
		end
	end)

	hl.timer(function()
		subscription:remove()
	end, { timeout = 30000, type = "oneshot" })

	hl.dispatch(hl.dsp.focus({ workspace = 1 }))
	hl.dispatch(hl.dsp.focus({ workspace = 2 }))
	hl.exec_cmd(root.terminal, { workspace = "2 silent" })
	hl.exec_cmd(root.browser, { workspace = "2 silent" })
end

return M
